import QRCode from "qrcode";

export const frontDeskUrl = "https://digital-dropkick.com/chat/";

export function jobLinks(origin: string, id: string) {
  const base = new URL(origin);
  if (
    base.username ||
    base.password ||
    base.pathname !== "/" ||
    base.search ||
    base.hash ||
    (base.protocol !== "https:" &&
      !(
        base.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname)
      ))
  ) {
    throw new Error(
      "The portal address is not valid. Contact the shop for your link.",
    );
  }
  if (
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)
  ) {
    throw new Error("This record needs a valid job reference before sharing.");
  }
  return {
    customer: `${base.origin}/work/${id}`,
    staff: `${base.origin}/staff/jobs/${id}`,
  };
}

export const qrOptions = {
  errorCorrectionLevel: "M" as const,
  margin: 4,
  width: 384,
  color: { dark: "#000000ff", light: "#ffffffff" },
};

export async function makeQr(url: string) {
  const [svg, png] = await Promise.all([
    QRCode.toString(url, { ...qrOptions, type: "svg" }),
    QRCode.toDataURL(url, qrOptions),
  ]);
  return { svg, png };
}

// Only these fields can enter a printed document. Never pass a JobDetail or export.
export type Ticket = {
  reference: string;
  label: string;
  createdAt: string;
  url: string | null;
  kind: "customer" | "bench";
};
const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ]!,
  );
export function ticketDocument(ticket: Ticket, png?: string) {
  const bench = ticket.kind === "bench";
  const date = new Date(ticket.createdAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "America/New_York",
  });
  const image =
    ticket.url && png && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(png)
      ? `<img src="${png}" width="384" height="384" alt="${bench ? "Staff" : "Customer"} record QR code">`
      : "";
  if (ticket.url && !image)
    throw new Error("The QR image is not ready. Please try printing again.");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escape(ticket.reference)} — ${bench ? "Bench label" : "Service ticket"}</title>
  <style>@page{size:auto;margin:14mm}*{box-sizing:border-box}body{margin:0;background:white;color:black;font:14px/1.5 Arial,sans-serif}.ticket{width:95mm;max-width:100%;padding:6mm;border:1px solid #111;break-inside:avoid}h1{font-size:26px;line-height:1.2;letter-spacing:1px;margin:5mm 0 2mm}h2{font-size:16px;margin:0}p{margin:3mm 0}img{display:block;width:38mm;height:38mm;max-width:none;margin:3mm 0}.url{font:11px/1.5 monospace;overflow-wrap:anywhere}.small{font-size:11px}.tag{font-weight:bold;letter-spacing:2px;border-bottom:2px solid black;padding-bottom:2mm}</style></head><body><article class="ticket">
  <div class="tag">${bench ? "SHOP USE · STAFF RECORD" : "DIGITAL DROPKICK"}</div>
  <p>${bench ? "Digital Dropkick / Bench label" : "Your service record"}</p>
  <h1>${escape(ticket.reference)}</h1><h2>${escape(ticket.label)}</h2>${image}
  ${ticket.url ? `<p>${bench ? "Scan to open the protected staff record. Staff sign-in required." : "Scan to follow your work. Sign in with the email you gave the shop."}</p><p class="url">${escape(ticket.url)}</p>` : "<p>Assisted contact — online tracking is not set up for this record. Call or visit the shop and quote your reference.</p>"}
  <p>portal.digital-dropkick.com<br>502-427-9894</p><p class="small">Created ${escape(date)}</p>
  <p class="small">${bench ? "Keep this label with the work. Do not hand it to the customer." : ticket.url ? "For questions, open your record and send a message." : "Keep this ticket for your next shop visit."}</p>
  <p class="small">This ticket is a reference, not proof of identity or authorization to collect equipment.</p>
  </article></body></html>`;
}
