import { createRemoteJWKSet, jwtVerify } from "jose";
import { HTTPException } from "hono/http-exception";
import type { Context } from "hono";
import type { Actor, AppEnv, Env } from "./types";

const encoder = new TextEncoder();
export const now = () => new Date().toISOString();
export const seconds = () => Math.floor(Date.now() / 1000);
export const uid = () => crypto.randomUUID();
export const token = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
export async function hash(value: string | Uint8Array) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        typeof value === "string"
          ? encoder.encode(value)
          : (value as Uint8Array<ArrayBuffer>),
      ),
    ),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
}
export async function hmac(value: string, secret: string) {
  if (!secret || secret.length < 32)
    throw new HTTPException(503, { message: "Sign-in is not configured yet." });
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return Array.from(
    new Uint8Array(
      await crypto.subtle.sign("HMAC", key, encoder.encode(value)),
    ),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
}
export function local(request: Request, env: Env) {
  return (
    env.ENVIRONMENT === "local" &&
    ["127.0.0.1", "localhost", "[::1]"].includes(new URL(request.url).hostname)
  );
}
export function cookieName(request: Request, env: Env) {
  return local(request, env) ? "dd_local_session" : "__Host-dd_session";
}
export function cookie(
  request: Request,
  env: Env,
  value: string,
  maxAge = 43200,
) {
  return `${cookieName(request, env)}=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${local(request, env) ? "" : "; Secure"}`;
}
export function checkOrigin(c: Context<AppEnv>) {
  const origin = c.req.header("Origin");
  const allowed = local(c.req.raw, c.env)
    ? [
        new URL(c.req.url).origin,
        "http://127.0.0.1:8787",
        "http://127.0.0.1:5173",
        "http://localhost:8787",
      ]
    : [c.env.PUBLIC_ORIGIN];
  if (
    !origin ||
    !allowed.includes(origin) ||
    c.req.header("Sec-Fetch-Site") === "cross-site"
  )
    throw new HTTPException(403, {
      message: "Please submit this action from the portal.",
    });
}
export async function customer(c: Context<AppEnv>): Promise<Actor> {
  const name = cookieName(c.req.raw, c.env);
  const raw = c.req
    .header("Cookie")
    ?.split(";")
    .map((v) => v.trim())
    .find((v) => v.startsWith(`${name}=`))
    ?.slice(name.length + 1);
  if (!raw || !/^[a-f0-9]{64}$/.test(raw))
    throw new HTTPException(401, { message: "Sign in to see your work." });
  const sessionHash = await hash(raw);
  const row = await c.env.DB.prepare(
    "SELECT c.id,c.email,c.name,s.csrf FROM sessions s JOIN customers c ON c.id=s.customer_id WHERE s.hash=? AND s.expires_at>?",
  )
    .bind(sessionHash, seconds())
    .first<{ id: string; email: string; name: string; csrf: string }>();
  if (!row)
    throw new HTTPException(401, {
      message: "Your session has expired. Sign in again to continue.",
    });
  return { ...row, kind: "customer", sessionHash };
}
const keySets = new Map<string, ReturnType<typeof createRemoteJWKSet>>();
export async function staff(c: Context<AppEnv>): Promise<Actor> {
  let email: string;
  if (local(c.req.raw, c.env) && c.req.header("X-Local-Staff") === "preview")
    email = c.env.STAFF_EMAIL.toLowerCase();
  else {
    if (
      !c.env.ACCESS_AUD ||
      !c.env.ACCESS_TEAM_DOMAIN ||
      !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(
        c.env.ACCESS_TEAM_DOMAIN,
      )
    )
      throw new HTTPException(503, {
        message: "Staff sign-in has not been configured.",
      });
    const jwt = c.req.header("Cf-Access-Jwt-Assertion");
    if (!jwt)
      throw new HTTPException(401, { message: "Staff sign-in is required." });
    try {
      let keys = keySets.get(c.env.ACCESS_TEAM_DOMAIN);
      if (!keys) {
        keys = createRemoteJWKSet(
          new URL(`${c.env.ACCESS_TEAM_DOMAIN}/cdn-cgi/access/certs`),
        );
        keySets.set(c.env.ACCESS_TEAM_DOMAIN, keys);
      }
      const { payload } = await jwtVerify(jwt, keys, {
        issuer: c.env.ACCESS_TEAM_DOMAIN,
        audience: c.env.ACCESS_AUD,
        algorithms: ["RS256"],
        requiredClaims: ["exp", "iat", "sub", "email"],
      });
      if (typeof payload.email !== "string") throw new Error("Missing email");
      email = payload.email.toLowerCase();
    } catch {
      throw new HTTPException(403, {
        message: "Staff identity could not be verified.",
      });
    }
  }
  const membership = await c.env.DB.prepare(
    "SELECT role FROM staff WHERE email=? AND active=1",
  )
    .bind(email)
    .first<{ role: "owner" | "technician" }>();
  if (!membership)
    throw new HTTPException(403, {
      message: "This account does not have staff access.",
    });
  return {
    kind: "staff",
    id: email,
    email,
    name: email.split("@")[0],
    role: membership.role,
    csrf: await hmac(
      `staff:${email}:${Math.floor(seconds() / 43200)}`,
      c.env.AUTH_SECRET,
    ),
  };
}
export async function rateLimit(
  env: Env,
  key: string,
  limit: number,
  window = 600,
) {
  const id = await hash(`${key}:${Math.floor(seconds() / window)}`);
  const row = await env.DB.prepare(
    "INSERT INTO rate_limits(id,count,expires_at) VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET count=count+1 RETURNING count",
  )
    .bind(id, seconds() + window)
    .first<{ count: number }>();
  if (!row || row.count > limit)
    throw new HTTPException(429, {
      message:
        "Too many attempts. Please wait a few minutes before trying again.",
    });
}
export async function turnstile(c: Context<AppEnv>, response: unknown) {
  if (local(c.req.raw, c.env)) return;
  if (!c.env.TURNSTILE_SECRET || typeof response !== "string" || !response)
    throw new HTTPException(400, {
      message: "Complete the sign-in verification first.",
    });
  const res = await fetch(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    {
      method: "POST",
      body: new URLSearchParams({
        secret: c.env.TURNSTILE_SECRET,
        response,
        remoteip: c.req.header("CF-Connecting-IP") || "",
      }),
      signal: AbortSignal.timeout(10000),
    },
  );
  const data = (await res.json()) as {
    success: boolean;
    hostname: string;
    action: string;
  };
  if (
    !data.success ||
    data.hostname !== new URL(c.env.PUBLIC_ORIGIN).hostname ||
    data.action !== "signin"
  )
    throw new HTTPException(400, {
      message: "Verification expired. Please try again.",
    });
}
export async function readJson(c: Context<AppEnv>) {
  if (!c.req.header("Content-Type")?.startsWith("application/json"))
    throw new HTTPException(415, { message: "Expected a JSON request." });
  const reader = c.req.raw.body?.getReader();
  if (!reader)
    throw new HTTPException(400, { message: "Missing request body." });
  let size = 0;
  const parts: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 65536) {
      await reader.cancel();
      throw new HTTPException(413, { message: "This request is too large." });
    }
    parts.push(value);
  }
  const all = new Uint8Array(size);
  let offset = 0;
  for (const p of parts) {
    all.set(p, offset);
    offset += p.length;
  }
  try {
    return JSON.parse(new TextDecoder().decode(all));
  } catch {
    throw new HTTPException(400, { message: "Invalid JSON request." });
  }
}
