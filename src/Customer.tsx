import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  MessageSquare,
  Paperclip,
  Plus,
  RefreshCw,
  Send,
} from "lucide-react";
import { category, closed } from "../shared/domain";
import type { Job, JobDetail } from "../shared/domain";
import { api, ApiError, loadJob, loadJobs, normalizePhoto } from "./api";
import CustomerHandoff from "./CustomerHandoff";
import type { Config, User } from "./api";
import {
  Badge,
  Button,
  DateText,
  Empty,
  ErrorMessage,
  EstimateCard,
  Icon,
  LaptopArt,
  Link,
  Loading,
  SignIn,
  Timeline,
} from "./components";
export function CustomerOverview({
  config,
  user,
  onLogin,
}: {
  config: Config;
  user: User | null;
  onLogin: (user: User) => void;
}) {
  const [jobs, setJobs] = useState<Job[]>(),
    [error, setError] = useState<unknown>(),
    [historyView, setHistoryView] = useState(false),
    [offset, setOffset] = useState<number | null>(null);
  const refresh = useCallback(() => {
    if (user)
      loadJobs()
        .then((data) => {
          setJobs(data.jobs);
          setOffset(data.nextOffset);
          setError(undefined);
        })
        .catch(setError);
  }, [user]);
  useEffect(() => {
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);
  if (!user)
    return (
      <div className="signin-layout">
        <div>
          <span className="eyebrow">WELCOME TO YOUR SERVICE PORTAL</span>
          <h1>
            Your work.
            <br />
            All together.
          </h1>
          <p className="lead">
            A clear view of what’s happening,
            <br />
            and what comes next.
          </p>
          <LaptopArt />
        </div>
        <SignIn config={config} onSuccess={onLogin} />
      </div>
    );
  const active = jobs?.filter((job) => !closed.has(job.status)) || [];
  const featured =
    active.find((job) => job.status === "awaiting_approval") || active[0];
  const shown = historyView
    ? jobs?.filter((job) => closed.has(job.status))
    : active.filter((job) => job.id !== featured?.id);
  return (
    <>
      <div className="welcome-line">
        <span className="eyebrow">
          {user.name
            ? `WELCOME BACK, ${user.name.split(" ")[0].toUpperCase()}`
            : "YOUR DIGITAL DROPKICK WORKSPACE"}
        </span>
        <Link to="/start" className="text-link">
          <Plus size={16} /> Start a request
        </Link>
      </div>
      <ErrorMessage error={error} />
      {!jobs && !error ? <Loading /> : null}
      {featured && !historyView ? (
        <section className="feature panel">
          <div className="feature-top">
            <div className="feature-copy">
              <span className="eyebrow">
                {featured.family === "hardware" ? "YOUR REPAIR" : "YOUR WORK"} /{" "}
                {featured.reference}
              </span>
              <h1>
                {featured.category === "laptop" ? (
                  <>
                    Your laptop.
                    <br />
                    In good hands.
                  </>
                ) : (
                  <>
                    Your {category(featured.category)?.name.toLowerCase()}.
                    <br />A clear next step.
                  </>
                )}
              </h1>
              <Badge status={featured.status} />
              <p>{featured.next_action}</p>
              <Link to={`/work/${featured.id}`} className="button primary">
                {featured.status === "awaiting_approval"
                  ? "Review estimate"
                  : "View your work"}{" "}
                <ArrowUpRight size={20} />
              </Link>
            </div>
            {featured.category === "laptop" ? (
              <LaptopArt />
            ) : (
              <div className="category-art">
                <Icon code={featured.category} size={160} />
                <span>{category(featured.category)?.name}</span>
              </div>
            )}
          </div>
          <Timeline job={featured} />
          <div className="feature-bottom">
            <div>
              <span className="eyebrow">FROM THE BENCH</span>
              <h2>{featured.title}</h2>
              <p>{featured.diagnosis || featured.description}</p>
            </div>
            <div>
              <span className="eyebrow">LAST UPDATED</span>
              <h2>
                {featured.status === "awaiting_approval"
                  ? "Your estimate is ready."
                  : "We’re keeping you in the loop."}
              </h2>
              <DateText value={featured.updated_at} />
            </div>
          </div>
        </section>
      ) : null}
      <div className="section-heading">
        <h2>
          {historyView
            ? "Your service history"
            : featured
              ? "More of your work"
              : "Your work"}
        </h2>
        <div className="segmented">
          <button
            className={!historyView ? "selected" : ""}
            onClick={() => setHistoryView(false)}
          >
            Active
          </button>
          <button
            className={historyView ? "selected" : ""}
            onClick={() => setHistoryView(true)}
          >
            History
          </button>
        </div>
      </div>
      {shown?.length ? (
        <div className="work-list">
          {shown.map((job) => (
            <JobRow key={job.id} job={job} />
          ))}
        </div>
      ) : jobs ? (
        <Empty
          title={
            historyView
              ? "A history worth keeping."
              : featured
                ? "You’re up to date."
                : "Let’s get something moving."
          }
        >
          {historyView
            ? "Completed work will appear here, ready whenever you need it."
            : featured
              ? "Updates to your active work will appear above."
              : "Start a request for a repair, a technical problem, or your next project."}
          <br />
          <Link to="/start" className="text-link">
            Start a request <ArrowUpRight size={16} />
          </Link>
        </Empty>
      ) : null}
      {offset !== null ? (
        <button
          className="button quiet"
          onClick={() =>
            loadJobs(false, offset)
              .then((data) => {
                setJobs([...(jobs || []), ...data.jobs]);
                setOffset(data.nextOffset);
              })
              .catch(setError)
          }
        >
          Load older work
        </button>
      ) : null}
    </>
  );
}
export function JobRow({ job, staff = false }: { job: Job; staff?: boolean }) {
  return (
    <Link
      className="job-row"
      to={`${staff ? "/staff/jobs" : "/work"}/${job.id}`}
    >
      <span className="job-icon">
        <Icon code={job.category} />
      </span>
      <span className="job-row-name">
        <strong>{job.title}</strong>
        <small>
          {staff ? `${job.customer_name || "Customer"} · ` : ""}
          {job.reference}
        </small>
      </span>
      <Badge status={job.status} />
      <span className="row-date">
        <DateText value={job.updated_at} />
      </span>
      <ArrowUpRight size={19} />
    </Link>
  );
}
export function WorkDetail({
  id,
  config,
  user,
  onLogin,
  onSwitchAccount,
}: {
  id: string;
  config: Config;
  user: User | null;
  onLogin: (user: User) => void;
  onSwitchAccount: () => Promise<void>;
}) {
  const [detail, setDetail] = useState<JobDetail>(),
    [error, setError] = useState<unknown>(),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [notice, setNotice] = useState(""),
    [imageBusy, setImageBusy] = useState(false);
  const messageKey = useRef(crypto.randomUUID()),
    decisionKey = useRef(crypto.randomUUID());
  const picker = useRef<HTMLInputElement>(null);
  const refresh = useCallback(async () => {
    if (user) {
      const data = await loadJob(id);
      setDetail(data);
    }
  }, [id, user]);
  useEffect(() => {
    let active = true;
    setDetail(undefined);
    setError(undefined);
    if (user)
      loadJob(id)
        .then((value) => {
          if (active) setDetail(value);
        })
        .catch((e) => {
          if (active) setError(e);
        });
    return () => {
      active = false;
    };
  }, [id, user]);
  if (!user || (error instanceof ApiError && error.status === 401))
    return (
      <div className="signin-layout">
        <div>
          <span className="eyebrow">YOUR WORK IS PRIVATE</span>
          <h1>
            Pick up where
            <br />
            you left off.
          </h1>
          <p className="lead">Sign in with the email linked to your request.</p>
        </div>
        <SignIn
          config={config}
          onSuccess={(value) => {
            setError(undefined);
            onLogin(value);
          }}
        />
      </div>
    );
  async function decide(decision: "approved" | "declined") {
    if (!detail) return;
    const estimate = detail.estimates.find(
      (e) => e.id === detail.job.current_estimate_id,
    );
    if (!estimate) return;
    setBusy(true);
    setError(undefined);
    try {
      await api(`/jobs/${id}/decision`, {
        method: "POST",
        version: detail.job.version,
        key: decisionKey.current,
        data: {
          estimateId: estimate.id,
          decision,
          totalCents: estimate.total_cents,
          confirmed: true,
        },
      });
      decisionKey.current = crypto.randomUUID();
      setNotice(
        decision === "approved"
          ? "Your approval is recorded. The shop will confirm the next step."
          : "Your decision is recorded. The shop will be in touch.",
      );
      await refresh();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  async function send() {
    if (!detail || !message.trim()) return;
    setBusy(true);
    setError(undefined);
    try {
      await api(`/jobs/${id}/messages`, {
        method: "POST",
        version: detail.job.version,
        key: messageKey.current,
        data: { body: message, visibility: "public" },
      });
      setMessage("");
      messageKey.current = crypto.randomUUID();
      setNotice("Your message is saved to the conversation.");
      await refresh();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  async function photo(file: File) {
    if (!detail) return;
    setImageBusy(true);
    setError(undefined);
    try {
      const blob = await normalizePhoto(file);
      await api(`/jobs/${id}/attachments`, {
        method: "POST",
        version: detail.job.version,
        blob,
        fileName: file.name,
      });
      setNotice("Your photo has been added.");
      await refresh();
    } catch (e) {
      setError(e);
    } finally {
      setImageBusy(false);
      if (picker.current) picker.current.value = "";
    }
  }
  return (
    <>
      <div className="detail-toolbar">
        <Link to="/work" className="text-link">
          <ArrowLeft size={16} /> My work
        </Link>
        <button
          className="text-button"
          onClick={() =>
            refresh()
              .then(() => setError(undefined))
              .catch(setError)
          }
        >
          <RefreshCw size={15} /> Refresh
        </button>
      </div>
      <ErrorMessage error={error} />
      {error instanceof ApiError && [403, 404].includes(error.status) && (
        <section className="panel">
          <h2>This record isn’t available to this account.</h2>
          <p>
            Use the email you gave the shop, or contact the shop with your
            ticket reference.
          </p>
          <button className="button quiet" onClick={onSwitchAccount}>
            Use another email
          </button>
        </section>
      )}
      {notice ? (
        <div className="notice success" role="status">
          {notice}
        </div>
      ) : null}
      {!detail ? (
        !error ? (
          <Loading />
        ) : null
      ) : (
        <>
          <div className="page-heading">
            <div>
              <span className="eyebrow">
                {detail.job.reference} /{" "}
                {category(detail.job.category)?.name.toUpperCase()}
              </span>
              <h1>{detail.job.title}</h1>
              <p className="lead">{detail.job.next_action}</p>
            </div>
            <Badge status={detail.job.status} />
          </div>
          <Timeline job={detail.job} />
          <div className="ticket-toolbar">
            <CustomerHandoff job={detail.job} origin={config.publicOrigin} />
            <a className="text-link" href="#customer-message">
              Message the shop about this job →
            </a>
          </div>
          <div className="detail-grid">
            <div className="detail-main">
              <section className="panel prose">
                <span className="eyebrow">FROM THE BENCH</span>
                <h2>
                  {detail.job.diagnosis
                    ? "A clear picture."
                    : "Your request is with us."}
                </h2>
                <p className="prewrap">
                  {detail.job.diagnosis || detail.job.description}
                </p>
                {detail.job.handover ? (
                  <>
                    <h3>Handover notes</h3>
                    <p className="prewrap">{detail.job.handover}</p>
                  </>
                ) : null}
                {detail.job.invoice_url ? (
                  <a
                    className="button quiet"
                    href={detail.job.invoice_url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open hosted invoice <ArrowUpRight size={17} />
                  </a>
                ) : null}
              </section>
              <section className="panel">
                <div className="section-heading">
                  <h2>Your conversation</h2>
                  <MessageSquare size={20} />
                </div>
                <p className="muted small">
                  Messages are saved here. Email updates link back to this
                  record.
                </p>
                <div className="event-list">
                  {detail.events.map((event) => (
                    <article
                      className={`event ${event.kind === "message" ? "message" : ""}`}
                      key={event.id}
                    >
                      <div className="event-marker" />
                      <div>
                        <span className="eyebrow">
                          {event.actor.startsWith("staff:")
                            ? "DIGITAL DROPKICK"
                            : "YOU"}{" "}
                          · <DateText value={event.created_at} />
                        </span>
                        <p className="prewrap">{event.body}</p>
                      </div>
                    </article>
                  ))}
                </div>
                <label htmlFor="customer-message">
                  Send the shop a message
                </label>
                <textarea
                  id="customer-message"
                  value={message}
                  maxLength={6000}
                  rows={3}
                  onChange={(e) => {
                    setMessage(e.target.value);
                    messageKey.current = crypto.randomUUID();
                  }}
                  placeholder="Ask a question or share a useful detail."
                />
                <div className="message-actions">
                  <span className="fine">
                    Keep passwords and sensitive files out of messages.
                  </span>
                  <Button
                    className="button primary"
                    busy={busy}
                    disabled={!message.trim() || config.readOnly}
                    onClick={send}
                  >
                    Send message <Send size={16} />
                  </Button>
                </div>
              </section>
              <section className="panel">
                <div className="section-heading">
                  <h2>Photos & evidence</h2>
                  <Button
                    className="button quiet"
                    busy={imageBusy}
                    disabled={detail.attachments.length >= 8 || config.readOnly}
                    onClick={() => picker.current?.click()}
                  >
                    <Paperclip size={16} /> Add photo
                  </Button>
                  <input
                    ref={picker}
                    type="file"
                    className="visually-hidden"
                    accept="image/png,image/jpeg,image/webp"
                    aria-label="Choose a service photo"
                    onChange={(e) => {
                      if (e.target.files?.[0]) void photo(e.target.files[0]);
                    }}
                  />
                </div>
                {detail.attachments.length ? (
                  <div className="photo-grid">
                    {detail.attachments.map((image) => (
                      <a
                        key={image.id}
                        href={`/api/attachments/${image.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <img
                          src={`/api/attachments/${image.id}`}
                          alt={image.name}
                          loading="lazy"
                        />
                        <span>{image.name}</span>
                      </a>
                    ))}
                  </div>
                ) : (
                  <p className="muted">
                    Photos you or the shop add will appear here. Up to eight
                    images per request.
                  </p>
                )}
              </section>
            </div>
            <aside className="detail-aside">
              {detail.estimates.length ? (
                detail.estimates.map((estimate) => (
                  <EstimateCard
                    key={estimate.id}
                    estimate={estimate}
                    current={estimate.id === detail.job.current_estimate_id}
                    onDecision={config.readOnly ? undefined : decide}
                    busy={busy}
                  />
                ))
              ) : (
                <section className="panel next-step">
                  <span className="eyebrow">WHAT HAPPENS NEXT</span>
                  <h2>
                    Good work starts
                    <br />
                    with understanding.
                  </h2>
                  <p>
                    We’ll review your request and confirm the next step. If paid
                    work is needed, your scope and estimate will appear here.
                  </p>
                  <a href={`mailto:${config.replyTo}`} className="text-link">
                    Contact the shop <ArrowUpRight size={16} />
                  </a>
                </section>
              )}
              <Link
                to={`/start?category=${detail.job.category}`}
                className="button quiet full"
              >
                <Plus size={17} /> Start another request
              </Link>
            </aside>
          </div>
        </>
      )}
    </>
  );
}
