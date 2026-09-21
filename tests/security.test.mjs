import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { generateKeyPair, exportJWK, SignJWT } from "jose";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";

const origin = "https://portal-staging.example.test",
  team = "https://dd-test.cloudflareaccess.com",
  aud = "test-access-audience";
let mf,
  db,
  privateKey,
  publicJwk,
  jwt,
  mail = [],
  rejectMail = false,
  captcha = {
    success: true,
    hostname: "portal-staging.example.test",
    action: "signin",
  };
async function assertion(overrides = {}, key = privateKey) {
  return new SignJWT({ email: "addam@digital-dropkick.com", ...overrides })
    .setProtectedHeader({ alg: "RS256", kid: "test-key" })
    .setIssuer(team)
    .setAudience(aud)
    .setSubject("staff-subject")
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(key);
}
async function request(path, { method = "GET", body, headers = {} } = {}) {
  return mf.dispatchFetch(origin + path, {
    method,
    headers: { Origin: origin, "Content-Type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
before(async () => {
  const keys = await generateKeyPair("RS256");
  privateKey = keys.privateKey;
  publicJwk = {
    ...(await exportJWK(keys.publicKey)),
    kid: "test-key",
    alg: "RS256",
  };
  jwt = await assertion();
  mf = new Miniflare(
    convertV4MiniflareOptions({
      workers: [
        {
          name: "security-test",
          modules: true,
          scriptPath: "build/worker/index.js",
          compatibilityDate: "2026-09-20",
          compatibilityFlags: ["nodejs_compat"],
          d1Databases: ["DB"],
          r2Buckets: ["BUCKET"],
          serviceBindings: { ASSETS: () => new Response("fixture") },
          bindings: {
            ENVIRONMENT: "staging",
            PUBLIC_ORIGIN: origin,
            STAFF_EMAIL: "addam@digital-dropkick.com",
            REPLY_TO: "addam@digital-dropkick.com",
            EMAIL_MODE: "resend",
            EMAIL_FROM: "portal@mail.example.test",
            EMAIL_ALLOWLIST: "avery@example.test,addam@digital-dropkick.com",
            RESEND_API_KEY: "synthetic-only",
            READ_ONLY: "false",
            AUTH_SECRET: "synthetic-auth-secret-never-used-in-deployment",
            ACCESS_TEAM_DOMAIN: team,
            ACCESS_AUD: aud,
            TURNSTILE_SECRET: "synthetic-turnstile-secret",
            TURNSTILE_SITE_KEY: "synthetic-site-key",
          },
          outboundService: async (req) => {
            const url = new URL(req.url);
            if (req.url === team + "/cdn-cgi/access/certs")
              return Response.json({ keys: [publicJwk] });
            if (url.hostname === "challenges.cloudflare.com")
              return Response.json(captcha);
            if (req.url === "https://api.resend.com/emails") {
              if (rejectMail)
                return new Response("fixture failure", { status: 503 });
              mail.push({
                body: await req.json(),
                key: req.headers.get("Idempotency-Key"),
              });
              return Response.json({ id: "fixture-" + randomUUID() });
            }
            throw new Error(
              "Unexpected external request blocked in test: " + url.hostname,
            );
          },
        },
      ],
    }),
  );
  db = await mf.getD1Database("DB");
  let statement = "";
  for (const line of (
    await readFile("migrations/0001_portal.sql", "utf8")
  ).split("\n")) {
    if (!line.trim()) continue;
    statement += line + "\n";
    if (
      line.trim().endsWith(";") &&
      (!statement.trim().startsWith("CREATE TRIGGER") ||
        line.trim() === "END;" ||
        line.trim().startsWith("CREATE TRIGGER"))
    ) {
      await db.prepare(statement).run();
      statement = "";
    }
  }
  await db
    .prepare(
      "INSERT INTO staff(email,role) VALUES('addam@digital-dropkick.com','owner')",
    )
    .run();
});
after(async () => {
  await mf?.dispose();
});

test("remote staff access requires valid signature, issuer, audience, expiry and active membership", async () => {
  assert.equal(
    (
      await request("/api/staff/me", {
        headers: { "X-Local-Staff": "preview" },
      })
    ).status,
    401,
  );
  assert.equal((await request("/staff")).status, 401);
  assert.equal(
    (
      await request("/api/staff/me", {
        headers: { "Cf-Access-Jwt-Assertion": jwt },
      })
    ).status,
    200,
  );
  const wrong = (await generateKeyPair("RS256")).privateKey;
  const bad = [
    await assertion({}, wrong),
    await assertion({ email: "outsider@example.test" }),
    await new SignJWT({ email: "addam@digital-dropkick.com" })
      .setProtectedHeader({ alg: "RS256", kid: "test-key" })
      .setIssuer("https://wrong.cloudflareaccess.com")
      .setAudience(aud)
      .setSubject("s")
      .setIssuedAt()
      .setExpirationTime("10m")
      .sign(privateKey),
    await new SignJWT({ email: "addam@digital-dropkick.com" })
      .setProtectedHeader({ alg: "RS256", kid: "test-key" })
      .setIssuer(team)
      .setAudience("wrong-audience")
      .setSubject("s")
      .setIssuedAt()
      .setExpirationTime("10m")
      .sign(privateKey),
    await new SignJWT({ email: "addam@digital-dropkick.com" })
      .setProtectedHeader({ alg: "RS256", kid: "test-key" })
      .setIssuer(team)
      .setAudience(aud)
      .setSubject("s")
      .setIssuedAt()
      .setExpirationTime(1)
      .sign(privateKey),
  ];
  for (const token of bad)
    assert.equal(
      (
        await request("/api/staff/me", {
          headers: { "Cf-Access-Jwt-Assertion": token },
        })
      ).status,
      403,
    );
  await db.prepare("UPDATE staff SET active=0").run();
  assert.equal(
    (
      await request("/api/staff/me", {
        headers: { "Cf-Access-Jwt-Assertion": jwt },
      })
    ).status,
    403,
  );
  await db.prepare("UPDATE staff SET active=1").run();
});

test("remote customer auth verifies Turnstile and sends no code in responses", async () => {
  assert.equal(
    (
      await request("/api/auth/start", {
        method: "POST",
        body: { email: "avery@example.test" },
      })
    ).status,
    400,
  );
  captcha = { ...captcha, hostname: "wrong.example.test" };
  assert.equal(
    (
      await request("/api/auth/start", {
        method: "POST",
        body: { email: "avery@example.test", turnstile: "fixture" },
      })
    ).status,
    400,
  );
  captcha = {
    success: true,
    hostname: "portal-staging.example.test",
    action: "wrong",
  };
  assert.equal(
    (
      await request("/api/auth/start", {
        method: "POST",
        body: { email: "avery@example.test", turnstile: "fixture" },
      })
    ).status,
    400,
  );
  captcha = { ...captcha, action: "signin" };
  const start = await request("/api/auth/start", {
    method: "POST",
    body: { email: "avery@example.test", turnstile: "fixture" },
  });
  assert.equal(start.status, 200);
  const data = await start.json();
  assert.equal(data.localCode, undefined);
  const code = mail.at(-1).body.text.match(/code is (\d{8})/)[1];
  const verify = await request("/api/auth/verify", {
    method: "POST",
    body: { challenge: data.challenge, code },
  });
  assert.equal(verify.status, 200);
  const cookie = verify.headers.get("set-cookie");
  assert.match(cookie, /^__Host-dd_session=/);
  assert.match(cookie, /; Secure/);
  assert.ok(!cookie.includes("Domain="));
  assert.equal(
    (
      await request("/api/auth/verify", {
        method: "POST",
        body: { challenge: data.challenge, code },
      })
    ).status,
    401,
  );
  assert.equal(
    (
      await request("/api/auth/start", {
        method: "POST",
        body: { email: "not-allowed@example.test", turnstile: "fixture" },
      })
    ).status,
    503,
  );
  const before = mail.length;
  rejectMail = true;
  assert.equal(
    (
      await request("/api/auth/start", {
        method: "POST",
        body: { email: "avery@example.test", turnstile: "fixture" },
      })
    ).status,
    503,
  );
  assert.equal(mail.length, before);
  rejectMail = false;
});

test("notification failure is retryable and provider acceptance does not claim delivery", async () => {
  const stamp = new Date().toISOString(),
    customer = (
      await db
        .prepare("SELECT id FROM customers WHERE email=?")
        .bind("avery@example.test")
        .first()
    ).id,
    job = randomUUID();
  await db
    .prepare(
      "INSERT INTO jobs(id,reference,customer_id,category,family,title,description,intake_json,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
    )
    .bind(
      job,
      "DD-FIXTURE",
      customer,
      "laptop",
      "hardware",
      "Fixture laptop",
      "Fixture request",
      "{}",
      "intake_received",
      stamp,
      stamp,
    )
    .run();
  const notification = randomUUID();
  await db
    .prepare(
      "INSERT INTO outbox(id,job_id,destination,kind,available_at,created_at) VALUES(?,?,?,?,0,?)",
    )
    .bind(notification, job, "avery@example.test", "message", stamp)
    .run();
  const me = await (
    await request("/api/staff/me", {
      headers: { "Cf-Access-Jwt-Assertion": jwt },
    })
  ).json();
  const options = {
    method: "POST",
    body: {},
    headers: { "Cf-Access-Jwt-Assertion": jwt, "X-CSRF-Token": me.csrf },
  };
  rejectMail = true;
  assert.equal(
    (await request("/api/staff/notifications/retry", options)).status,
    200,
  );
  let state = await db
    .prepare("SELECT * FROM outbox WHERE id=?")
    .bind(notification)
    .first();
  assert.equal(state.state, "failed");
  assert.equal(state.attempts, 1);
  rejectMail = false;
  await db
    .prepare("UPDATE outbox SET available_at=0 WHERE id=?")
    .bind(notification)
    .run();
  await request("/api/staff/notifications/retry", options);
  state = await db
    .prepare("SELECT * FROM outbox WHERE id=?")
    .bind(notification)
    .first();
  assert.equal(state.state, "provider_accepted");
  assert.match(state.provider_id, /fixture/);
  assert.equal(mail.at(-1).key, notification);
  const sent = mail.length;
  await request("/api/staff/notifications/retry", options);
  assert.equal(mail.length, sent);
});
