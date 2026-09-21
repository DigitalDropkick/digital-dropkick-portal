import { useEffect, useRef, useState } from "react";
import { Copy, Download, Mail, Printer, QrCode, Share2, X } from "lucide-react";
import { category } from "../shared/domain";
import type { Job, JobDetail } from "../shared/domain";
import { jobLinks, makeQr, ticketDocument } from "./links";
import type { Ticket } from "./links";

export default function CustomerHandoff({
  job,
  origin,
  staff = false,
  notifications = [],
}: {
  job: Job;
  origin: string;
  staff?: boolean;
  notifications?: JobDetail["notifications"];
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<"customer" | "bench">("customer");
  const [qr, setQr] = useState<{ svg: string; png: string }>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [destination, setDestination] = useState<string | null>(null);
  const hasEmail = !staff || !!job.customer_email;
  const label = `${category(job.category)?.name || "Technology"} service`;
  useEffect(() => {
    if (!open) return;
    dialog.current?.showModal();
    let active = true;
    setQr(undefined);
    setError("");
    setNotice("");
    setDestination(null);
    try {
      const links = jobLinks(origin, job.id);
      const url =
        kind === "bench" ? links.staff : hasEmail ? links.customer : null;
      setDestination(url);
      if (url)
        makeQr(url)
          .then((value) => {
            if (active) setQr(value);
          })
          .catch(() => {
            if (active)
              setError(
                "The QR could not be prepared. Close and reopen this ticket to retry, or copy the link below.",
              );
          });
    } catch (e) {
      setError((e as Error).message);
    }
    return () => {
      active = false;
    };
  }, [open, kind, job.id, origin, hasEmail]);
  function close() {
    dialog.current?.close();
    setOpen(false);
    trigger.current?.focus();
  }
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice("Copied. Ready to paste into a text or email.");
    } catch {
      setError(
        "Copy is unavailable in this browser. Select and copy the link below.",
      );
    }
  }
  function download(format: "svg" | "png") {
    if (!qr) return;
    try {
      const href =
        format === "svg"
          ? URL.createObjectURL(new Blob([qr.svg], { type: "image/svg+xml" }))
          : qr.png;
      const a = document.createElement("a");
      a.href = href;
      a.download = `${job.reference}-${kind}-qr.${format}`;
      a.click();
      if (format === "svg") setTimeout(() => URL.revokeObjectURL(href), 5000);
      setNotice("QR download requested. Check your browser’s downloads.");
    } catch {
      setError(
        "Download is unavailable. You can print the ticket or copy its link.",
      );
    }
  }
  const shareText = `Your Digital Dropkick service record: ${destination}\nSign in with the email you gave the shop to see updates, review estimates, and send a message.`;
  async function share() {
    if (!destination) return;
    if (!navigator.share) {
      await copy(shareText);
      return;
    }
    try {
      await navigator.share({
        title: "Your Digital Dropkick service record",
        text: "Sign in with the email you gave the shop.",
        url: destination,
      });
    } catch (e) {
      if ((e as Error).name !== "AbortError")
        setError("Sharing is unavailable. Copy the link or message instead.");
    }
  }
  async function print() {
    try {
      const ticket: Ticket = {
        reference: job.reference,
        label,
        createdAt: job.created_at,
        url: destination,
        kind,
      };
      const html = ticketDocument(ticket, qr?.png);
      document.querySelector("iframe[data-ticket-print]")?.remove();
      const frame = document.createElement("iframe");
      frame.dataset.ticketPrint = "true";
      frame.title = "Service ticket print document";
      frame.className = "ticket-print-frame";
      frame.onload = async () => {
        try {
          await Promise.all(
            Array.from(frame.contentDocument?.images || []).map((image) =>
              image.decode(),
            ),
          );
          const win = frame.contentWindow;
          if (!win) throw new Error();
          win.addEventListener(
            "afterprint",
            () => {
              dialog.current?.querySelector("button")?.focus();
              setTimeout(() => frame.remove(), 1000);
            },
            { once: true },
          );
          win.focus();
          win.print();
        } catch {
          frame.remove();
          setError(
            "Printing is unavailable. Download the QR or copy the link instead.",
          );
        }
      };
      frame.srcdoc = html;
      document.body.append(frame);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <>
      <button
        ref={trigger}
        className="button quiet"
        onClick={() => {
          setKind("customer");
          setOpen(true);
        }}
      >
        <QrCode size={18} />{" "}
        {staff ? "Customer handoff" : "Save / print my ticket"}
      </button>
      <dialog
        ref={dialog}
        className="handoff-dialog"
        aria-labelledby={`handoff-${job.id}`}
        onCancel={close}
        onClose={() => setOpen(false)}
      >
        {open && (
          <>
            <div className="handoff-heading">
              <div>
                <span className="eyebrow">{job.reference}</span>
                <h2 id={`handoff-${job.id}`}>
                  {staff ? "Ready to hand over." : "Your link. Keep it handy."}
                </h2>
              </div>
              <button
                className="button quiet"
                onClick={close}
                aria-label="Close ticket"
              >
                <X size={20} />
              </button>
            </div>
            {staff && (
              <div className="segmented" role="group" aria-label="Ticket type">
                <button
                  aria-pressed={kind === "customer"}
                  className={kind === "customer" ? "selected" : ""}
                  onClick={() => setKind("customer")}
                >
                  Customer ticket
                </button>
                <button
                  aria-pressed={kind === "bench"}
                  className={kind === "bench" ? "selected" : ""}
                  onClick={() => setKind("bench")}
                >
                  Shop bench label
                </button>
              </div>
            )}
            {error && (
              <p className="notice" role="alert">
                {error}
              </p>
            )}
            <div className="handoff-preview">
              <span className="ticket-brand">
                {kind === "bench"
                  ? "SHOP USE · STAFF SIGN-IN REQUIRED"
                  : "DIGITAL DROPKICK / YOUR SERVICE RECORD"}
              </span>
              <strong>{job.reference}</strong>
              <span>{label}</span>
              {destination ? (
                <>
                  {qr ? (
                    <img
                      src={qr.png}
                      width="384"
                      height="384"
                      alt={`${kind === "bench" ? "Staff" : "Customer"} record QR code`}
                    />
                  ) : (
                    <p role="status">Preparing QR…</p>
                  )}
                  <p>
                    {kind === "bench"
                      ? "Scan to open the protected staff record."
                      : "Scan to follow your work. Sign in with the email you gave the shop."}
                  </p>
                </>
              ) : !hasEmail ? (
                <p>
                  Assisted contact. Online tracking is not set up for this
                  record. Call 502-427-9894 or visit the shop with this
                  reference.
                </p>
              ) : null}
            </div>
            {destination && (
              <>
                <label htmlFor={`ticket-link-${job.id}`}>
                  {kind === "bench"
                    ? "Staff link — shop use only"
                    : "Customer link"}
                </label>
                <input
                  id={`ticket-link-${job.id}`}
                  className="ticket-link"
                  value={destination}
                  readOnly
                  onFocus={(e) => e.currentTarget.select()}
                />
              </>
            )}
            <div className="handoff-actions">
              <button
                className="button primary"
                disabled={(!!destination && !qr) || (!!error && !destination)}
                onClick={print}
              >
                <Printer size={17} />
                Print {kind === "bench" ? "bench label" : "customer ticket"}
              </button>
              {destination && (
                <>
                  <button
                    className="button quiet"
                    onClick={() => copy(destination)}
                  >
                    <Copy size={17} />
                    Copy {kind === "bench" ? "staff" : "customer"} link
                  </button>
                  <button
                    className="button quiet"
                    disabled={!qr}
                    onClick={() => download("png")}
                  >
                    <Download size={17} />
                    QR · PNG
                  </button>
                  <button
                    className="button quiet"
                    disabled={!qr}
                    onClick={() => download("svg")}
                  >
                    <Download size={17} />
                    QR · SVG
                  </button>
                </>
              )}
              {destination && kind === "customer" && (
                <>
                  <button className="button quiet" onClick={share}>
                    <Share2 size={17} />
                    Share link
                  </button>
                  <button
                    className="button quiet"
                    onClick={() => copy(shareText)}
                  >
                    <Copy size={17} />
                    Copy message
                  </button>
                  <a
                    className="button quiet"
                    href={`mailto:?subject=${encodeURIComponent("Your Digital Dropkick service record")}&body=${encodeURIComponent(shareText)}`}
                  >
                    <Mail size={17} />
                    Draft email
                  </a>
                </>
              )}
            </div>
            <p role="status" className="small">
              {notice}
            </p>
            {staff && kind === "customer" && (
              <p className="muted small">
                {hasEmail
                  ? "Confirm the customer’s email on the job before handing over this link. "
                  : "Verify contact details with the customer before arranging digital access. "}
                {notifications.length
                  ? `${notifications.filter((n) => n.state === "provider_accepted").length} notice(s) accepted by the email provider; ${notifications.filter((n) => ["pending", "processing", "failed"].includes(n.state)).length} pending or needing attention. Provider acceptance does not confirm receipt.`
                  : "No notification history for this record."}{" "}
                Copying, sharing and printing do not send automatic notices.
              </p>
            )}
            <p className="muted small">
              {kind === "bench"
                ? "Keep this label in the shop. Use the customer ticket for a customer handoff."
                : "Keep this ticket for reference. It does not authorize equipment collection."}
            </p>
          </>
        )}
      </dialog>
    </>
  );
}
