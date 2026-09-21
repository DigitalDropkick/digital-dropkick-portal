import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const backup = resolve(process.argv[2] || "");
const manifest = JSON.parse(
  await readFile(join(backup, "manifest.json"), "utf8"),
);
assert.equal(
  manifest.environment,
  "local",
  "This drill refuses staging/production backups.",
);
assert.ok(
  manifest.objects.length,
  "Use a local backup containing at least one image.",
);
const sql = await readFile(join(backup, "database.sql"));
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
assert.equal(digest(sql), manifest.databaseSha256);
const db = new DatabaseSync(":memory:");
db.exec(sql.toString());
const fixture = db
  .prepare(
    "SELECT j.id,c.email FROM jobs j JOIN customers c ON c.id=j.customer_id WHERE c.email LIKE '%@example.test' AND j.approved_estimate_id IS NOT NULL AND EXISTS(SELECT 1 FROM attachments a WHERE a.job_id=j.id AND a.visibility='public') LIMIT 1",
  )
  .get();
assert.ok(fixture, "Use an approved fictional job with a public image.");
const expected = {
  job: db
    .prepare("SELECT status,approved_estimate_id,handover FROM jobs WHERE id=?")
    .get(fixture.id),
  events: db
    .prepare("SELECT count(*) count FROM events WHERE job_id=?")
    .get(fixture.id).count,
  estimates: db
    .prepare("SELECT count(*) count FROM estimates WHERE job_id=?")
    .get(fixture.id).count,
  image: db
    .prepare(
      "SELECT id,sha256 FROM attachments WHERE job_id=? AND visibility='public' LIMIT 1",
    )
    .get(fixture.id),
};
db.close();
const state = await mkdtemp(join(tmpdir(), "ddportal-local-restore-"));
const wrangler = "node_modules/wrangler/bin/wrangler.js";
function run(args) {
  const result = spawnSync(process.execPath, [wrangler, ...args], {
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  assert.equal(
    result.status,
    0,
    `Local restore command failed: ${args.slice(0, 3).join(" ")}. State retained at ${state}.`,
  );
}
run([
  "d1",
  "execute",
  "DB",
  "--local",
  "--persist-to",
  state,
  "--file",
  join(backup, "database.sql"),
]);
for (const object of manifest.objects) {
  assert.match(object.object_key, /^[a-f0-9-]{36}\/[a-f0-9-]{36}\.png$/);
  assert.match(object.file, /^[a-f0-9_-]+\.png$/);
  const file = join(backup, "objects", object.file);
  const bytes = await readFile(file);
  assert.equal(digest(bytes), object.sha256);
  assert.equal(bytes.length, object.size);
  run([
    "r2",
    "object",
    "put",
    `dd-portal-local/${object.object_key}`,
    "--local",
    "--persist-to",
    state,
    "--file",
    file,
    "--content-type",
    "image/png",
  ]);
}
const port = 8807,
  origin = `http://127.0.0.1:${port}`;
const server = spawn(
  process.execPath,
  [
    wrangler,
    "dev",
    "--local",
    "--ip",
    "127.0.0.1",
    "--port",
    String(port),
    "--inspector-port",
    "9248",
    "--persist-to",
    state,
    "--var",
    `PUBLIC_ORIGIN:${origin}`,
  ],
  { stdio: "ignore", detached: true },
);
try {
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null)
      throw new Error(
        "Isolated restore server exited. Check port availability.",
      );
    try {
      const res = await fetch(`${origin}/api/config`);
      const config = await res.json();
      if (config.local === true && config.publicOrigin === origin) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  assert.ok(ready, "Isolated restore server did not become ready.");
  async function call(path, body, cookie) {
    const response = await fetch(origin + "/api" + path, {
      method: body ? "POST" : "GET",
      headers: {
        Origin: origin,
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    assert.equal(response.status, 200, `Restored ${path} failed`);
    return { response, data: await response.json() };
  }
  const start = (await call("/auth/start", { email: fixture.email })).data;
  const verified = await call("/auth/verify", {
    challenge: start.challenge,
    code: start.localCode,
  });
  const cookie = verified.response.headers.get("set-cookie").split(";")[0];
  const detail = (await call(`/jobs/${fixture.id}`, null, cookie)).data;
  assert.equal(detail.job.status, expected.job.status);
  assert.equal(
    detail.job.approved_estimate_id,
    expected.job.approved_estimate_id,
  );
  assert.equal(detail.job.handover, expected.job.handover);
  assert.equal(detail.estimates.length, expected.estimates);
  assert.ok(
    detail.estimates.some(
      (estimate) =>
        estimate.id === expected.job.approved_estimate_id &&
        estimate.decision === "approved",
    ),
  );
  const image = await fetch(`${origin}/api/attachments/${expected.image.id}`, {
    headers: { Cookie: cookie },
  });
  assert.equal(image.status, 200);
  assert.equal(
    digest(Buffer.from(await image.arrayBuffer())),
    expected.image.sha256,
  );
  const denied = await fetch(`${origin}/api/attachments/${expected.image.id}`);
  assert.equal(denied.status, 401);
  const staff = await fetch(`${origin}/api/staff/jobs/${fixture.id}`, {
    headers: { "X-Local-Staff": "preview" },
  }).then((r) => r.json());
  assert.equal(staff.events.length, expected.events);
  const result = {
    environment: "isolated local Workers/D1/R2",
    restoredState: state,
    imagesRestored: manifest.objects.length,
    approvedHistoryVerified: true,
    handoverVerified: true,
    authenticatedImageHashVerified: true,
    anonymousImageDenied: true,
    cloudVerified: false,
  };
  await writeFile(
    join(backup, "isolated-restore-results.json"),
    JSON.stringify(result, null, 2) + "\n",
    { mode: 0o600 },
  );
  console.log(
    `PASS isolated local restore: database and ${manifest.objects.length} image(s), approval history, handover, authenticated image SHA-256, and anonymous access denial. State retained at ${state}.`,
  );
} finally {
  process.kill(-server.pid, "SIGTERM");
}
