import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { validateConfig } from "../scripts/release.mjs";
test("release guard rejects placeholders, shared hosts, exposed secrets and alternate preview URLs", async () => {
  const config = JSON.parse(
    await readFile("deploy/staging.example.json", "utf8"),
  );
  assert.throws(() => validateConfig(config, "staging"));
  config.vars.ACCESS_TEAM_DOMAIN =
    "https://digital-dropkick.cloudflareaccess.com";
  config.vars.ACCESS_AUD = "a".repeat(64);
  config.vars.TURNSTILE_SITE_KEY = "real-site-key-fixture";
  config.d1_databases[0].database_id = "01234567-89ab-cdef-0123-456789abcdef";
  assert.equal(validateConfig(config, "staging"), true);
  for (const mutate of [
    (x) => (x.workers_dev = true),
    (x) => (x.preview_urls = true),
    (x) => (x.routes[0].pattern = "digital-dropkick.com"),
    (x) => (x.vars.AUTH_SECRET = "unsafe"),
    (x) => (x.d1_databases[0].database_name = "dd-portal-production"),
    (x) => (x.vars.EMAIL_ALLOWLIST = "everyone@example.com"),
  ]) {
    const bad = structuredClone(config);
    mutate(bad);
    assert.throws(() => validateConfig(bad, "staging"));
  }
});
