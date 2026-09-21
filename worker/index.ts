import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import type { Context } from "hono";
import { z, ZodError } from "zod";
import {
  category,
  closed,
  estimateSchema,
  familyFor,
  initialState,
  intakeSchema,
  labels,
  totalCents,
  workflows,
} from "../shared/domain";
import type { EstimateInput, Job } from "../shared/domain";
import type { Actor, AppEnv, Env } from "./types";
import {
  checkOrigin,
  cookie,
  customer,
  hash,
  hmac,
  local,
  now,
  rateLimit,
  readJson,
  seconds,
  staff,
  token,
  turnstile,
  uid,
} from "./security";
import { dispatch, sendMail } from "./mail";
import { sanitizePng } from "./png";

const app = new Hono<AppEnv>();
const fail = (
  status: 400 | 401 | 403 | 404 | 409 | 413 | 429 | 503,
  message: string,
): never => {
  throw new HTTPException(status, { message });
};
const query = (env: Env, sql: string, ...values: unknown[]) =>
  env.DB.prepare(sql).bind(...values);

app.use("*", async (c, next) => {
  if (c.env.ENVIRONMENT === "local" && !local(c.req.raw, c.env))
    return c.json(
      { error: "Local development is unavailable on a remote host." },
      503,
    );
  if (
    c.env.ENVIRONMENT !== "local" &&
    new URL(c.req.url).origin !== c.env.PUBLIC_ORIGIN
  )
    return c.json({ error: "Use the configured portal address." }, 421);
  await next();
  c.header("X-Content-Type-Options", "nosniff");
  c.header("Referrer-Policy", "no-referrer");
  c.header("X-Frame-Options", "DENY");
  c.header("X-Robots-Tag", "noindex, nofollow");
  c.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  c.header(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  );
  if (!local(c.req.raw, c.env))
    c.header("Strict-Transport-Security", "max-age=31536000");
  if (c.req.path.startsWith("/api/") || !c.req.path.startsWith("/assets/"))
    c.header("Cache-Control", "no-store");
});
app.use("/api/*", async (c, next) => {
  if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
    checkOrigin(c);
    if (c.env.READ_ONLY === "true" && !c.req.path.startsWith("/api/auth/"))
      fail(
        503,
        "The portal is temporarily read-only. Your records are still available.",
      );
  }
  await next();
});
app.get("/api/config", (c) =>
  c.json({
    publicOrigin: c.env.PUBLIC_ORIGIN,
    local: local(c.req.raw, c.env),
    replyTo: c.env.REPLY_TO,
    turnstileSiteKey: c.env.TURNSTILE_SITE_KEY || null,
    readOnly: c.env.READ_ONLY === "true",
    signInAvailable:
      local(c.req.raw, c.env) ||
      ["resend", "cloudflare"].includes(c.env.EMAIL_MODE),
  }),
);
app.get("/api/health", (c) => c.json({ ok: true }));
app.post("/api/auth/start", async (c) => {
  const input = z
    .object({
      email: z
        .string()
        .trim()
        .email()
        .max(254)
        .transform((x) => x.toLowerCase()),
      turnstile: z.string().max(4096).optional(),
    })
    .strict()
    .parse(await readJson(c));
  await turnstile(c, input.turnstile);
  await rateLimit(
    c.env,
    `signin-ip:${c.req.header("CF-Connecting-IP") || "local"}`,
    20,
  );
  await rateLimit(c.env, `signin-email:${input.email}`, 5);
  if (
    !local(c.req.raw, c.env) &&
    !["resend", "cloudflare"].includes(c.env.EMAIL_MODE)
  )
    fail(503, "Online sign-in is not available yet. Please contact the shop.");
  const id = uid();
  const code = String(
    crypto.getRandomValues(new Uint32Array(1))[0] % 100000000,
  ).padStart(8, "0");
  await query(
    c.env,
    "INSERT INTO challenges(id,email,code_hash,expires_at) VALUES(?,?,?,?)",
    id,
    input.email,
    await hmac(`${id}:${code}`, c.env.AUTH_SECRET),
    seconds() + 600,
  ).run();
  if (!local(c.req.raw, c.env)) {
    try {
      await sendMail(
        c.env,
        input.email,
        "Your Digital Dropkick sign-in code",
        `Your sign-in code is ${code}. It expires in 10 minutes. If you did not request this code, you can ignore this message.`,
        id,
      );
    } catch {
      await query(
        c.env,
        "UPDATE challenges SET consumed=1 WHERE id=?",
        id,
      ).run();
      fail(
        503,
        "We could not send your sign-in code. Please try again later or contact the shop.",
      );
    }
  }
  return c.json({
    challenge: id,
    message: "Use the code sent to that address.",
    ...(local(c.req.raw, c.env) ? { localCode: code } : {}),
  });
});
app.post("/api/auth/verify", async (c) => {
  const input = z
    .object({ challenge: z.uuid(), code: z.string().regex(/^\d{8}$/) })
    .strict()
    .parse(await readJson(c));
  await rateLimit(
    c.env,
    `verify-ip:${c.req.header("CF-Connecting-IP") || "local"}`,
    40,
  );
  const row = await query(
    c.env,
    "UPDATE challenges SET attempts=attempts+1 WHERE id=? AND consumed=0 AND attempts<5 AND expires_at>? RETURNING email,code_hash",
    input.challenge,
    seconds(),
  ).first<{ email: string; code_hash: string }>();
  if (
    !row ||
    row.code_hash !==
      (await hmac(`${input.challenge}:${input.code}`, c.env.AUTH_SECRET))
  )
    fail(401, "That code is invalid or expired. Request a new code if needed.");
  const sessionToken = token(),
    sessionHash = await hash(sessionToken),
    csrf = token();
  try {
    const result = await c.env.DB.batch([
      query(
        c.env,
        "UPDATE challenges SET consumed=1 WHERE id=? AND consumed=0 AND expires_at>?",
        input.challenge,
        seconds(),
      ),
      query(
        c.env,
        "INSERT INTO customers(id,email,name,created_at) VALUES(?,?,?,?) ON CONFLICT(email) DO NOTHING",
        uid(),
        row!.email,
        "",
        now(),
      ),
      query(
        c.env,
        "INSERT INTO sessions(hash,customer_id,csrf,expires_at,challenge_id) SELECT ?,id,?,?,? FROM customers WHERE email=? AND EXISTS(SELECT 1 FROM challenges WHERE id=? AND consumed=1)",
        sessionHash,
        csrf,
        seconds() + 43200,
        input.challenge,
        row!.email,
        input.challenge,
      ),
    ]);
    if (!result[0].meta.changes || !result[2].meta.changes)
      fail(401, "That code has expired. Request a new code.");
  } catch {
    fail(
      401,
      "That code has already been used or expired. Request a new code.",
    );
  }
  c.header("Set-Cookie", cookie(c.req.raw, c.env, sessionToken));
  return c.json({ ok: true, csrf });
});
app.use("/api/staff/*", async (c, next) => {
  c.set("actor", await staff(c));
  await next();
});
app.use("/api/*", async (c, next) => {
  if (
    ["/api/config", "/api/health"].includes(c.req.path) ||
    c.req.path.startsWith("/api/auth/start") ||
    c.req.path === "/api/auth/verify"
  )
    return next();
  if (!c.req.path.startsWith("/api/staff/")) c.set("actor", await customer(c));
  if (
    !["GET", "HEAD"].includes(c.req.method) &&
    c.req.header("X-CSRF-Token") !== c.get("actor").csrf
  )
    fail(403, "Your session changed. Refresh the page and try again.");
  await next();
});
const me = (c: Context<AppEnv>) => {
  const actor = c.get("actor");
  return c.json({
    name: actor.name,
    email: actor.email,
    kind: actor.kind,
    csrf: actor.csrf,
  });
};
app.get("/api/me", me);
app.get("/api/staff/me", me);
app.post("/api/auth/logout", async (c) => {
  await query(
    c.env,
    "DELETE FROM sessions WHERE hash=?",
    c.get("actor").sessionHash,
  ).run();
  c.header("Set-Cookie", cookie(c.req.raw, c.env, "", 0));
  return c.json({ ok: true });
});

async function getJob(c: Context<AppEnv>, id = c.req.param("id")!) {
  const actor = c.get("actor");
  const job = await query(
    c.env,
    "SELECT j.*,c.name customer_name,c.email customer_email,c.phone customer_phone FROM jobs j JOIN customers c ON c.id=j.customer_id WHERE j.id=?",
    id,
  ).first<Job>();
  if (!job || (actor.kind === "customer" && job.customer_id !== actor.id))
    fail(404, "This work record could not be found.");
  return job!;
}
async function list(c: Context<AppEnv>) {
  const actor = c.get("actor");
  const raw = c.req.query("offset") || "0";
  if (!/^\d{1,6}$/.test(raw)) fail(400, "Invalid page.");
  const offset = Number(raw);
  const sql =
    "SELECT j.*,c.name customer_name FROM jobs j JOIN customers c ON c.id=j.customer_id";
  const search = z
    .string()
    .max(100)
    .parse(c.req.query("q") || "")
    .toLowerCase();
  const filter = z
    .enum([
      "all",
      "action",
      "awaiting_approval",
      "awaiting_parts",
      "ready_for_collection",
    ])
    .parse(c.req.query("filter") || "all");
  const action =
    "j.status NOT IN ('collected','complete','cancelled','declined','unrepairable','awaiting_approval','awaiting_parts','ready_for_collection')";
  const staffFilter =
    filter === "all" ? "1=1" : filter === "action" ? action : "j.status=?";
  const rows = await (
    actor.kind === "staff"
      ? query(
          c.env,
          `${sql} WHERE ${staffFilter} AND instr(lower(j.title||' '||j.reference||' '||c.name||' '||coalesce(c.email,'')||' '||c.phone),?)>0 ORDER BY j.updated_at DESC,j.id LIMIT 51 OFFSET ?`,
          ...(!["all", "action"].includes(filter) ? [filter] : []),
          search,
          offset,
        )
      : query(
          c.env,
          `${sql} WHERE j.customer_id=? ORDER BY j.updated_at DESC,j.id LIMIT 51 OFFSET ?`,
          actor.id,
          offset,
        )
  ).all<Job>();
  return c.json({
    jobs: rows.results.slice(0, 50),
    nextOffset: rows.results.length > 50 ? offset + 50 : null,
  });
}
app.get("/api/jobs", list);
app.get("/api/staff/jobs", list);
app.get("/api/staff/stats", async (c) => {
  const rows = await query(
    c.env,
    "SELECT status,count(*) count FROM jobs GROUP BY status",
  ).all<{ status: string; count: number }>();
  const counts: Record<string, number> = {
    action: 0,
    awaiting_approval: 0,
    awaiting_parts: 0,
    ready_for_collection: 0,
  };
  for (const row of rows.results) {
    if (row.status in counts) counts[row.status] = row.count;
    else if (!closed.has(row.status)) counts.action += row.count;
  }
  return c.json(counts);
});
async function detail(c: Context<AppEnv>) {
  const job = await getJob(c);
  const staffView = c.get("actor").kind === "staff";
  const [events, estimates, attachments, notifications] = await c.env.DB.batch([
    query(
      c.env,
      `SELECT * FROM events WHERE job_id=?${staffView ? "" : " AND visibility='public'"} ORDER BY created_at,id`,
      job.id,
    ),
    query(
      c.env,
      "SELECT e.*,d.decision,d.mode decision_mode FROM estimates e LEFT JOIN decisions d ON d.estimate_id=e.id WHERE e.job_id=? ORDER BY e.revision DESC",
      job.id,
    ),
    query(
      c.env,
      `SELECT id,job_id,name,visibility,size,created_at FROM attachments WHERE job_id=?${staffView ? "" : " AND visibility='public'"} ORDER BY created_at`,
      job.id,
    ),
    query(
      c.env,
      "SELECT id,state,attempts,created_at FROM outbox WHERE job_id=? AND ?=1 ORDER BY created_at",
      job.id,
      staffView ? 1 : 0,
    ),
  ]);
  return c.json({
    job,
    events: events.results,
    estimates: estimates.results.map((e: any) => ({
      ...JSON.parse(e.payload_json),
      id: e.id,
      job_id: e.job_id,
      revision: e.revision,
      total_cents: e.total_cents,
      created_at: e.created_at,
      decision: e.decision,
      decision_mode: e.decision_mode,
    })),
    attachments: attachments.results,
    ...(staffView ? { notifications: notifications.results } : {}),
  });
}
app.get("/api/jobs/:id", detail);
app.get("/api/staff/jobs/:id", detail);

async function mutation(
  c: Context<AppEnv>,
  job: Job | null,
  jobId: string,
  payload: unknown,
  statements: D1PreparedStatement[],
  kind: string,
  body: string,
  visibility: "public" | "internal" = "public",
) {
  const actor = c.get("actor");
  const key = z.uuid().parse(c.req.header("Idempotency-Key"));
  const inputHash = await hash(
    JSON.stringify({
      path: c.req.path,
      payload,
      version: c.req.header("If-Match") || null,
    }),
  );
  const previous = await query(
    c.env,
    "SELECT hash,result_json FROM commands WHERE actor=? AND id=?",
    `${actor.kind}:${actor.id}`,
    key,
  ).first<{ hash: string; result_json: string }>();
  if (previous) {
    if (previous.hash !== inputHash)
      fail(409, "This request identifier was used for a different action.");
    return JSON.parse(previous.result_json);
  }
  if (job && c.req.header("If-Match") !== String(job.version))
    fail(409, "This record changed. Refresh it before making another change.");
  const result = { id: jobId, version: job ? job.version + 1 : 1 };
  const timestamp = now();
  const eventId = uid();
  const batch = [
    query(
      c.env,
      "INSERT INTO commands(actor,id,hash,job_id,expected_version,result_json,created_at) VALUES(?,?,?,?,?,?,?)",
      `${actor.kind}:${actor.id}`,
      key,
      inputHash,
      job?.id || null,
      job?.version || null,
      JSON.stringify(result),
      timestamp,
    ),
    ...statements,
  ];
  if (job)
    batch.push(
      query(
        c.env,
        "UPDATE jobs SET version=version+1,updated_at=? WHERE id=?",
        timestamp,
        jobId,
      ),
    );
  batch.push(
    query(
      c.env,
      "INSERT INTO events(id,job_id,actor,kind,visibility,body,created_at) VALUES(?,?,?,?,?,?,?)",
      eventId,
      jobId,
      `${actor.kind}:${actor.id}`,
      kind,
      visibility,
      body,
      timestamp,
    ),
  );
  if (visibility === "public")
    batch.push(
      query(
        c.env,
        "INSERT INTO outbox(id,job_id,destination,kind,available_at,created_at) SELECT ?,j.id,c.email,?,?,? FROM jobs j JOIN customers c ON c.id=j.customer_id WHERE j.id=? AND c.email IS NOT NULL",
        eventId,
        kind,
        seconds(),
        timestamp,
        jobId,
      ),
    );
  if (actor.kind === "customer")
    batch.push(
      query(
        c.env,
        "INSERT INTO outbox(id,job_id,destination,kind,available_at,created_at) VALUES(?,?,?,?,?,?)",
        `${eventId}:staff`,
        jobId,
        c.env.STAFF_EMAIL,
        `staff:${kind}`,
        seconds(),
        timestamp,
      ),
    );
  try {
    await c.env.DB.batch(batch);
  } catch (error) {
    const replay = await query(
      c.env,
      "SELECT hash,result_json FROM commands WHERE actor=? AND id=?",
      `${actor.kind}:${actor.id}`,
      key,
    ).first<{ hash: string; result_json: string }>();
    if (replay?.hash === inputHash) return JSON.parse(replay.result_json);
    if (
      String(error).includes("stale_version") ||
      String(error).includes("UNIQUE constraint")
    )
      fail(
        409,
        "This record changed. Refresh it before making another change.",
      );
    if (String(error).includes("attachment_quota"))
      fail(400, "A work record can hold up to eight images.");
    throw error;
  }
  return result;
}
async function intake(c: Context<AppEnv>) {
  const actor = c.get("actor");
  if (actor.kind === "customer")
    await rateLimit(c.env, `intake:${actor.id}`, 30, 86400);
  const raw = await readJson(c);
  let customerId = actor.id;
  const inserts: D1PreparedStatement[] = [];
  let value = raw;
  if (actor.kind === "staff") {
    const wrapper = z
      .object({
        intake: intakeSchema,
        email: z
          .union([z.email().transform((x) => x.toLowerCase()), z.literal("")])
          .optional(),
      })
      .strict()
      .parse(raw);
    value = wrapper.intake;
    const existing = wrapper.email
      ? await query(
          c.env,
          "SELECT id FROM customers WHERE email=?",
          wrapper.email,
        ).first<{ id: string }>()
      : null;
    customerId = existing?.id || uid();
    if (!existing)
      inserts.push(
        query(
          c.env,
          "INSERT INTO customers(id,email,name,phone,created_at) VALUES(?,?,?,?,?)",
          customerId,
          wrapper.email || null,
          wrapper.intake.name,
          wrapper.intake.phone,
          now(),
        ),
      );
  }
  const input = intakeSchema.parse(value);
  const id = uid();
  const family = familyFor(input.category, input.answers);
  const reference = `DD-${id.slice(0, 8).toUpperCase()}`;
  if (actor.kind === "customer")
    inserts.push(
      query(
        c.env,
        "UPDATE customers SET name=?,phone=? WHERE id=?",
        input.name,
        input.phone,
        actor.id,
      ),
    );
  inserts.push(
    query(
      c.env,
      "INSERT INTO jobs(id,reference,customer_id,category,family,title,description,intake_json,status,created_at,updated_at,next_action) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
      id,
      reference,
      customerId,
      input.category,
      family,
      input.answers.model ||
        `${category(input.category)!.name} ${family === "project" ? "project" : "request"}`,
      input.description,
      JSON.stringify(input),
      initialState(family),
      now(),
      now(),
      "The shop will review your request and confirm the next step.",
    ),
  );
  return c.json(
    await mutation(
      c,
      null,
      id,
      raw,
      inserts,
      "intake",
      "Your request has been received. Paid work and appointment times are confirmed separately.",
    ),
  );
}
app.post("/api/intakes", intake);
app.post("/api/staff/intakes", intake);
app.post("/api/staff/jobs/:id/diagnosis", async (c) => {
  const job = await getJob(c);
  const input = z
    .object({
      diagnosis: z.string().trim().min(10).max(6000),
      nextAction: z.string().trim().min(3).max(1000),
    })
    .strict()
    .parse(await readJson(c));
  if (closed.has(job.status))
    fail(409, "This record is closed. Create a follow-up request instead.");
  return c.json(
    await mutation(
      c,
      job,
      job.id,
      input,
      [
        query(
          c.env,
          "UPDATE jobs SET diagnosis=?,next_action=? WHERE id=?",
          input.diagnosis,
          input.nextAction,
          job.id,
        ),
      ],
      "diagnosis",
      input.diagnosis,
    ),
  );
});
app.post("/api/staff/jobs/:id/estimates", async (c) => {
  const job = await getJob(c);
  const input = estimateSchema.parse(await readJson(c));
  if (closed.has(job.status) || job.family === "unclassified")
    fail(409, "Classify an active request before preparing an estimate.");
  const total = totalCents(input);
  const id = uid();
  const previous = await query(
    c.env,
    "SELECT MAX(revision) revision FROM estimates WHERE job_id=?",
    job.id,
  ).first<{ revision: number | null }>();
  const revision = (previous?.revision || 0) + 1;
  return c.json(
    await mutation(
      c,
      job,
      job.id,
      input,
      [
        query(
          c.env,
          "INSERT INTO estimates(id,job_id,revision,payload_json,total_cents,created_at) VALUES(?,?,?,?,?,?)",
          id,
          job.id,
          revision,
          JSON.stringify(input),
          total,
          now(),
        ),
        query(
          c.env,
          "UPDATE jobs SET current_estimate_id=?,approved_estimate_id=NULL,status='awaiting_approval',quality_json=NULL,next_action=? WHERE id=?",
          id,
          "Please review the scope, terms, and total before deciding.",
          job.id,
        ),
      ],
      "estimate",
      `${job.family === "hardware" ? "Estimate" : "Proposal"} revision ${revision} is ready to review.`,
    ),
  );
});
async function decision(c: Context<AppEnv>) {
  const job = await getJob(c);
  const actor = c.get("actor");
  const input = z
    .object({
      estimateId: z.uuid(),
      decision: z.enum(["approved", "declined"]),
      totalCents: z.number().int().min(0),
      confirmed: z.literal(true),
      mode: z.enum(["phone", "in_person"]).optional(),
      evidence: z.string().trim().min(10).max(1500).optional(),
    })
    .strict()
    .parse(await readJson(c));
  if (actor.kind === "customer" && (input.mode || input.evidence))
    fail(403, "Offline decisions can only be recorded by staff.");
  if (actor.kind === "staff" && (!input.mode || !input.evidence))
    fail(
      400,
      "Record how, when, and with whom this exact revision was agreed.",
    );
  const estimate = await query(
    c.env,
    "SELECT * FROM estimates WHERE id=? AND job_id=?",
    input.estimateId,
    job.id,
  ).first<{ total_cents: number; revision: number }>();
  if (
    !estimate ||
    job.current_estimate_id !== input.estimateId ||
    estimate.total_cents !== input.totalCents
  )
    fail(
      409,
      "A newer estimate is available. Read the current revision before deciding.",
    );
  const existing = await query(
    c.env,
    "SELECT decision,actor,mode FROM decisions WHERE estimate_id=?",
    input.estimateId,
  ).first<{ decision: string; actor: string; mode: string }>();
  if (existing) {
    if (
      existing.decision === input.decision &&
      existing.actor === `${actor.kind}:${actor.id}`
    )
      return c.json({
        id: job.id,
        version: job.version,
        alreadyRecorded: true,
      });
    fail(409, "A decision is already recorded for this estimate.");
  }
  if (job.status !== "awaiting_approval")
    fail(409, "This estimate is not awaiting a decision.");
  return c.json(
    await mutation(
      c,
      job,
      job.id,
      input,
      [
        query(
          c.env,
          "INSERT INTO decisions(estimate_id,actor,customer_id,decision,mode,evidence,total_cents,created_at) VALUES(?,?,?,?,?,?,?,?)",
          input.estimateId,
          `${actor.kind}:${actor.id}`,
          job.customer_id,
          input.decision,
          actor.kind === "staff" ? input.mode : "online",
          input.evidence ||
            "Customer confirmed the displayed revision, scope, terms, and total.",
          input.totalCents,
          now(),
        ),
        query(
          c.env,
          "UPDATE jobs SET approved_estimate_id=?,status=?,next_action=? WHERE id=?",
          input.decision === "approved" ? input.estimateId : null,
          input.decision,
          input.decision === "approved"
            ? "The shop will confirm scheduling and the next step."
            : "The shop will contact you to arrange the next step.",
          job.id,
        ),
      ],
      "decision",
      `${input.decision === "approved" ? "Approved" : "Declined"} revision ${estimate!.revision}${actor.kind === "staff" ? " — recorded by staff from an offline conversation" : ""}.`,
    ),
  );
}
app.post("/api/jobs/:id/decision", decision);
app.post("/api/staff/jobs/:id/decision", decision);
app.post("/api/staff/jobs/:id/status", async (c) => {
  const job = await getJob(c);
  const input = z
    .object({
      status: z.string(),
      note: z.string().trim().min(3).max(2000),
      handover: z.string().trim().max(4000).optional(),
    })
    .strict()
    .parse(await readJson(c));
  if (!(workflows[job.family][job.status] || []).includes(input.status))
    fail(409, "That transition is not available from the current stage.");
  if (
    [
      "repairing",
      "in_progress",
      "quality_check",
      "validation",
      "customer_review",
      "ready_for_collection",
      "complete",
    ].includes(input.status) &&
    (!job.approved_estimate_id ||
      job.approved_estimate_id !== job.current_estimate_id)
  )
    fail(409, "The current scope and estimate must be approved first.");
  if (
    ["ready_for_collection", "complete"].includes(input.status) &&
    !job.quality_json
  )
    fail(409, "Record the quality checks before completing this stage.");
  if (
    ["collected", "complete"].includes(input.status) &&
    !input.handover?.trim()
  )
    fail(
      400,
      "Record who received the device or project and the handover details.",
    );
  const reset = ["repairing", "in_progress"].includes(input.status);
  return c.json(
    await mutation(
      c,
      job,
      job.id,
      input,
      [
        query(
          c.env,
          "UPDATE jobs SET status=?,next_action=?,handover=?,quality_json=? WHERE id=?",
          input.status,
          input.note,
          input.handover || job.handover,
          reset ? null : job.quality_json,
          job.id,
        ),
      ],
      "status",
      `${labels[input.status] || input.status}: ${input.note}`,
    ),
  );
});
app.post("/api/staff/jobs/:id/quality", async (c) => {
  const job = await getJob(c);
  const input = z
    .object({
      checks: z
        .array(
          z
            .object({
              label: z.string().trim().min(3).max(160),
              result: z.enum(["pass", "not_applicable"]),
              note: z.string().trim().max(500),
            })
            .strict(),
        )
        .min(3)
        .max(20),
      summary: z.string().trim().min(10).max(2000),
    })
    .strict()
    .parse(await readJson(c));
  if (!["quality_check", "validation", "customer_review"].includes(job.status))
    fail(409, "Move to the testing or review stage first.");
  if (
    input.checks.some((x) => x.result === "not_applicable" && x.note.length < 5)
  )
    fail(400, "Explain each check that does not apply.");
  return c.json(
    await mutation(
      c,
      job,
      job.id,
      input,
      [
        query(
          c.env,
          "UPDATE jobs SET quality_json=? WHERE id=?",
          JSON.stringify(input),
          job.id,
        ),
      ],
      "quality",
      input.summary,
    ),
  );
});
app.post("/api/staff/jobs/:id/classify", async (c) => {
  const job = await getJob(c);
  const input = z
    .object({
      intake: intakeSchema,
      reason: z.string().trim().min(10).max(1000),
    })
    .strict()
    .parse(await readJson(c));
  if (job.current_estimate_id || closed.has(job.status))
    fail(
      409,
      "A request with an estimate or closed history cannot be reclassified. Create a linked follow-up instead.",
    );
  const family = familyFor(input.intake.category, input.intake.answers);
  return c.json(
    await mutation(
      c,
      job,
      job.id,
      input,
      [
        query(
          c.env,
          "UPDATE jobs SET category=?,family=?,status=?,intake_json=? WHERE id=?",
          input.intake.category,
          family,
          initialState(family),
          JSON.stringify({
            ...input.intake,
            original: JSON.parse(job.intake_json),
          }),
          job.id,
        ),
      ],
      "classification",
      `Reclassified as ${category(input.intake.category)!.name}: ${input.reason}`,
    ),
  );
});
async function message(c: Context<AppEnv>) {
  const job = await getJob(c);
  if (c.get("actor").kind === "customer")
    await rateLimit(c.env, `message:${c.get("actor").id}`, 60, 3600);
  const input = z
    .object({
      body: z.string().trim().min(1).max(6000),
      visibility: z.enum(["public", "internal"]).default("public"),
    })
    .strict()
    .parse(await readJson(c));
  if (c.get("actor").kind === "customer" && input.visibility !== "public")
    fail(403, "Internal notes are only available to staff.");
  return c.json(
    await mutation(
      c,
      job,
      job.id,
      input,
      [],
      input.visibility === "internal" ? "internal_note" : "message",
      input.body,
      input.visibility,
    ),
  );
}
app.post("/api/jobs/:id/messages", message);
app.post("/api/staff/jobs/:id/messages", message);
app.post("/api/staff/jobs/:id/invoice", async (c) => {
  const job = await getJob(c);
  const input = z
    .object({ url: z.url().max(1500) })
    .strict()
    .parse(await readJson(c));
  const url = new URL(input.url);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    ![
      "square.link",
      "squareup.com",
      "app.squareup.com",
      "invoice.stripe.com",
      "buy.stripe.com",
      "checkout.stripe.com",
      "www.paypal.com",
      "paypal.me",
    ].includes(url.hostname)
  )
    fail(400, "Use a hosted Square, Stripe, or PayPal payment link.");
  return c.json(
    await mutation(
      c,
      job,
      job.id,
      input,
      [
        query(
          c.env,
          "UPDATE jobs SET invoice_url=? WHERE id=?",
          url.href,
          job.id,
        ),
      ],
      "invoice",
      "A hosted invoice or payment link is available. Approval is separate from payment.",
    ),
  );
});
async function upload(c: Context<AppEnv>) {
  const job = await getJob(c);
  if (c.get("actor").kind === "customer")
    await rateLimit(c.env, `photo:${c.get("actor").id}`, 40, 3600);
  const visibility =
    c.req.query("visibility") === "internal" ? "internal" : "public";
  if (visibility === "internal" && c.get("actor").kind !== "staff")
    fail(403, "Internal attachments are only available to staff.");
  const name =
    (c.req.header("X-File-Name") || "Service photo.png")
      .replace(/[^a-zA-Z0-9 ._-]/g, "")
      .slice(0, 100) || "Service photo.png";
  const bytes = await sanitizePng(c.req.raw);
  const sha = await hash(bytes);
  const id = uid();
  const key = `${job.id}/${id}.png`;
  await c.env.BUCKET.put(key, bytes, {
    httpMetadata: { contentType: "image/png" },
  });
  try {
    const result = await mutation(
      c,
      job,
      job.id,
      { name, visibility, sha },
      [
        query(
          c.env,
          "INSERT INTO attachments(id,job_id,object_key,name,visibility,size,sha256,created_at) VALUES(?,?,?,?,?,?,?,?)",
          id,
          job.id,
          key,
          name,
          visibility,
          bytes.length,
          sha,
          now(),
        ),
      ],
      "attachment",
      `Added an image: ${name}`,
      visibility,
    );
    if (
      !(await query(c.env, "SELECT id FROM attachments WHERE id=?", id).first())
    )
      await c.env.BUCKET.delete(key);
    return c.json(result);
  } catch (error) {
    await c.env.BUCKET.delete(key);
    throw error;
  }
}
app.post("/api/jobs/:id/attachments", upload);
app.post("/api/staff/jobs/:id/attachments", upload);
async function attachment(c: Context<AppEnv>) {
  const row = await query(
    c.env,
    "SELECT * FROM attachments WHERE id=?",
    c.req.param("attachmentId"),
  ).first<{
    job_id: string;
    object_key: string;
    visibility: string;
    name: string;
  }>();
  if (!row) fail(404, "Image not found.");
  await getJob(c, row!.job_id);
  if (row!.visibility === "internal" && c.get("actor").kind !== "staff")
    fail(404, "Image not found.");
  const obj = await c.env.BUCKET.get(row!.object_key);
  if (!obj) fail(404, "Image not available. Please contact the shop.");
  return new Response(obj!.body, {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "private, no-store",
      "Content-Disposition": 'inline; filename="service-photo.png"',
    },
  });
}
app.get("/api/attachments/:attachmentId", attachment);
app.get("/api/staff/attachments/:attachmentId", attachment);
app.get("/api/staff/jobs/:id/export", async (c) => {
  const result = await detail(c);
  result.headers.set(
    "Content-Disposition",
    'attachment; filename="digital-dropkick-work-record.json"',
  );
  return result;
});
app.post("/api/staff/notifications/retry", async (c) => {
  if (c.get("actor").role !== "owner") fail(403, "Owner access is required.");
  await dispatch(c.env);
  return c.json({ ok: true });
});
app.all("/api/*", (c) =>
  c.json({ error: "This API route does not exist." }, 404),
);
app.get("/staff/*", async (c, next) => {
  if (!local(c.req.raw, c.env)) await staff(c);
  return next();
});
app.get("*", (c) => c.env.ASSETS.fetch(c.req.raw));
app.onError((error, c) => {
  c.header("Cache-Control", "no-store");
  c.header("X-Content-Type-Options", "nosniff");
  if (error instanceof ZodError)
    return c.json(
      {
        error: "Please check the highlighted information.",
        issues: error.issues.map((x) => ({
          field: x.path.join("."),
          message: x.message,
        })),
      },
      400,
    );
  if (error instanceof HTTPException)
    return c.json({ error: error.message }, error.status);
  const reference = uid();
  console.error(
    JSON.stringify({
      event: "request_failed",
      reference,
      path: c.req.routePath,
    }),
  );
  return c.json(
    {
      error:
        "We could not save that change. Your draft is still here; please try again.",
      reference,
    },
    500,
  );
});
export default {
  fetch: app.fetch,
  async scheduled(
    _event: ScheduledController,
    env: Env,
    ctx: ExecutionContext,
  ) {
    ctx.waitUntil(dispatch(env));
    ctx.waitUntil(
      env.DB.batch([
        query(env, "DELETE FROM sessions WHERE expires_at<?", seconds()),
        query(
          env,
          "DELETE FROM challenges WHERE expires_at<?",
          seconds() - 86400,
        ),
        query(
          env,
          "DELETE FROM rate_limits WHERE expires_at<?",
          seconds() - 86400,
        ),
      ]),
    );
  },
};
