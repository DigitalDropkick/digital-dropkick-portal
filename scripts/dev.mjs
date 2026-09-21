import { spawn, spawnSync } from "node:child_process";
const wrangler = "node_modules/wrangler/bin/wrangler.js";
const port = Number(process.env.PORTAL_DEV_PORT || 8787);
const inspector = Number(process.env.PORTAL_INSPECTOR_PORT || 9229);
if (
  ![port, inspector].every(
    (value) => Number.isInteger(value) && value > 1023 && value < 65536,
  )
) {
  throw new Error("Choose local development ports from 1024 to 65535.");
}
for (const args of [
  ["node_modules/vite/bin/vite.js", "build"],
  [wrangler, "d1", "migrations", "apply", "DB", "--local"],
]) {
  const result = spawnSync(process.execPath, args, { stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status || 1);
}
const child = spawn(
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
    String(inspector),
    "--var",
    `PUBLIC_ORIGIN:http://127.0.0.1:${port}`,
  ],
  { stdio: "inherit" },
);
process.on("SIGINT", () => child.kill("SIGINT"));
child.on("exit", (code) => process.exit(code || 0));
