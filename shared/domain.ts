import { z } from "zod";

export type Field = {
  key: string;
  label: string;
  hint?: string;
  options?: readonly string[];
  optional?: boolean;
  multiline?: boolean;
};
export type Family = "hardware" | "infrastructure" | "project" | "unclassified";
const backup: Field = {
  key: "backup",
  label: "What about your files?",
  options: [
    "I have a current backup",
    "Please help preserve my files",
    "No important files",
    "Not sure",
  ],
};
export const categories = [
  {
    code: "laptop",
    name: "Laptop",
    caption: "Portable. Essential. Worth fixing.",
    family: "hardware",
    fields: [
      {
        key: "model",
        label: "Make & model",
        hint: "e.g. Lenovo ThinkPad T14 — or leave this blank",
        optional: true,
      },
      {
        key: "issue",
        label: "What needs attention?",
        options: [
          "Power or charging",
          "Screen or display",
          "Slow or not starting",
          "Liquid or physical damage",
          "Upgrade",
          "Something else",
        ],
      },
      { key: "started", label: "When did this start?", optional: true },
      backup,
    ],
  },
  {
    code: "desktop",
    name: "Desktop",
    caption: "Get your setup back to work.",
    family: "hardware",
    fields: [
      { key: "model", label: "Brand or custom build", optional: true },
      {
        key: "issue",
        label: "What needs attention?",
        options: [
          "Power or booting",
          "Display",
          "Performance or heat",
          "Upgrade",
          "Something else",
        ],
      },
      { key: "change", label: "Any recent changes?", optional: true },
      backup,
    ],
  },
  {
    code: "phone",
    name: "Phone",
    caption: "Your everyday connection.",
    family: "hardware",
    fields: [
      { key: "model", label: "Make & model", optional: true },
      {
        key: "issue",
        label: "What needs attention?",
        options: [
          "Screen",
          "Battery",
          "Charging",
          "Software",
          "Liquid or impact",
          "Something else",
        ],
      },
      {
        key: "usable",
        label: "Can you still use it?",
        options: ["Yes", "Partly", "No", "Not sure"],
      },
      backup,
    ],
  },
  {
    code: "tablet",
    name: "Tablet",
    caption: "Back in touch with your day.",
    family: "hardware",
    fields: [
      { key: "model", label: "Make & model", optional: true },
      {
        key: "issue",
        label: "What needs attention?",
        options: [
          "Screen or touch",
          "Charging or battery",
          "Software",
          "Something else",
        ],
      },
      {
        key: "use",
        label: "Is it essential for school or work?",
        optional: true,
      },
      backup,
    ],
  },
  {
    code: "server",
    name: "Server",
    caption: "The systems behind your business.",
    family: "infrastructure",
    fields: [
      {
        key: "kind",
        label: "What kind of server?",
        options: ["Physical", "Virtual", "Cloud", "Not sure"],
      },
      {
        key: "work",
        label: "What do you need?",
        options: [
          "Outage or degraded service",
          "Assessment or maintenance",
          "Migration or new deployment",
        ],
      },
      { key: "workload", label: "What does it run?", optional: true },
      { key: "impact", label: "Who or what is affected?", optional: true },
      backup,
    ],
  },
  {
    code: "website",
    name: "Website",
    caption: "A better place for your business.",
    family: "project",
    fields: [
      {
        key: "work",
        label: "What do you need?",
        options: [
          "New website",
          "Redesign",
          "Changes or improvements",
          "Outage or broken site",
        ],
      },
      { key: "domain", label: "Current website, if any", optional: true },
      { key: "features", label: "Must-have features", optional: true },
      {
        key: "content",
        label: "Do you have content ready?",
        options: ["Yes", "Some of it", "I need help", "Not sure"],
      },
    ],
  },
  {
    code: "ai",
    name: "AI & automation",
    caption: "Make the repetitive work disappear.",
    family: "project",
    fields: [
      { key: "task", label: "What task would you like to improve?" },
      { key: "tools", label: "Which tools do you use now?", optional: true },
      { key: "users", label: "Who will use the system?" },
      {
        key: "sensitivity",
        label: "What kind of information is involved?",
        options: [
          "Public information",
          "Internal business information",
          "Customer or sensitive information",
          "Not sure",
        ],
      },
      {
        key: "approval",
        label: "Which actions should require a person to approve?",
        optional: true,
      },
    ],
  },
  {
    code: "security",
    name: "Security & networks",
    caption: "Clarity. Confidence. Connection.",
    family: "infrastructure",
    fields: [
      {
        key: "kind",
        label: "Which area?",
        options: [
          "Network, Wi-Fi, or firewall",
          "Cameras or physical security",
          "Cybersecurity",
          "Not sure",
        ],
      },
      {
        key: "work",
        label: "What do you need?",
        options: [
          "Troubleshoot an existing system",
          "Assessment",
          "New installation or deployment",
        ],
      },
      { key: "environment", label: "Describe the environment", optional: true },
      {
        key: "authority",
        label: "Your relationship to this environment",
        options: [
          "Owner",
          "Authorized manager or representative",
          "I need to arrange authorization",
        ],
      },
    ],
  },
  {
    code: "other",
    name: "Something else",
    caption: "Start with the problem. We’ll help.",
    family: "unclassified",
    fields: [{ key: "goal", label: "What would a good outcome look like?" }],
  },
] as const;
export type CategoryCode = (typeof categories)[number]["code"];
export const category = (code: string) =>
  categories.find((c) => c.code === code);
export function familyFor(
  code: CategoryCode,
  answers: Record<string, string>,
): Family {
  if (code === "server" && answers.work === "Migration or new deployment")
    return "project";
  if (code === "website" && answers.work === "Outage or broken site")
    return "infrastructure";
  if (code === "security" && answers.work === "New installation or deployment")
    return "project";
  return category(code)!.family;
}
export const intakeSchema = z
  .object({
    category: z.enum([
      "laptop",
      "desktop",
      "phone",
      "tablet",
      "server",
      "website",
      "ai",
      "security",
      "other",
    ]),
    schemaVersion: z.literal(1),
    name: z.string().trim().min(2).max(100),
    phone: z.string().trim().max(40).default(""),
    business: z.string().trim().max(120).default(""),
    description: z.string().trim().min(10).max(4000),
    preference: z
      .enum(["Discuss with me", "Drop-off", "Remote", "On-site"])
      .default("Discuss with me"),
    timing: z.string().trim().max(200).default(""),
    answers: z.record(z.string(), z.string().trim().max(1000)),
    acknowledged: z.literal(true),
  })
  .strict()
  .superRefine((value, ctx) => {
    const fields: readonly Field[] = category(value.category)!.fields;
    for (const key of Object.keys(value.answers))
      if (!fields.some((f) => f.key === key))
        ctx.addIssue({
          code: "custom",
          path: ["answers", key],
          message: "This question does not belong to the selected service.",
        });
    for (const field of fields) {
      const answer = value.answers[field.key] || "";
      if (!field.optional && !answer)
        ctx.addIssue({
          code: "custom",
          path: ["answers", field.key],
          message: "Please answer this question.",
        });
      if (answer && field.options && !field.options.includes(answer))
        ctx.addIssue({
          code: "custom",
          path: ["answers", field.key],
          message: "Choose one of the available options.",
        });
    }
    if (
      ["website", "ai"].includes(value.category) &&
      value.preference === "Drop-off"
    )
      ctx.addIssue({
        code: "custom",
        path: ["preference"],
        message: "Choose remote, on-site, or discuss with me for this project.",
      });
  });
export type Intake = z.infer<typeof intakeSchema>;
export const labels: Record<string, string> = {
  intake_received: "Request received",
  checked_in: "Checked in",
  diagnosing: "Diagnosis",
  awaiting_approval: "Your approval",
  approved: "Approved",
  awaiting_parts: "Waiting for parts",
  repairing: "Repair in progress",
  quality_check: "Quality check",
  ready_for_collection: "Ready to collect",
  collected: "Collected",
  declined: "Declined",
  unrepairable: "Unable to repair",
  cancelled: "Cancelled",
  brief_received: "Brief received",
  scoping: "Scoping",
  scheduled: "Scheduled",
  in_progress: "In progress",
  customer_review: "Your review",
  complete: "Complete",
  triage: "Triage",
  assessment: "Assessment",
  validation: "Validation",
  on_hold: "On hold",
};
export const workflows: Record<Family, Record<string, string[]>> = {
  hardware: {
    intake_received: ["checked_in", "cancelled"],
    checked_in: ["diagnosing", "cancelled"],
    diagnosing: ["unrepairable", "cancelled"],
    awaiting_approval: ["cancelled"],
    approved: ["awaiting_parts", "repairing", "cancelled"],
    awaiting_parts: ["repairing", "cancelled"],
    repairing: ["quality_check", "awaiting_parts", "cancelled"],
    quality_check: ["repairing", "ready_for_collection"],
    ready_for_collection: ["collected"],
    declined: ["collected"],
    unrepairable: ["collected"],
    collected: [],
    cancelled: [],
  },
  project: {
    brief_received: ["scoping", "cancelled"],
    scoping: ["on_hold", "cancelled"],
    awaiting_approval: ["cancelled"],
    approved: ["scheduled", "in_progress", "cancelled"],
    scheduled: ["in_progress", "on_hold", "cancelled"],
    in_progress: ["customer_review", "on_hold", "cancelled"],
    customer_review: ["in_progress", "complete"],
    on_hold: ["scoping", "scheduled", "in_progress", "cancelled"],
    complete: [],
    declined: [],
    cancelled: [],
  },
  infrastructure: {
    intake_received: ["triage", "cancelled"],
    triage: ["assessment", "cancelled"],
    assessment: ["on_hold", "cancelled"],
    awaiting_approval: ["cancelled"],
    approved: ["scheduled", "in_progress", "cancelled"],
    scheduled: ["in_progress", "on_hold", "cancelled"],
    in_progress: ["validation", "on_hold", "cancelled"],
    validation: ["in_progress", "complete"],
    on_hold: ["assessment", "scheduled", "in_progress", "cancelled"],
    complete: [],
    declined: [],
    cancelled: [],
  },
  unclassified: { intake_received: ["cancelled"], cancelled: [] },
};
export const closed = new Set([
  "collected",
  "complete",
  "cancelled",
  "declined",
  "unrepairable",
]);
export const initialState = (family: Family) =>
  family === "project" ? "brief_received" : "intake_received";
export const estimateSchema = z
  .object({
    scope: z.string().trim().min(10).max(6000),
    exclusions: z.string().trim().max(3000).default(""),
    terms: z.string().trim().min(10).max(6000),
    termsVersion: z.string().trim().min(1).max(80),
    items: z
      .array(
        z
          .object({
            description: z.string().trim().min(1).max(200),
            quantity: z.number().int().min(1).max(100),
            unitCents: z.number().int().min(0).max(10000000),
          })
          .strict(),
      )
      .min(1)
      .max(30),
    taxCents: z.number().int().min(0).max(100000000),
    discountCents: z.number().int().min(0).max(100000000),
  })
  .strict();
export type EstimateInput = z.infer<typeof estimateSchema>;
export function totalCents(input: EstimateInput) {
  const total =
    input.items.reduce((sum, item) => sum + item.quantity * item.unitCents, 0) +
    input.taxCents -
    input.discountCents;
  if (!Number.isSafeInteger(total) || total < 0 || total > 100000000)
    throw new Error("Invalid estimate total.");
  return total;
}
export function money(cents: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}
export type Job = {
  id: string;
  reference: string;
  customer_id: string;
  category: CategoryCode;
  family: Family;
  title: string;
  description: string;
  intake_json: string;
  status: string;
  version: number;
  current_estimate_id: string | null;
  approved_estimate_id: string | null;
  diagnosis: string;
  next_action: string;
  quality_json: string | null;
  handover: string;
  invoice_url: string;
  created_at: string;
  updated_at: string;
  customer_name?: string;
  customer_email?: string | null;
  customer_phone?: string;
};
export type Event = {
  id: string;
  job_id: string;
  actor: string;
  kind: string;
  visibility: "public" | "internal";
  body: string;
  created_at: string;
};
export type Estimate = EstimateInput & {
  id: string;
  job_id: string;
  revision: number;
  total_cents: number;
  created_at: string;
  decision?: string;
  decision_mode?: string;
};
export type Attachment = {
  id: string;
  job_id: string;
  name: string;
  visibility: "public" | "internal";
  size: number;
  created_at: string;
};
export type JobDetail = {
  job: Job;
  events: Event[];
  estimates: Estimate[];
  attachments: Attachment[];
  notifications?: {
    id: string;
    state: string;
    attempts: number;
    created_at: string;
  }[];
};
