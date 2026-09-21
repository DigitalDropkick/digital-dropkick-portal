import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  CircleHelp,
  Laptop,
  Monitor,
  Smartphone,
  Tablet,
  Server,
  Globe2,
  Sparkles,
  Shield,
  LoaderCircle,
  AlertCircle,
} from "lucide-react";
import { labels, money } from "../shared/domain";
import type { CategoryCode, Estimate, Job } from "../shared/domain";
import { api, ApiError, remember } from "./api";
import type { Config, User } from "./api";
export const icons = {
  laptop: Laptop,
  desktop: Monitor,
  phone: Smartphone,
  tablet: Tablet,
  server: Server,
  website: Globe2,
  ai: Sparkles,
  security: Shield,
  other: CircleHelp,
};
export function Icon({
  code,
  size = 24,
}: {
  code: CategoryCode;
  size?: number;
}) {
  const I = icons[code];
  return <I size={size} strokeWidth={1.4} aria-hidden="true" />;
}
export function navigate(path: string) {
  history.pushState({}, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo({ top: 0, behavior: "instant" });
}
export function Link({
  to,
  children,
  className = "",
  ...props
}: {
  to: string;
  children: ReactNode;
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <a
      href={to}
      className={className}
      {...props}
      onClick={(e) => {
        if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
          e.preventDefault();
          navigate(to);
        }
      }}
    >
      {children}
    </a>
  );
}
export function Badge({ status }: { status: string }) {
  return (
    <span
      className={`badge ${status === "awaiting_approval" ? "amber" : ["collected", "complete", "ready_for_collection"].includes(status) ? "green" : ""}`}
    >
      <span />
      {labels[status] || status}
    </span>
  );
}
export function ErrorMessage({ error }: { error: unknown }) {
  return error ? (
    <div className="alert" role="alert">
      <AlertCircle size={19} />
      <span>
        {error instanceof Error ? error.message : String(error)}
        {error instanceof ApiError && error.issues?.length ? (
          <ul>
            {error.issues.map((issue, index) => (
              <li key={index}>
                {issue.field.replaceAll(".", " / ")}: {issue.message}
              </li>
            ))}
          </ul>
        ) : null}
      </span>
    </div>
  ) : null;
}
export function Loading() {
  return (
    <div className="loading" role="status">
      <LoaderCircle className="spin" /> Getting your work ready…
    </div>
  );
}
export function Empty({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-symbol">
        <Sparkles size={30} />
      </div>
      <h2>{title}</h2>
      <p>{children}</p>
    </div>
  );
}
export function Button({
  children,
  busy,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean }) {
  return (
    <button {...props} disabled={props.disabled || busy}>
      {busy ? <LoaderCircle className="spin" size={18} /> : null}
      {children}
    </button>
  );
}
export function DateText({ value }: { value: string }) {
  return (
    <time dateTime={value}>
      {new Date(value).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })}
    </time>
  );
}
export function LaptopArt() {
  return (
    <div className="device-art" aria-hidden="true">
      <div className="art-orbit" />
      <svg viewBox="0 0 680 490" fill="none">
        <defs>
          <linearGradient
            id="lid"
            x1="180"
            y1="100"
            x2="480"
            y2="350"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#68726d" />
            <stop offset=".12" stopColor="#2e3732" />
            <stop offset=".48" stopColor="#121916" />
            <stop offset="1" stopColor="#040806" />
          </linearGradient>
          <linearGradient
            id="edge"
            x1="90"
            y1="300"
            x2="580"
            y2="250"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#b8f36b" />
            <stop offset=".22" stopColor="#5c685d" />
            <stop offset=".7" stopColor="#111914" />
            <stop offset="1" stopColor="#b9c2b8" />
          </linearGradient>
          <linearGradient
            id="base"
            x1="220"
            y1="260"
            x2="450"
            y2="410"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#465048" />
            <stop offset=".3" stopColor="#151e18" />
            <stop offset="1" stopColor="#080e0a" />
          </linearGradient>
          <pattern
            id="keys"
            width="27"
            height="19"
            patternUnits="userSpaceOnUse"
            patternTransform="matrix(1 .12 -.8 .48 0 0)"
          >
            <rect
              x="1"
              y="1"
              width="24"
              height="15"
              rx="2"
              fill="#030705"
              stroke="#485549"
              strokeWidth=".6"
            />
          </pattern>
          <filter id="shadow">
            <feGaussianBlur stdDeviation="15" />
          </filter>
        </defs>
        <ellipse
          cx="351"
          cy="420"
          rx="233"
          ry="24"
          fill="#000"
          opacity=".7"
          filter="url(#shadow)"
        />
        <path
          d="M159 323L474 269 602 359 298 422 82 355Z"
          fill="url(#base)"
          stroke="#738176"
          strokeWidth="1.1"
        />
        <path
          d="M82 355L298 422 602 359 599 366 298 431 84 363Z"
          fill="url(#edge)"
        />
        <path d="M174 332L467 285 558 347 298 402 123 353Z" fill="url(#keys)" />
        <path
          d="M310 368L392 352 437 376 354 394Z"
          fill="#1c2720"
          stroke="#61715c"
          strokeWidth=".7"
        />
        <path
          d="M159 323L185 117Q186 107 197 104L500 32Q513 28 511 43L478 264Q477 270 468 272Z"
          fill="url(#lid)"
          stroke="#b9c6b9"
          strokeWidth="1.1"
        />
        <path
          d="M164 315L190 120Q191 112 201 110L499 40 467 263Z"
          stroke="#617253"
          opacity=".45"
        />
        <path d="M506 39L475 263" stroke="#b8f36b" strokeWidth="2.4" />
        <path
          d="M335 169L348 165 345 184 330 187Z"
          fill="#b8f36b"
          opacity=".7"
        />
        <path d="M159 323L470 270" stroke="#050806" strokeWidth="8" />
        <path d="M163 321L467 270" stroke="#a1ad9a" strokeWidth="1" />
        <path
          d="M173 423L345 463 562 414 401 380Z"
          fill="url(#base)"
          stroke="#67775d"
          opacity=".6"
        />
        <path
          d="M218 427L333 453M229 423L344 449M240 420L355 446M251 417L366 443"
          stroke="#040806"
          strokeWidth="2"
        />
        <path
          d="M411 317L467 304 489 318 433 331Z"
          fill="#202b22"
          stroke="#9ca68b"
        />
        <path d="M475 310L482 308 490 314 483 316Z" fill="#bbaa69" />
      </svg>
      <span className="art-note">FIX / UPGRADE / KEEP GOING</span>
    </div>
  );
}
export function Timeline({ job }: { job: Job }) {
  const stages =
    job.family === "hardware"
      ? [
          "intake_received",
          "diagnosing",
          "awaiting_approval",
          "repairing",
          "ready_for_collection",
        ]
      : job.family === "project"
        ? [
            "brief_received",
            "scoping",
            "awaiting_approval",
            "in_progress",
            "complete",
          ]
        : [
            "intake_received",
            "assessment",
            "awaiting_approval",
            "in_progress",
            "complete",
          ];
  const mapping: Record<string, string> = {
    checked_in: "intake_received",
    approved: "awaiting_approval",
    awaiting_parts: "repairing",
    quality_check: "repairing",
    collected: "ready_for_collection",
    scheduled: "in_progress",
    validation: "in_progress",
    customer_review: "in_progress",
    triage: "assessment",
  };
  const current = stages.indexOf(mapping[job.status] || job.status);
  return (
    <ol className="milestones" aria-label="Work stages">
      {stages.map((stage, index) => (
        <li
          key={stage}
          className={
            index < current ? "done" : index === current ? "current" : ""
          }
        >
          <span className="milestone-dot">
            {index < current ? <Check size={13} /> : null}
          </span>
          <span>{labels[stage]}</span>
        </li>
      ))}
    </ol>
  );
}
export function EstimateCard({
  estimate,
  current,
  onDecision,
  busy,
}: {
  estimate: Estimate;
  current: boolean;
  onDecision?: (decision: "approved" | "declined") => void;
  busy?: boolean;
}) {
  const [confirmed, setConfirmed] = useState(false);
  useEffect(() => setConfirmed(false), [estimate.id]);
  return (
    <section className="estimate-card panel">
      <div className="section-top">
        <span className="eyebrow">ESTIMATE / REVISION {estimate.revision}</span>
        {estimate.decision ? (
          <Badge status={estimate.decision} />
        ) : !current ? (
          <span className="muted">Superseded</span>
        ) : null}
      </div>
      <h2>
        Ready when
        <br />
        you are.
      </h2>
      <p className="muted">Review the complete scope before we begin.</p>
      <div className="estimate-items">
        {estimate.items.map((item, index) => (
          <div key={index}>
            <span>
              {item.description}
              {item.quantity > 1 ? <small> × {item.quantity}</small> : null}
            </span>
            <strong>{money(item.quantity * item.unitCents)}</strong>
          </div>
        ))}
        {estimate.discountCents > 0 ? (
          <div>
            <span>Discount</span>
            <strong>−{money(estimate.discountCents)}</strong>
          </div>
        ) : null}
        <div>
          <span>Tax</span>
          <strong>{money(estimate.taxCents)}</strong>
        </div>
      </div>
      <div className="estimate-total">
        <span className="eyebrow">TOTAL · USD</span>
        <strong>{money(estimate.total_cents)}</strong>
      </div>
      <div className="estimate-terms">
        <h3>What’s included</h3>
        <p>{estimate.scope}</p>
        {estimate.exclusions ? (
          <>
            <h3>Not included</h3>
            <p>{estimate.exclusions}</p>
          </>
        ) : null}
        <h3>Terms · {estimate.termsVersion}</h3>
        <p>{estimate.terms}</p>
      </div>
      {onDecision && current && !estimate.decision ? (
        <>
          <label className="check-label">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            <span>
              I have reviewed revision {estimate.revision}, its scope, terms,
              and total of {money(estimate.total_cents)}. Approval authorizes
              this work; it is not a payment.
            </span>
          </label>
          <Button
            className="button primary full"
            busy={busy}
            disabled={!confirmed}
            onClick={() => onDecision("approved")}
          >
            Approve this estimate <ArrowUpRight size={18} />
          </Button>
          <Button
            className="button quiet full"
            busy={busy}
            disabled={!confirmed}
            onClick={() => onDecision("declined")}
          >
            Decline this estimate
          </Button>
        </>
      ) : null}
    </section>
  );
}
declare global {
  interface Window {
    turnstile?: {
      render: (
        element: HTMLElement,
        options: Record<string, unknown>,
      ) => string;
      remove: (id: string) => void;
      reset: (id: string) => void;
    };
  }
}
export function SignIn({
  config,
  onSuccess,
  initialEmail = "",
}: {
  config: Config;
  onSuccess: (user: User) => void;
  initialEmail?: string;
}) {
  const [email, setEmail] = useState(initialEmail),
    [code, setCode] = useState(""),
    [challenge, setChallenge] = useState(""),
    [localCode, setLocalCode] = useState(""),
    [error, setError] = useState<unknown>(),
    [busy, setBusy] = useState(false),
    [verification, setVerification] = useState("");
  const captcha = useRef<HTMLDivElement>(null);
  const widget = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (config.local || !config.turnstileSiteKey) return;
    let disposed = false;
    const render = () => {
      if (disposed || !captcha.current || !window.turnstile) return;
      widget.current = window.turnstile.render(captcha.current, {
        sitekey: config.turnstileSiteKey,
        action: "signin",
        theme: "dark",
        callback: (value: string) => setVerification(value),
        "expired-callback": () => setVerification(""),
      });
    };
    const existing = document.querySelector("script[data-turnstile]");
    if (window.turnstile) render();
    else if (!existing) {
      const script = document.createElement("script");
      script.dataset.turnstile = "true";
      script.src =
        "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.onload = render;
      script.onerror = () =>
        setError(
          new Error(
            "Verification could not load. Check your connection and reload.",
          ),
        );
      document.head.append(script);
    } else existing.addEventListener("load", render);
    return () => {
      disposed = true;
      if (widget.current) window.turnstile?.remove(widget.current);
      existing?.removeEventListener("load", render);
    };
  }, [config]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      if (challenge) {
        await api("/auth/verify", {
          method: "POST",
          data: { challenge, code },
        });
        onSuccess(remember(await api<User>("/me")));
      } else {
        const result = await api<{ challenge: string; localCode?: string }>(
          "/auth/start",
          { method: "POST", data: { email, turnstile: verification } },
        );
        setChallenge(result.challenge);
        setLocalCode(result.localCode || "");
        setVerification("");
        if (widget.current) window.turnstile?.reset(widget.current);
      }
    } catch (e) {
      setError(e);
      if (!challenge && widget.current) {
        window.turnstile?.reset(widget.current);
        setVerification("");
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="signin panel">
      <span className="eyebrow">YOUR WORK, IN ONE PLACE</span>
      <h2>{challenge ? "Check your inbox." : "Welcome back."}</h2>
      <p className="muted">
        {challenge
          ? `Enter the eight-digit code sent to ${email}.`
          : "Sign in with your email to see your requests, estimates, and updates."}
      </p>
      <ErrorMessage error={error} />
      {challenge ? (
        <>
          <label>
            Sign-in code
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{8}"
              maxLength={8}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              required
              autoFocus
            />
          </label>
          {localCode ? (
            <p className="local-code">
              Local test inbox: <strong>{localCode}</strong>
            </p>
          ) : null}
        </>
      ) : (
        <>
          <label>
            Email address
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              maxLength={254}
            />
          </label>
          <div ref={captcha} />
        </>
      )}
      <Button
        className="button primary full"
        busy={busy}
        disabled={
          !config.signInAvailable ||
          (!config.local && !challenge && !verification)
        }
      >
        {challenge ? "Verify & continue" : "Send sign-in code"}
        <ChevronRight size={18} />
      </Button>
      {challenge ? (
        <button
          className="text-button"
          type="button"
          onClick={() => {
            setChallenge("");
            setCode("");
            setError(undefined);
          }}
        >
          Use another email or request a new code
        </button>
      ) : null}
      {!config.signInAvailable ? (
        <p>
          Online sign-in is not available yet.{" "}
          <a href={`mailto:${config.replyTo}`}>Contact the shop</a>.
        </p>
      ) : null}
      <p className="fine">
        Your sign-in code expires after 10 minutes. Never share it with anyone.
      </p>
    </form>
  );
}
