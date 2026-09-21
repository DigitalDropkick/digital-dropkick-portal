import { spawnSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const wrangler = "node_modules/wrangler/bin/wrangler.js";
const run = (command, args, capture = false) => {
  const result = spawnSync(command, args, {
    stdio: capture ? "pipe" : "inherit",
    encoding: "utf8",
    shell: false,
  });
  if (result.status !== 0) throw new Error(`${command} ${args[0]} failed.`);
  return result.stdout?.trim();
};
const node = (...args) => run(process.execPath, args);
function check() {
  node("node_modules/typescript/bin/tsc", "--noEmit");
  node(
    "node_modules/typescript/bin/tsc",
    "--noEmit",
    "-p",
    "tsconfig.worker.json",
  );
  node("node_modules/vite/bin/vite.js", "build");
  node(wrangler, "deploy", "--dry-run", "--outdir", "build/worker");
  node(
    "--test",
    "--test-concurrency=1",
    "tests/runtime.test.mjs",
    "tests/security.test.mjs",
    "tests/release.test.mjs",
    "tests/handoff.test.mjs",
  );
}
export function validateConfig(config, environment) {
  const host = `${environment === "production" ? "portal" : "portal-staging"}.digital-dropkick.com`;
  const required = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  required(
    ["staging", "production"].includes(environment),
    "Unknown environment.",
  );
  required(
    config.name === `dd-portal-${environment}`,
    "Worker name must match the environment.",
  );
  required(
    config.account_id === "d555d22d3c77165e6a574f64034f327b",
    "Wrong Cloudflare account.",
  );
  required(
    config.vars?.ENVIRONMENT === environment &&
      config.vars.PUBLIC_ORIGIN === `https://${host}`,
    "Invalid environment or origin.",
  );
  required(
    config.workers_dev === false && config.preview_urls === false,
    "Unprotected alternate hostnames must be disabled.",
  );
  required(
    config.routes?.length === 1 &&
      config.routes[0].pattern === host &&
      config.routes[0].custom_domain === true,
    "Only the intended portal hostname may be published.",
  );
  required(
    config.assets?.binding === "ASSETS" &&
      config.assets.run_worker_first === true,
    "Worker must authenticate requests before asset fallback.",
  );
  required(
    config.vars.STAFF_EMAIL === "addam@digital-dropkick.com" &&
      config.vars.REPLY_TO === "addam@digital-dropkick.com",
    "Staff and reply address need review.",
  );
  required(
    !("AUTH_SECRET" in config.vars) &&
      !("TURNSTILE_SECRET" in config.vars) &&
      !("RESEND_API_KEY" in config.vars),
    "Secrets belong in Worker secrets, not config.",
  );
  required(
    /^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(
      config.vars.ACCESS_TEAM_DOMAIN || "",
    ) && !/REPLACE|example|test/i.test(config.vars.ACCESS_TEAM_DOMAIN || ""),
    "Configure the real Access team.",
  );
  required(
    /^[a-f0-9]{64}$/.test(config.vars.ACCESS_AUD || ""),
    "Configure the Access application audience.",
  );
  required(
    !!config.vars.TURNSTILE_SITE_KEY &&
      !/REPLACE|000000000000/i.test(config.vars.TURNSTILE_SITE_KEY),
    "Configure a real Turnstile site key.",
  );
  required(
    ["cloudflare", "resend"].includes(config.vars.EMAIL_MODE),
    "Configure an actual email provider.",
  );
  required(
    config.vars.EMAIL_FROM === "portal@mail.digital-dropkick.com",
    "Sender must be the reviewed dedicated sending subdomain.",
  );
  if (config.vars.EMAIL_MODE === "cloudflare")
    required(
      config.send_email?.some(
        (x) =>
          x.name === "EMAIL" &&
          x.allowed_sender_addresses?.includes(config.vars.EMAIL_FROM),
      ),
      "Restrict the native email binding to the reviewed sender.",
    );
  required(
    ["true", "false"].includes(config.vars.READ_ONLY),
    "Set READ_ONLY explicitly.",
  );
  if (environment === "staging")
    required(
      config.vars.EMAIL_ALLOWLIST === "addam@digital-dropkick.com",
      "Staging email must be restricted to the owner.",
    );
  required(
    config.d1_databases?.length === 1 &&
      config.d1_databases[0].binding === "DB" &&
      config.d1_databases[0].database_name === `dd-portal-${environment}` &&
      /^[a-f0-9-]{36}$/.test(config.d1_databases[0].database_id) &&
      !/^00000000/.test(config.d1_databases[0].database_id),
    "Configure a real environment-specific D1 database.",
  );
  required(
    config.r2_buckets?.length === 1 &&
      config.r2_buckets[0].binding === "BUCKET" &&
      config.r2_buckets[0].bucket_name === `dd-portal-${environment}-private`,
    "Use the environment-specific private bucket.",
  );
  required(
    config.triggers?.crons?.includes("*/5 * * * *"),
    "Configure notification dispatch.",
  );
  return true;
}
function main() {
  const [mode, ...args] = process.argv.slice(2);
  if (mode === "check") {
    check();
    return;
  }
  if (!["staging", "production"].includes(mode))
    throw new Error("Use check, staging, or production.");
  const file = `wrangler.${mode}.json`;
  if (!existsSync(file))
    throw new Error(
      `Copy deploy/${mode}.example.json to ${file} and complete the provisioning steps first.`,
    );
  const config = JSON.parse(readFileSync(file, "utf8"));
  validateConfig(config, mode);
  const otherFile = `wrangler.${mode === "production" ? "staging" : "production"}.json`;
  if (existsSync(otherFile)) {
    const other = JSON.parse(readFileSync(otherFile, "utf8"));
    if (
      other.d1_databases?.[0]?.database_id ===
        config.d1_databases[0].database_id ||
      other.r2_buckets?.[0]?.bucket_name === config.r2_buckets[0].bucket_name
    )
      throw new Error("Staging and production storage must be isolated.");
  }
  const commit = args[args.indexOf("--commit") + 1];
  const head = run("git", ["rev-parse", "HEAD"], true);
  if (!/^[a-f0-9]{40}$/.test(commit || "") || commit !== head)
    throw new Error("Pass --commit with the reviewed full HEAD SHA.");
  if (run("git", ["status", "--porcelain"], true))
    throw new Error("Commit reviewed source before deployment.");
  if (run("git", ["branch", "--show-current"], true) !== "main")
    throw new Error("Deploy from reviewed main.");
  run("git", ["fetch", "origin", "main"]);
  if (run("git", ["rev-parse", "origin/main"], true) !== head)
    throw new Error("Local main differs from GitHub.");
  const secrets = JSON.parse(
    run(process.execPath, [wrangler, "secret", "list", "--config", file], true),
  );
  for (const name of [
    "AUTH_SECRET",
    "TURNSTILE_SECRET",
    ...(config.vars.EMAIL_MODE === "resend" ? ["RESEND_API_KEY"] : []),
  ])
    if (!secrets.some((x) => x.name === name))
      throw new Error(`Missing Worker secret: ${name}`);
  if (
    mode === "production" &&
    !args.includes("--staging-verified") &&
    !args.includes("--owner-approved-pilot")
  )
    throw new Error(
      "Pass --staging-verified after full acceptance, or --owner-approved-pilot after explicit owner approval with remaining checks documented.",
    );
  if (mode === "production" && args.includes("--owner-approved-pilot"))
    console.log(
      "Owner-approved pilot: full cloud workflow acceptance remains outstanding. Configuration, secrets, Git, build and security checks still apply.",
    );
  check();
  if (
    run("git", ["status", "--porcelain"], true) ||
    run("git", ["rev-parse", "HEAD"], true) !== head
  )
    throw new Error("Source changed during validation.");
  node(wrangler, "deploy", "--config", file);
  console.log(
    `Published ${commit}. Complete the real browser, email, and backup checks in docs/DEPLOYMENT.md before linking from the main website.`,
  );
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
