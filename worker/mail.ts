import { seconds } from "./security";
import type { Env } from "./types";
export async function sendMail(
  env: Env,
  to: string,
  subject: string,
  text: string,
  key: string,
) {
  if (!env.EMAIL_FROM) throw new Error("Email sender is not configured");
  if (
    env.ENVIRONMENT !== "production" &&
    !(env.EMAIL_ALLOWLIST || "")
      .split(",")
      .map((x) => x.trim().toLowerCase())
      .includes(to.toLowerCase())
  )
    throw new Error("Recipient is not allowed in staging");
  if (env.EMAIL_MODE === "cloudflare" && env.EMAIL) {
    const result = await env.EMAIL.send({
      from: env.EMAIL_FROM,
      to,
      replyTo: env.REPLY_TO,
      subject,
      text,
    });
    if (!result.messageId) throw new Error("Missing provider reference");
    return result.messageId;
  }
  if (env.EMAIL_MODE !== "resend" || !env.RESEND_API_KEY)
    throw new Error("Email provider is not configured");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
      "Idempotency-Key": key,
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [to],
      reply_to: env.REPLY_TO,
      subject,
      text,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok)
    throw new Error(`Email provider returned ${response.status}`);
  const data = (await response.json()) as { id: string };
  if (!data.id) throw new Error("Missing provider reference");
  return data.id;
}
export async function dispatch(env: Env) {
  if (env.READ_ONLY === "true") return;
  const rows = await env.DB.prepare(
    "SELECT id FROM outbox WHERE ((state IN ('pending','failed') AND available_at<=?) OR (state='processing' AND lease_until<?)) AND attempts<6 ORDER BY created_at LIMIT 20",
  )
    .bind(seconds(), seconds())
    .all<{ id: string }>();
  for (const item of rows.results) {
    const row = await env.DB.prepare(
      "UPDATE outbox SET state='processing',attempts=attempts+1,lease_until=? WHERE id=? AND ((state IN ('pending','failed') AND available_at<=?) OR (state='processing' AND lease_until<?)) RETURNING *",
    )
      .bind(seconds() + 120, item.id, seconds(), seconds())
      .first<{
        id: string;
        job_id: string;
        destination: string;
        kind: string;
        attempts: number;
      }>();
    if (!row) continue;
    if (env.EMAIL_MODE === "sink" && env.ENVIRONMENT === "local") {
      await env.DB.prepare(
        "UPDATE outbox SET state='local_sink',lease_until=NULL WHERE id=?",
      )
        .bind(row.id)
        .run();
      continue;
    }
    try {
      const reference = await env.DB.prepare(
        "SELECT reference FROM jobs WHERE id=?",
      )
        .bind(row.job_id)
        .first<{ reference: string }>();
      const staff = row.kind.startsWith("staff:");
      const providerId = await sendMail(
        env,
        row.destination,
        `${staff ? "A customer update" : "An update on your work"} · ${reference?.reference || "Digital Dropkick"}`,
        `There is an update to a Digital Dropkick service request. Sign in to see the details:\n${env.PUBLIC_ORIGIN}/${staff ? "staff/jobs" : "work"}/${row.job_id}\n\nQuestions? Reply to ${env.REPLY_TO}.`,
        row.id,
      );
      await env.DB.prepare(
        "UPDATE outbox SET state='provider_accepted',provider_id=?,lease_until=NULL WHERE id=?",
      )
        .bind(providerId, row.id)
        .run();
    } catch {
      await env.DB.prepare(
        "UPDATE outbox SET state='failed',available_at=?,lease_until=NULL WHERE id=?",
      )
        .bind(seconds() + Math.min(3600, 60 * 2 ** row.attempts), row.id)
        .run();
    }
  }
}
