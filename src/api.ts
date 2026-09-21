import type { Job, JobDetail } from "../shared/domain";
export type User = {
  name: string;
  email: string;
  kind: "staff" | "customer";
  csrf: string;
};
export type Config = {
  publicOrigin: string;
  local: boolean;
  replyTo: string;
  turnstileSiteKey: string | null;
  readOnly: boolean;
  signInAvailable: boolean;
};
export class ApiError extends Error {
  status: number;
  issues?: { field: string; message: string }[];
  constructor(
    message: string,
    status: number,
    issues?: { field: string; message: string }[],
  ) {
    super(message);
    this.status = status;
    this.issues = issues;
  }
}
let customerCsrf = "";
let staffCsrf = "";
let local = false;
export function configure(config: Config) {
  local = config.local;
}
export function remember(user: User) {
  if (user.kind === "staff") staffCsrf = user.csrf;
  else customerCsrf = user.csrf;
  return user;
}
export async function api<T>(
  path: string,
  options: {
    method?: string;
    data?: unknown;
    staff?: boolean;
    version?: number;
    key?: string;
    blob?: Blob;
    fileName?: string;
  } = {},
): Promise<T> {
  const prefix = options.staff ? "/api/staff" : "/api";
  const headers: Record<string, string> = {};
  if (options.staff && local) headers["X-Local-Staff"] = "preview";
  if (options.method && options.method !== "GET") {
    headers["Content-Type"] = options.blob ? "image/png" : "application/json";
    headers["X-CSRF-Token"] = options.staff ? staffCsrf : customerCsrf;
    headers["Idempotency-Key"] = options.key || crypto.randomUUID();
    if (options.version !== undefined)
      headers["If-Match"] = String(options.version);
  }
  if (options.fileName)
    headers["X-File-Name"] = options.fileName
      .replace(/[^a-zA-Z0-9 ._-]/g, "")
      .slice(0, 100);
  let response: Response;
  try {
    response = await fetch(`${prefix}${path}`, {
      method: options.method || "GET",
      credentials: "same-origin",
      headers,
      body:
        options.blob ||
        (options.data !== undefined ? JSON.stringify(options.data) : undefined),
    });
  } catch {
    throw new ApiError(
      "Connection interrupted. Your draft is still here. Please try again.",
      0,
    );
  }
  const data = await response
    .json()
    .catch(() => ({ error: "The server returned an unexpected response." }));
  if (!response.ok)
    throw new ApiError(
      data.error || "That action could not be completed.",
      response.status,
      data.issues,
    );
  return data as T;
}
export const loadJobs = (staff = false, offset = 0) =>
  api<{ jobs: Job[]; nextOffset: number | null }>(`/jobs?offset=${offset}`, {
    staff,
  });
export const loadJob = (id: string, staff = false) =>
  api<JobDetail>(`/jobs/${id}`, { staff });
export async function normalizePhoto(file: File) {
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
    file.size > 15 * 1024 * 1024
  )
    throw new Error("Choose a JPEG, PNG, or WebP photo under 15 MB.");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Image processing is unavailable.");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (value) =>
        value
          ? resolve(value)
          : reject(new Error("Could not prepare the image.")),
      "image/png",
    ),
  );
  if (blob.size > 5 * 1024 * 1024)
    throw new Error(
      "This photo is still too large. Please choose a smaller image.",
    );
  return blob;
}
