import { spawn, spawnSync } from "node:child_process";
const wrangler = "node_modules/wrangler/bin/wrangler.js";
for (const args of [
  ["node_modules/vite/bin/vite.js", "build"],
  [wrangler, "d1", "migrations", "apply", "DB", "--local"],
]) {
  const result = spawnSync(process.execPath, args, { stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status || 1);
}
const child = spawn(
  process.execPath,
  [wrangler, "dev", "--local", "--ip", "127.0.0.1", "--port", "8787"],
  { stdio: "inherit" },
);
process.on("SIGINT", () => child.kill("SIGINT"));
child.on("exit", (code) => process.exit(code || 0));
