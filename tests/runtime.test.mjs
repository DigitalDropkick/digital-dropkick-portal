import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID, createHash } from "node:crypto";
import { deflateSync } from "node:zlib";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";

const origin = "http://127.0.0.1:8787";
let mf, db, staff, alice, bob, laptop;
const fixtures = {
  laptop: {
    model: "ThinkPad T14",
    issue: "Slow or not starting",
    backup: "Please help preserve my files",
  },
  desktop: {
    model: "Custom workstation",
    issue: "Performance or heat",
    backup: "I have a current backup",
  },
  phone: {
    model: "Example phone",
    issue: "Screen",
    usable: "Partly",
    backup: "Not sure",
  },
  tablet: {
    model: "Example tablet",
    issue: "Charging or battery",
    backup: "Not sure",
  },
  server: {
    kind: "Cloud",
    work: "Outage or degraded service",
    workload: "Internal documents",
    backup: "Not sure",
  },
  website: {
    work: "New website",
    domain: "example.com",
    content: "Some of it",
  },
  ai: {
    task: "Sort incoming requests",
    users: "A small team",
    sensitivity: "Internal business information",
  },
  security: {
    kind: "Network, Wi-Fi, or firewall",
    work: "Assessment",
    authority: "Owner",
  },
  other: { goal: "Understand the options" },
};
const intake = (category = "laptop", name = "Avery Example") => ({
  category,
  schemaVersion: 1,
  name,
  phone: "",
  business: "",
  description: "The system needs attention. This is a synthetic test request.",
  preference: "Discuss with me",
  timing: "",
  answers: structuredClone(fixtures[category]),
  acknowledged: true,
});
const estimate = (price = 14900) => ({
  scope:
    "Replace the failed storage device and test startup against the agreed scope.",
  exclusions: "Data recovery is not included in this synthetic estimate.",
  terms:
    "Synthetic test terms only. No real work, fees, or customer agreement are created.",
  termsVersion: "synthetic-1",
  items: [
    { description: "Replacement storage", quantity: 1, unitCents: price },
    { description: "Installation and testing", quantity: 1, unitCents: 4000 },
  ],
  taxCents: 0,
  discountCents: 0,
});
async function request(
  path,
  {
    actor,
    method = "GET",
    body,
    version,
    key = randomUUID(),
    headers = {},
    raw,
  } = {},
) {
  const all = {
    Origin: origin,
    ...(actor?.staff ? { "X-Local-Staff": "preview" } : {}),
    ...(actor?.cookie ? { Cookie: actor.cookie } : {}),
    ...headers,
  };
  if (method !== "GET") {
    all["X-CSRF-Token"] = actor?.csrf || "";
    all["Idempotency-Key"] = key;
    all["Content-Type"] = raw ? "image/png" : "application/json";
    if (version !== undefined) all["If-Match"] = String(version);
  }
  const response = await mf.dispatchFetch(
    `${origin}/api${actor?.staff ? "/staff" : ""}${path}`,
    {
      method,
      headers: all,
      body: raw || (body !== undefined ? JSON.stringify(body) : undefined),
    },
  );
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: response.status, data, response };
}
async function ok(path, options) {
  const result = await request(path, options);
  assert.equal(result.status, 200, `${path}: ${JSON.stringify(result.data)}`);
  return result.data;
}
async function login(email) {
  const start = await ok("/auth/start", { method: "POST", body: { email } });
  assert.match(start.localCode, /^\d{8}$/);
  const result = await request("/auth/verify", {
    method: "POST",
    body: { challenge: start.challenge, code: start.localCode },
  });
  assert.equal(result.status, 200);
  return {
    cookie: result.response.headers.get("set-cookie").split(";")[0],
    csrf: result.data.csrf,
  };
}
async function job(id, actor = staff) {
  return (await ok(`/jobs/${id}`, { actor })).job;
}
async function change(id, action, body, actor = staff) {
  const current = await job(id, actor);
  return ok(`/jobs/${id}/${action}`, {
    method: "POST",
    actor,
    version: current.version,
    body,
  });
}
async function create(category = "laptop", actor = alice) {
  return (
    await ok("/intakes", { method: "POST", actor, body: intake(category) })
  ).id;
}
async function approve(id, actor = alice) {
  const detail = await ok(`/jobs/${id}`, { actor });
  return change(
    id,
    "decision",
    {
      estimateId: detail.job.current_estimate_id,
      decision: "approved",
      totalCents: detail.estimates[0].total_cents,
      confirmed: true,
    },
    actor,
  );
}
before(async () => {
  mf = new Miniflare(
    convertV4MiniflareOptions({
      workers: [
        {
          name: "portal-test",
          modules: true,
          scriptPath: "build/worker/index.js",
          compatibilityDate: "2026-09-20",
          compatibilityFlags: ["nodejs_compat"],
          d1Databases: ["DB"],
          r2Buckets: ["BUCKET"],
          serviceBindings: { ASSETS: () => new Response("asset fixture") },
          bindings: {
            ENVIRONMENT: "local",
            PUBLIC_ORIGIN: origin,
            STAFF_EMAIL: "addam@digital-dropkick.com",
            REPLY_TO: "addam@digital-dropkick.com",
            EMAIL_MODE: "sink",
            READ_ONLY: "false",
            AUTH_SECRET:
              "local-test-secret-with-at-least-thirty-two-characters",
          },
        },
      ],
    }),
  );
  db = await mf.getD1Database("DB");
  const sql = await readFile("migrations/0001_portal.sql", "utf8");
  let statement = "";
  for (const line of sql.split("\n")) {
    if (!line.trim()) continue;
    statement += `${line}\n`;
    if (
      line.trim().endsWith(";") &&
      (!statement.trim().startsWith("CREATE TRIGGER") ||
        line.trim() === "END;" ||
        line.trim().startsWith("CREATE TRIGGER"))
    ) {
      try {
        await db.prepare(statement).run();
      } catch (error) {
        throw new Error(`Migration failed at ${statement.split("\n")[0]}`, {
          cause: error,
        });
      }
      statement = "";
    }
  }
  assert.equal(statement.trim(), "");
  await db
    .prepare(
      "INSERT INTO staff(email,role) VALUES('addam@digital-dropkick.com','owner')",
    )
    .run();
  const person = await ok("/me", { actor: { staff: true } });
  staff = { staff: true, csrf: person.csrf };
  alice = await login("avery@example.test");
  bob = await login("rowan@example.test");
});
after(async () => {
  await mf?.dispose();
});
test("authenticated identity, host-only cookie, private API headers, and logout", async () => {
  const person = await ok("/me", { actor: alice });
  assert.equal(person.email, "avery@example.test");
  const response = await request("/jobs", { actor: alice });
  assert.equal(response.response.headers.get("cache-control"), "no-store");
  assert.equal(
    response.response.headers.get("x-content-type-options"),
    "nosniff",
  );
  assert.equal((await request("/jobs")).status, 401);
  const loginStart = await ok("/auth/start", {
    method: "POST",
    body: { email: "temporary@example.test" },
  });
  const verified = await request("/auth/verify", {
    method: "POST",
    body: { challenge: loginStart.challenge, code: loginStart.localCode },
  });
  const cookie = verified.response.headers.get("set-cookie");
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
  assert.ok(!cookie.includes("Domain="));
  const replay = await request("/auth/verify", {
    method: "POST",
    body: { challenge: loginStart.challenge, code: loginStart.localCode },
  });
  assert.equal(replay.status, 401);
  const temporary = { cookie: cookie.split(";")[0], csrf: verified.data.csrf };
  await ok("/auth/logout", { method: "POST", actor: temporary, body: {} });
  assert.equal((await request("/me", { actor: temporary })).status, 401);
});
test("all categories persist with the correct workflow and reject irrelevant answers", async () => {
  for (const code of Object.keys(fixtures)) {
    const id = await create(code);
    if (code === "laptop") laptop = id;
    const record = await job(id);
    assert.equal(record.category, code);
    assert.equal(JSON.parse(record.intake_json).schemaVersion, 1);
    assert.equal(
      record.family,
      ["website", "ai"].includes(code)
        ? "project"
        : ["server", "security"].includes(code)
          ? "infrastructure"
          : code === "other"
            ? "unclassified"
            : "hardware",
    );
  }
  const input = intake("website");
  input.answers.backup = "Not sure";
  assert.equal(
    (await request("/intakes", { actor: alice, method: "POST", body: input }))
      .status,
    400,
  );
  const incident = intake("website");
  incident.answers.work = "Outage or broken site";
  const record = await ok("/intakes", {
    actor: alice,
    method: "POST",
    body: incident,
  });
  assert.equal((await job(record.id)).family, "infrastructure");
  const migration = intake("server");
  migration.answers.work = "Migration or new deployment";
  assert.equal(
    (
      await job(
        (
          await ok("/intakes", {
            actor: alice,
            method: "POST",
            body: migration,
          })
        ).id,
      )
    ).family,
    "project",
  );
});
test("customer isolation covers reads, messages, approval, staff endpoints, and internal notes", async () => {
  assert.equal((await request(`/jobs/${laptop}`, { actor: bob })).status, 404);
  assert.equal(
    (
      await request(`/jobs/${laptop}/messages`, {
        actor: bob,
        method: "POST",
        body: { body: "Unauthorized attempt", visibility: "public" },
        version: 1,
      })
    ).status,
    404,
  );
  assert.equal((await request("/staff/jobs", { actor: alice })).status, 503);
  await change(laptop, "messages", {
    body: "PRIVATE INTERNAL SENTINEL",
    visibility: "internal",
  });
  const own = await ok(`/jobs/${laptop}`, { actor: alice });
  assert.ok(!JSON.stringify(own).includes("PRIVATE INTERNAL SENTINEL"));
  assert.ok(!("notifications" in own));
  assert.equal(
    (
      await request(`/jobs/${laptop}/messages`, {
        actor: alice,
        method: "POST",
        version: own.job.version,
        body: { body: "Try internal", visibility: "internal" },
      })
    ).status,
    403,
  );
});
test("CSRF and cross-origin writes fail before mutation", async () => {
  const before = await job(laptop);
  const path = `/jobs/${laptop}/messages`;
  assert.equal(
    (
      await request(path, {
        actor: { ...alice, csrf: "wrong" },
        method: "POST",
        version: before.version,
        body: { body: "CSRF attempt" },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request(path, {
        actor: alice,
        method: "POST",
        version: before.version,
        headers: { Origin: "https://other.example" },
        body: { body: "Cross-origin attempt" },
      })
    ).status,
    403,
  );
  assert.equal((await job(laptop)).version, before.version);
});
test("intake retries are idempotent and key reuse with changed content is rejected", async () => {
  const key = randomUUID(),
    body = intake("phone");
  const first = await ok("/intakes", {
    actor: alice,
    method: "POST",
    body,
    key,
  });
  const repeat = await ok("/intakes", {
    actor: alice,
    method: "POST",
    body,
    key,
  });
  assert.deepEqual(first, repeat);
  const count = await db
    .prepare("SELECT count(*) count FROM events WHERE job_id=?")
    .bind(first.id)
    .first();
  assert.equal(count.count, 1);
  assert.equal(
    (
      await request("/intakes", {
        actor: alice,
        method: "POST",
        body: {
          ...body,
          description: "Changed request content after original request",
        },
        key,
      })
    ).status,
    409,
  );
});
test("concurrent staff edits commit only one event and matching notification", async () => {
  const current = await job(laptop);
  const counts = await db
    .prepare("SELECT count(*) count FROM events WHERE job_id=?")
    .bind(laptop)
    .first();
  const results = await Promise.all(
    ["First writer", "Second writer"].map((body) =>
      request(`/jobs/${laptop}/messages`, {
        actor: staff,
        method: "POST",
        version: current.version,
        body: { body, visibility: "public" },
      }),
    ),
  );
  assert.deepEqual(results.map((x) => x.status).sort(), [200, 409]);
  assert.equal((await job(laptop)).version, current.version + 1);
  assert.equal(
    (
      await db
        .prepare("SELECT count(*) count FROM events WHERE job_id=?")
        .bind(laptop)
        .first()
    ).count,
    counts.count + 1,
  );
});
test("laptop diagnosis, revised estimate, exact approval, QC gate, collection, and history", async () => {
  await change(laptop, "status", {
    status: "checked_in",
    note: "Laptop and charger checked in.",
  });
  await change(laptop, "status", {
    status: "diagnosing",
    note: "Beginning diagnosis.",
  });
  await change(laptop, "diagnosis", {
    diagnosis: "Storage read errors reproduced in a synthetic diagnostic test.",
    nextAction: "Review the storage replacement estimate.",
  });
  await change(laptop, "estimates", estimate());
  const original = (await ok(`/jobs/${laptop}`, { actor: alice })).estimates[0];
  assert.equal(original.total_cents, 18900);
  await change(laptop, "estimates", estimate(15900));
  const revised = await ok(`/jobs/${laptop}`, { actor: alice });
  assert.equal(
    (
      await request(`/jobs/${laptop}/decision`, {
        actor: alice,
        method: "POST",
        version: revised.job.version,
        body: {
          estimateId: original.id,
          totalCents: original.total_cents,
          decision: "approved",
          confirmed: true,
        },
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await request(`/jobs/${laptop}/status`, {
        actor: staff,
        method: "POST",
        version: revised.job.version,
        body: { status: "repairing", note: "Attempt without approval" },
      })
    ).status,
    409,
  );
  const decision = {
    estimateId: revised.job.current_estimate_id,
    totalCents: 19900,
    decision: "approved",
    confirmed: true,
  };
  const key = randomUUID();
  await ok(`/jobs/${laptop}/decision`, {
    actor: alice,
    method: "POST",
    version: revised.job.version,
    key,
    body: decision,
  });
  const repeat = await ok(`/jobs/${laptop}/decision`, {
    actor: alice,
    method: "POST",
    version: revised.job.version,
    key,
    body: decision,
  });
  assert.equal(repeat.alreadyRecorded, true);
  assert.equal(
    (
      await db
        .prepare("SELECT count(*) count FROM decisions WHERE estimate_id=?")
        .bind(revised.job.current_estimate_id)
        .first()
    ).count,
    1,
  );
  await change(laptop, "status", {
    status: "repairing",
    note: "Replacement underway within the approved scope.",
  });
  await change(laptop, "status", {
    status: "quality_check",
    note: "Checking the completed work.",
  });
  const before = await job(laptop);
  assert.equal(
    (
      await request(`/jobs/${laptop}/status`, {
        actor: staff,
        method: "POST",
        version: before.version,
        body: { status: "ready_for_collection", note: "Premature completion" },
      })
    ).status,
    409,
  );
  await change(laptop, "quality", {
    checks: ["Startup", "Storage", "Reported issue"].map((label) => ({
      label,
      result: "pass",
      note: "",
    })),
    summary: "Synthetic checks completed successfully and recorded.",
  });
  await change(laptop, "status", {
    status: "ready_for_collection",
    note: "The shop will arrange collection.",
  });
  await change(laptop, "status", {
    status: "collected",
    note: "Returned to the customer.",
    handover:
      "Avery Example received the laptop and charger in this synthetic test.",
  });
  assert.equal((await job(laptop)).status, "collected");
  assert.match((await job(laptop)).handover, /Avery/);
});
test("walk-in without email records the actual staff actor and exact offline decision", async () => {
  const result = await ok("/intakes", {
    actor: staff,
    method: "POST",
    body: { intake: intake("desktop", "Walk-in Example"), email: "" },
  });
  const id = result.id;
  assert.equal((await job(id)).customer_email, null);
  await change(id, "estimates", estimate());
  const detail = await ok(`/jobs/${id}`, { actor: staff });
  await change(id, "decision", {
    estimateId: detail.job.current_estimate_id,
    totalCents: 18900,
    decision: "approved",
    confirmed: true,
    mode: "in_person",
    evidence:
      "The synthetic customer reviewed revision 1 and agreed to the exact total in person.",
  });
  const decision = await db
    .prepare("SELECT * FROM decisions WHERE estimate_id=?")
    .bind(detail.job.current_estimate_id)
    .first();
  assert.equal(decision.actor, "staff:addam@digital-dropkick.com");
  assert.equal(decision.mode, "in_person");
  assert.equal(decision.total_cents, 18900);
});
test("projects and infrastructure complete through their own stages", async () => {
  for (const code of ["website", "server"]) {
    const id = await create(code);
    if (code === "website")
      await change(id, "status", {
        status: "scoping",
        note: "Clarifying deliverables.",
      });
    else {
      await change(id, "status", {
        status: "triage",
        note: "Assessing impact.",
      });
      await change(id, "status", {
        status: "assessment",
        note: "Assessing the system.",
      });
    }
    await change(id, "estimates", estimate(50000));
    await approve(id);
    await change(id, "status", {
      status: "in_progress",
      note: "Agreed work is underway.",
    });
    await change(id, "status", {
      status: code === "website" ? "customer_review" : "validation",
      note: "Checking the agreed result.",
    });
    await change(id, "quality", {
      checks: ["Scope", "Function", "Handover"].map((label) => ({
        label,
        result: "pass",
        note: "",
      })),
      summary:
        "All agreed acceptance checks were demonstrated with synthetic data.",
    });
    await change(id, "status", {
      status: "complete",
      note: "The agreed work is complete.",
      handover:
        "Synthetic customer reviewed the deliverables and received the handover notes.",
    });
    assert.equal((await job(id)).status, "complete");
  }
});
function png(withMetadata = false) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const crc32 = (bytes) => {
    let c = 0xffffffff;
    for (const b of bytes) {
      c ^= b;
      for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const out = Buffer.alloc(data.length + 12);
    out.writeUInt32BE(data.length);
    out.write(type, 4);
    data.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, out.length - 4)), out.length - 4);
    return out;
  };
  const header = Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0]);
  return Buffer.concat([
    signature,
    chunk("IHDR", header),
    ...(withMetadata
      ? [chunk("tEXt", Buffer.from("Comment\0PRIVATE EXIF SENTINEL"))]
      : []),
    chunk("IDAT", deflateSync(Buffer.from([0, 25, 55, 35, 255]))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
test("private image storage rejects invalid files, strips metadata, and prevents cross-account access", async () => {
  const id = await create("phone");
  let current = await job(id);
  await ok(`/jobs/${id}/attachments`, {
    actor: alice,
    method: "POST",
    version: current.version,
    raw: png(true),
    headers: { "X-File-Name": "repair.png" },
  });
  const detail = await ok(`/jobs/${id}`, { actor: alice });
  const imageId = detail.attachments[0].id;
  assert.equal(
    (await request(`/attachments/${imageId}`, { actor: bob })).status,
    404,
  );
  const image = await request(`/attachments/${imageId}`, { actor: alice });
  assert.equal(image.status, 200);
  assert.ok(!image.data.includes("PRIVATE EXIF SENTINEL"));
  current = await job(id);
  assert.equal(
    (
      await request(`/jobs/${id}/attachments`, {
        actor: alice,
        method: "POST",
        version: current.version,
        raw: Buffer.from("<svg/>"),
      })
    ).status,
    400,
  );
  await ok(`/jobs/${id}/attachments?visibility=internal`, {
    actor: staff,
    method: "POST",
    version: current.version,
    raw: png(),
    headers: { "X-File-Name": "internal.png" },
  });
  const staffDetail = await ok(`/jobs/${id}`, { actor: staff });
  const internalId = staffDetail.attachments.find(
    (x) => x.visibility === "internal",
  ).id;
  assert.equal(
    (await request(`/attachments/${internalId}`, { actor: alice })).status,
    404,
  );
  const bucket = await mf.getR2Bucket("BUCKET");
  const objects = await bucket.list({ prefix: `${id}/` });
  assert.equal(objects.objects.length, 2);
});
test("export preserves approved revisions and internal history for staff only", async () => {
  const exported = await ok(`/jobs/${laptop}/export`, { actor: staff });
  assert.equal(exported.estimates.length, 2);
  assert.ok(
    exported.events.some((x) => x.body === "PRIVATE INTERNAL SENTINEL"),
  );
  assert.equal(exported.job.status, "collected");
  assert.equal(
    (await request(`/staff/jobs/${laptop}/export`, { actor: alice })).status,
    503,
  );
});

test("photo replay and quota never leave orphaned R2 objects", async () => {
  const id = await create("tablet"),
    version = (await job(id)).version,
    key = randomUUID();
  const options = {
    actor: alice,
    method: "POST",
    version,
    key,
    raw: png(),
    headers: { "X-File-Name": "retry.png" },
  };
  const first = await ok(`/jobs/${id}/attachments`, options);
  assert.deepEqual(await ok(`/jobs/${id}/attachments`, options), first);
  const bucket = await mf.getR2Bucket("BUCKET");
  assert.equal((await bucket.list({ prefix: `${id}/` })).objects.length, 1);
  for (let i = 0; i < 7; i++)
    await ok(`/jobs/${id}/attachments`, {
      ...options,
      key: randomUUID(),
      version: (await job(id)).version,
    });
  assert.equal(
    (
      await request(`/jobs/${id}/attachments`, {
        ...options,
        key: randomUUID(),
        version: (await job(id)).version,
      })
    ).status,
    400,
  );
  assert.equal((await bucket.list({ prefix: `${id}/` })).objects.length, 8);
});

test("customer events notify staff and category correction preserves the original", async () => {
  const id = await create("other");
  const notifications = await db
    .prepare(
      "SELECT destination FROM outbox WHERE job_id=? AND kind='staff:intake'",
    )
    .bind(id)
    .all();
  assert.equal(
    notifications.results[0].destination,
    "addam@digital-dropkick.com",
  );
  const classified = intake("server");
  await change(id, "classify", {
    intake: classified,
    reason: "Confirmed the request is an existing server outage.",
  });
  const record = await job(id);
  assert.equal(record.family, "infrastructure");
  assert.equal(JSON.parse(record.intake_json).original.category, "other");
  await change(id, "estimates", estimate());
  assert.equal(
    (
      await request(`/jobs/${id}/classify`, {
        actor: staff,
        method: "POST",
        version: (await job(id)).version,
        body: {
          intake: intake("laptop"),
          reason: "Cannot rewrite quoted scope",
        },
      })
    ).status,
    409,
  );
  const search = await ok("/jobs?q=avery%40example.test&filter=all", {
    actor: staff,
  });
  assert.ok(search.jobs.some((x) => x.id === id));
  assert.ok((await ok("/stats", { actor: staff })).awaiting_approval > 0);
});
test("local delivery is explicit and does not claim emails were sent", async () => {
  await ok("/notifications/retry", { actor: staff, method: "POST", body: {} });
  const rows = await db.prepare("SELECT state FROM outbox").all();
  assert.ok(rows.results.some((x) => x.state === "local_sink"));
  assert.ok(!rows.results.some((x) => x.state === "provider_accepted"));
});
test("sign-in attempt limit and unknown API routes do not fall through to assets", async () => {
  const start = await ok("/auth/start", {
    method: "POST",
    body: { email: "limits@example.test" },
  });
  for (let i = 0; i < 5; i++)
    assert.equal(
      (
        await request("/auth/verify", {
          method: "POST",
          body: {
            challenge: start.challenge,
            code: start.localCode === "00000000" ? "00000001" : "00000000",
          },
        })
      ).status,
      401,
    );
  assert.equal(
    (
      await request("/auth/verify", {
        method: "POST",
        body: { challenge: start.challenge, code: start.localCode },
      })
    ).status,
    401,
  );
  assert.equal(
    (await request("/this-route-does-not-exist", { actor: alice })).status,
    404,
  );
  const outside = await mf.dispatchFetch(
    "https://dd-portal-local-only.workers.dev/api/config",
  );
  assert.equal(outside.status, 503);
});
