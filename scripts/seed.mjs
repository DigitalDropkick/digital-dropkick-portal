import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
const origin = `http://127.0.0.1:${Number(process.env.PORTAL_DEV_PORT || 8787)}`;
const configuration = await fetch(`${origin}/api/config`).then((r) => r.json());
if (!configuration.local)
  throw new Error(
    "Fixture seeding only works on the local loopback development server.",
  );
const insert = spawnSync(
  process.execPath,
  [
    "node_modules/wrangler/bin/wrangler.js",
    "d1",
    "execute",
    "DB",
    "--local",
    "--command",
    "INSERT INTO staff(email,role,active) VALUES('addam@digital-dropkick.com','owner',1) ON CONFLICT(email) DO NOTHING",
  ],
  { stdio: "inherit" },
);
if (insert.status !== 0) process.exit(insert.status || 1);
let staffCsrf = "";
let customerCsrf = "";
let customerCookie = "";
async function call(path, { staff = false, body, version } = {}) {
  const method = body !== undefined ? "POST" : "GET";
  const headers = {
    Origin: origin,
    ...(staff
      ? { "X-Local-Staff": "preview" }
      : customerCookie
        ? { Cookie: customerCookie }
        : {}),
    ...(method === "POST"
      ? {
          "Content-Type": "application/json",
          "X-CSRF-Token": staff ? staffCsrf : customerCsrf,
          "Idempotency-Key": randomUUID(),
        }
      : {}),
    ...(version !== undefined ? { "If-Match": String(version) } : {}),
  };
  const response = await fetch(`${origin}/api${staff ? "/staff" : ""}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(`${path}: ${data.error}`);
  return { data, response };
}
staffCsrf = (await call("/me", { staff: true })).data.csrf;
const existing = (await call("/jobs", { staff: true })).data.jobs;
if (existing.length) {
  console.log(
    "Local records already exist. Preserving them; fixture seeding skipped.",
  );
  process.exit(0);
}
const start = (
  await call("/auth/start", { body: { email: "avery@example.test" } })
).data;
const verified = await call("/auth/verify", {
  body: { challenge: start.challenge, code: start.localCode },
});
customerCookie = verified.response.headers.get("set-cookie").split(";")[0];
customerCsrf = verified.data.csrf;
const base = {
  schemaVersion: 1,
  name: "Avery Morgan",
  phone: "",
  business: "",
  preference: "Discuss with me",
  timing: "",
  acknowledged: true,
};
const laptop = (
  await call("/intakes", {
    body: {
      ...base,
      category: "laptop",
      description:
        "My ThinkPad has been slow to start, and sometimes shows a storage error. I use it for school and work.",
      answers: {
        model: "Lenovo ThinkPad T14",
        issue: "Slow or not starting",
        started: "About a week ago",
        backup: "Please help preserve my files",
      },
    },
  })
).data.id;
async function change(id, action, body) {
  const detail = (await call(`/jobs/${id}`, { staff: true })).data;
  return (
    await call(`/jobs/${id}/${action}`, {
      staff: true,
      version: detail.job.version,
      body,
    })
  ).data;
}
await change(laptop, "status", {
  status: "checked_in",
  note: "Laptop and charger received. Initial condition documented.",
});
await change(laptop, "status", {
  status: "diagnosing",
  note: "Checking startup and storage behavior.",
});
await change(laptop, "diagnosis", {
  diagnosis:
    "Storage read errors were reproduced during testing. We recommend replacing the SSD and reinstalling the operating system. Data recovery has not been verified and is outside this estimate.",
  nextAction:
    "Your estimate is ready. Review the scope and total before we begin.",
});
await change(laptop, "messages", {
  body: "Sample internal note: confirm the preferred operating system with the customer before ordering.",
  visibility: "internal",
});
await change(laptop, "estimates", {
  scope:
    "Replace the SSD, install the agreed operating system, and test startup and storage operation.",
  exclusions:
    "Data recovery, software licences, and changes outside this scope are not included.",
  terms:
    "Illustrative terms for this local demonstration only. No real work, fees, appointment, or customer agreement is created.",
  termsVersion: "LOCAL-DEMO-1",
  items: [
    { description: "Replacement SSD", quantity: 1, unitCents: 14900 },
    { description: "Installation & testing", quantity: 1, unitCents: 4000 },
  ],
  taxCents: 0,
  discountCents: 0,
});
await call("/intakes", {
  body: {
    ...base,
    category: "website",
    description:
      "A small portfolio website for a new local studio, with a clear way for people to get in touch.",
    answers: {
      work: "New website",
      domain: "example.test",
      features: "Portfolio, contact form, and a simple editing workflow",
      content: "Some of it",
    },
  },
});
await call("/intakes", {
  staff: true,
  body: {
    email: "",
    intake: {
      ...base,
      name: "Jordan Ellis",
      category: "phone",
      description:
        "A damaged display is making the phone difficult to use. Customer prefers an in-person update.",
      answers: {
        model: "Example phone",
        issue: "Screen",
        usable: "Partly",
        backup: "Not sure",
      },
    },
  },
});
await call("/intakes", {
  staff: true,
  body: {
    email: "riley@example.test",
    intake: {
      ...base,
      name: "Riley Chen",
      business: "Example Studio",
      category: "security",
      description:
        "Wi-Fi drops at the back of the building. Review the existing network and suggest a measured next step.",
      answers: {
        kind: "Network, Wi-Fi, or firewall",
        work: "Assessment",
        environment: "Small business office",
        authority: "Owner",
      },
    },
  },
});
await call("/notifications/retry", { staff: true, body: {} });
console.log(
  "Local fictional fixtures created. Customer: avery@example.test. Use the on-screen local test inbox code to sign in.",
);
console.log(`Laptop preview: ${origin}/work/${laptop}`);
