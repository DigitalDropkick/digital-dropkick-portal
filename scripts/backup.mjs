import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { validateConfig } from "./release.mjs";
process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const environment = process.argv[2];
if (!["local", "staging", "production"].includes(environment))
  throw new Error("Use: node scripts/backup.mjs local|staging|production");
const local = environment === "local",
  configFile = local ? "wrangler.jsonc" : `wrangler.${environment}.json`;
const config = local
  ? {
      vars: { PUBLIC_ORIGIN: "http://127.0.0.1:8787" },
      r2_buckets: [{ bucket_name: "dd-portal-local" }],
    }
  : JSON.parse(readFileSync(configFile, "utf8"));
if (!local) validateConfig(config, environment);
if (!local) {
  const response = await fetch(config.vars.PUBLIC_ORIGIN + "/api/config", {
    redirect: "error",
  });
  if (!response.ok || (await response.json()).readOnly !== true)
    throw new Error(
      "Publish READ_ONLY=true before a consistent database and image backup.",
    );
}
const stamp = new Date().toISOString().replace(/[:.]/g, "-"),
  directory = join("exports", `${environment}-${stamp}`);
mkdirSync(join(directory, "objects"), { recursive: true, mode: 0o700 });
const wrangler = (...args) => {
  const result = spawnSync(
    process.execPath,
    [
      "node_modules/wrangler/bin/wrangler.js",
      ...args,
      "--config",
      configFile,
      local ? "--local" : "--remote",
    ],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  if (result.status !== 0)
    throw new Error(
      `Backup command failed: ${args.slice(0, 3).join(" ")}. Partial backup is not complete.`,
    );
  return result.stdout.trim();
};
const sqlPath = join(directory, "database.sql");
wrangler("d1", "export", "DB", "--output", sqlPath);
const attachments = JSON.parse(
  wrangler(
    "d1",
    "execute",
    "DB",
    "--json",
    "--command",
    "SELECT object_key,sha256,size FROM attachments ORDER BY object_key",
  ),
)[0].results;
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const manifest = {
  version: 1,
  environment,
  createdAt: new Date().toISOString(),
  databaseSha256: digest(readFileSync(sqlPath)),
  objects: [],
  counts: {},
};
for (const row of attachments) {
  if (
    !/^[a-f0-9-]{36}\/[a-f0-9-]{36}\.png$/.test(row.object_key) ||
    !/^[a-f0-9]{64}$/.test(row.sha256)
  )
    throw new Error("Invalid stored object identity.");
  const file = row.object_key.replace("/", "_");
  wrangler(
    "r2",
    "object",
    "get",
    `${config.r2_buckets[0].bucket_name}/${row.object_key}`,
    "--file",
    join(directory, "objects", file),
  );
  const bytes = readFileSync(join(directory, "objects", file));
  if (bytes.length !== row.size || digest(bytes) !== row.sha256)
    throw new Error("Image backup failed integrity validation.");
  manifest.objects.push({ ...row, file });
}
// Load the entire export into an independent SQLite database, preserving its
// real schema and triggers. This catches unusable exports before calling them backups.
const restored = new DatabaseSync(":memory:");
restored.exec(readFileSync(sqlPath, "utf8"));
for (const table of [
  "customers",
  "staff",
  "jobs",
  "events",
  "estimates",
  "decisions",
  "attachments",
  "outbox",
])
  manifest.counts[table] = restored
    .prepare(`SELECT count(*) count FROM ${table}`)
    .get().count;
const issues = restored.prepare("PRAGMA foreign_key_check").all();
if (issues.length) throw new Error("Restored database has broken references.");
for (const row of restored
  .prepare("SELECT object_key,sha256,size FROM attachments")
  .all())
  if (
    !manifest.objects.some(
      (item) =>
        item.object_key === row.object_key &&
        item.sha256 === row.sha256 &&
        item.size === row.size,
    )
  )
    throw new Error(
      "Restored database references an image missing from the backup.",
    );
restored.close();
writeFileSync(
  join(directory, "manifest.json"),
  JSON.stringify(manifest, null, 2) + "\n",
  { mode: 0o600 },
);
console.log(
  `Backup and independent SQL restore validation complete: ${directory}. ${manifest.objects.length} private images verified. Keep this directory encrypted and outside Git.`,
);
