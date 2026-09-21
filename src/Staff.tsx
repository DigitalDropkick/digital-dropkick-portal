import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Download,
  LockKeyhole,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
} from "lucide-react";
import {
  categories,
  category,
  closed,
  labels,
  money,
  workflows,
} from "../shared/domain";
import type {
  Job,
  JobDetail,
  Intake as IntakeData,
  CategoryCode,
  Field,
} from "../shared/domain";
import { api, loadJob, normalizePhoto, remember } from "./api";
import type { Config, User } from "./api";
import {
  Badge,
  Button,
  DateText,
  Empty,
  ErrorMessage,
  EstimateCard,
  Icon,
  Link,
  Loading,
} from "./components";
import { JobRow } from "./Customer";
import Intake from "./Intake";
import CustomerHandoff from "./CustomerHandoff";
function cents(value: string) {
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(value))
    throw new Error(
      "Enter a dollar amount with no more than two decimal places.",
    );
  const [whole, fraction = ""] = value.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}
export default function Staff({
  path,
  config,
}: {
  path: string;
  config: Config;
}) {
  const [user, setUser] = useState<User | null>(null),
    [error, setError] = useState<unknown>();
  useEffect(() => {
    api<User>("/me", { staff: true })
      .then((value) => setUser(remember(value)))
      .catch(setError);
  }, []);
  if (error)
    return (
      <section className="empty">
        <LockKeyhole size={35} />
        <h1>Shop access.</h1>
        <ErrorMessage error={error} />
        <p>Staff accounts use the shop’s protected sign-in.</p>
        <a className="button primary" href="/staff">
          Try staff sign-in <ArrowUpRight size={17} />
        </a>
      </section>
    );
  if (!user) return <Loading />;
  if (path === "/staff/new")
    return <Intake config={config} user={null} staff onLogin={() => {}} />;
  if (path.startsWith("/staff/jobs/"))
    return (
      <StaffDetail
        key={path.split("/")[3]}
        id={path.split("/")[3]}
        config={config}
      />
    );
  return <Queue />;
}
function Queue() {
  const [jobs, setJobs] = useState<Job[]>(),
    [error, setError] = useState<unknown>(),
    [filter, setFilter] = useState("action"),
    [search, setSearch] = useState(""),
    [counts, setCounts] = useState<Record<string, number>>({}),
    [offset, setOffset] = useState<number | null>(null);
  const sequence = useRef(0);
  const page = (offset = 0) =>
    api<{ jobs: Job[]; nextOffset: number | null }>(
      `/jobs?offset=${offset}&q=${encodeURIComponent(search)}&filter=${filter}`,
      { staff: true },
    );
  const refresh = useCallback(() => {
    const current = ++sequence.current;
    return Promise.all([
      api<{ jobs: Job[]; nextOffset: number | null }>(
        `/jobs?q=${encodeURIComponent(search)}&filter=${filter}`,
        { staff: true },
      ),
      api<Record<string, number>>("/stats", { staff: true }),
    ])
      .then(([data, stats]) => {
        if (current !== sequence.current) return;
        setJobs(data.jobs);
        setOffset(data.nextOffset);
        setCounts(stats);
        setError(undefined);
      })
      .catch(setError);
  }, [search, filter]);
  useEffect(() => {
    const timer = setTimeout(refresh, 200);
    return () => {
      clearTimeout(timer);
      sequence.current++;
    };
  }, [refresh]);
  const visible = jobs;
  const tiles = [
    [
      "action",
      "Needs attention",
      jobs?.filter(
        (j) =>
          !closed.has(j.status) &&
          ![
            "awaiting_approval",
            "awaiting_parts",
            "ready_for_collection",
          ].includes(j.status),
      ).length || 0,
    ],
    [
      "awaiting_approval",
      "With the customer",
      jobs?.filter((j) => j.status === "awaiting_approval").length || 0,
    ],
    [
      "awaiting_parts",
      "Waiting on parts",
      jobs?.filter((j) => j.status === "awaiting_parts").length || 0,
    ],
    [
      "ready_for_collection",
      "Ready to collect",
      jobs?.filter((j) => j.status === "ready_for_collection").length || 0,
    ],
  ] as const;
  return (
    <section className="staff-queue">
      <div className="page-heading">
        <div>
          <span className="eyebrow">THE SHOP / WORKSPACE</span>
          <h1>Good work in motion.</h1>
          <p className="lead">
            The bench, the bigger projects, and what needs you next.
          </p>
        </div>
        <Link to="/staff/new" className="button primary">
          <Plus size={18} /> New walk-in
        </Link>
      </div>
      <ErrorMessage error={error} />
      <div className="queue-stats">
        {tiles.map(([key, label]) => (
          <button
            className={filter === key ? "selected" : ""}
            onClick={() => setFilter(key)}
            key={key}
          >
            <span className="eyebrow">{label}</span>
            <strong>{String(counts[key] || 0).padStart(2, "0")}</strong>
            <ArrowUpRight size={20} />
          </button>
        ))}
      </div>
      <div className="section-heading">
        <h2>
          {filter === "all"
            ? "All work"
            : tiles.find((t) => t[0] === filter)?.[1]}
        </h2>
        <div className="queue-controls">
          <label className="search">
            <Search size={17} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search all work"
              aria-label="Search all work"
              maxLength={100}
            />
          </label>
          <button className="button quiet" onClick={() => setFilter("all")}>
            All work
          </button>
          <button
            className="icon-button"
            aria-label="Refresh work"
            onClick={refresh}
          >
            <RefreshCw size={18} />
          </button>
        </div>
      </div>
      {!jobs ? (
        <Loading />
      ) : visible?.length ? (
        <div className="work-list">
          {visible.map((job) => (
            <JobRow key={job.id} job={job} staff />
          ))}
        </div>
      ) : (
        <Empty title="A little breathing room.">
          No work matches this view. Try another filter or create a walk-in.
        </Empty>
      )}
      {offset !== null ? (
        <button
          className="button quiet"
          onClick={() =>
            page(offset)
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
    </section>
  );
}
function Classify({
  job,
  busy,
  readOnly,
  onSave,
}: {
  job: Job;
  busy: boolean;
  readOnly: boolean;
  onSave: (intake: IntakeData, reason: string) => void;
}) {
  const [selected, setSelected] = useState<CategoryCode>(job.category),
    [answers, setAnswers] = useState<Record<string, string>>(
      JSON.parse(job.intake_json).answers || {},
    ),
    [reason, setReason] = useState("");
  const fields: readonly Field[] = category(selected)!.fields;
  return (
    <details className="classification">
      <summary>
        {job.family === "unclassified"
          ? "Choose the right service to move forward"
          : "Correct the service category"}
      </summary>
      <p className="fine">
        Available before an estimate. The original request stays in the record.
      </p>
      <label>
        Service
        <select
          value={selected}
          onChange={(e) => {
            setSelected(e.target.value as CategoryCode);
            setAnswers({});
          }}
        >
          {categories.map((item) => (
            <option key={item.code} value={item.code}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      {fields.map((field) => (
        <label key={field.key}>
          {field.label}
          {field.options ? (
            <select
              value={answers[field.key] || ""}
              onChange={(e) =>
                setAnswers({ ...answers, [field.key]: e.target.value })
              }
            >
              <option value="">Choose or confirm with the customer</option>
              {field.options.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          ) : (
            <input
              value={answers[field.key] || ""}
              maxLength={500}
              onChange={(e) =>
                setAnswers({ ...answers, [field.key]: e.target.value })
              }
            />
          )}
        </label>
      ))}
      <label>
        Why is this changing?
        <textarea
          rows={2}
          maxLength={1000}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </label>
      <Button
        busy={busy}
        className="button quiet"
        disabled={readOnly || reason.trim().length < 10}
        onClick={() => {
          const original = JSON.parse(job.intake_json);
          delete original.original;
          onSave(
            {
              ...original,
              category: selected,
              answers,
              preference:
                ["website", "ai"].includes(selected) &&
                original.preference === "Drop-off"
                  ? "Discuss with me"
                  : original.preference,
            },
            reason,
          );
        }}
      >
        Save service category
      </Button>
      <hr />
    </details>
  );
}
function StaffDetail({ id, config }: { id: string; config: Config }) {
  const [detail, setDetail] = useState<JobDetail>(),
    [error, setError] = useState<unknown>(),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [tab, setTab] = useState("update");
  const [diagnosis, setDiagnosis] = useState(""),
    [nextAction, setNextAction] = useState(""),
    [status, setStatus] = useState(""),
    [statusNote, setStatusNote] = useState(""),
    [handover, setHandover] = useState(""),
    [message, setMessage] = useState(""),
    [visibility, setVisibility] = useState<"public" | "internal">("public"),
    [invoice, setInvoice] = useState("");
  const [scope, setScope] = useState(""),
    [exclusions, setExclusions] = useState(""),
    [terms, setTerms] = useState(""),
    [termsVersion, setTermsVersion] = useState(""),
    [items, setItems] = useState([{ description: "", quantity: 1, price: "" }]),
    [tax, setTax] = useState("0"),
    [discount, setDiscount] = useState("0");
  const [offline, setOffline] = useState<"phone" | "in_person">("in_person"),
    [evidence, setEvidence] = useState(""),
    [offlineConfirm, setOfflineConfirm] = useState(false),
    [quality, setQuality] = useState<Record<string, boolean>>({}),
    [qualitySummary, setQualitySummary] = useState("");
  const photoPicker = useRef<HTMLInputElement>(null);
  const keys = useRef<Record<string, string>>({});
  const refresh = useCallback(async () => {
    const value = await loadJob(id, true);
    setDetail(value);
    return value;
  }, [id]);
  useEffect(() => {
    refresh()
      .then((value) => {
        setDiagnosis(value.job.diagnosis);
        setNextAction(value.job.next_action);
        setScope(value.job.diagnosis);
        setInvoice(value.job.invoice_url);
      })
      .catch(setError);
  }, [refresh]);
  async function save(action: string, data: unknown, success: string) {
    if (!detail) return;
    setBusy(true);
    setError(undefined);
    if (!keys.current[action]) keys.current[action] = crypto.randomUUID();
    try {
      await api(`/jobs/${id}/${action}`, {
        method: "POST",
        staff: true,
        version: detail.job.version,
        key: keys.current[action],
        data,
      });
      delete keys.current[action];
      setNotice(success);
      await refresh();
      if (action === "messages") setMessage("");
      if (action === "status") {
        setStatus("");
        setStatusNote("");
      }
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  function edited(action: string) {
    delete keys.current[action];
  }
  async function exportRecord() {
    try {
      const record = await api<JobDetail>(`/jobs/${id}/export`, {
        staff: true,
      });
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(record, null, 2)], {
          type: "application/json",
        }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = `${detail?.job.reference || "work"}-record.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setError(e);
    }
  }
  async function photo(file: File) {
    if (!detail) return;
    setBusy(true);
    setError(undefined);
    try {
      await api(`/jobs/${id}/attachments?visibility=${visibility}`, {
        method: "POST",
        staff: true,
        version: detail.job.version,
        blob: await normalizePhoto(file),
        fileName: file.name,
      });
      setNotice(
        `${visibility === "internal" ? "Internal" : "Customer-visible"} photo added.`,
      );
      await refresh();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
      if (photoPicker.current) photoPicker.current.value = "";
    }
  }
  if (!detail)
    return (
      <>
        <ErrorMessage error={error} />
        {!error ? <Loading /> : null}
      </>
    );
  const job = detail.job;
  const currentEstimate = detail.estimates.find(
    (x) => x.id === job.current_estimate_id,
  );
  const checks =
    job.family === "hardware"
      ? [
          "Reported issue checked",
          "Relevant functions tested",
          "Condition and accessories checked",
        ]
      : [
          "Agreed scope checked",
          "Function and recovery checks recorded",
          "Handover materials prepared",
        ];
  const transitions = workflows[job.family][job.status] || [];
  return (
    <>
      <div className="detail-toolbar">
        <Link to="/staff" className="text-link">
          <ArrowLeft size={16} /> Shop workspace
        </Link>
        <div className="actions">
          <CustomerHandoff
            job={job}
            origin={config.publicOrigin}
            staff
            notifications={detail.notifications}
          />
          <button className="text-button" onClick={exportRecord}>
            <Download size={15} /> Export record
          </button>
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
      </div>
      <div className="page-heading">
        <div>
          <span className="eyebrow">
            {job.reference} / {category(job.category)?.name.toUpperCase()}
          </span>
          <h1>{job.title}</h1>
          <p className="lead">
            {job.customer_name} <span className="muted">·</span>{" "}
            {job.customer_email || "Walk-in · assisted contact"}
          </p>
        </div>
        <Badge status={job.status} />
      </div>
      <ErrorMessage error={error} />
      {notice ? (
        <div className="notice success" role="status">
          {notice}
        </div>
      ) : null}
      <div className="staff-detail-grid">
        <aside className="staff-context">
          <section className="panel">
            <Icon code={job.category} size={34} />
            <h2>The brief.</h2>
            <p className="prewrap">{job.description}</p>
            <dl className="compact-dl">
              {Object.entries(JSON.parse(job.intake_json).answers || {}).map(
                ([key, value]) => (
                  <div key={key}>
                    <dt>
                      {category(job.category)?.fields.find((f) => f.key === key)
                        ?.label || key}
                    </dt>
                    <dd>{String(value)}</dd>
                  </div>
                ),
              )}
              {job.customer_phone ? (
                <div>
                  <dt>Phone</dt>
                  <dd>
                    <a href={`tel:${job.customer_phone}`}>
                      {job.customer_phone}
                    </a>
                  </dd>
                </div>
              ) : null}
              <div>
                <dt>Received</dt>
                <dd>
                  <DateText value={job.created_at} />
                </dd>
              </div>
            </dl>
          </section>
          <section className="panel">
            <span className="eyebrow">NOTIFICATION STATUS</span>
            <h3>Delivery stays visible.</h3>
            {detail.notifications?.length ? (
              <ul className="delivery-list">
                {detail.notifications.map((item) => (
                  <li key={item.id}>
                    <span>
                      {item.state === "provider_accepted"
                        ? "Accepted by email provider"
                        : item.state === "local_sink"
                          ? "Local test inbox"
                          : item.state === "failed"
                            ? "Delivery failed"
                            : item.state === "processing"
                              ? "Sending"
                              : "Pending"}
                    </span>
                    <small>
                      {item.attempts} attempt{item.attempts !== 1 ? "s" : ""}
                    </small>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted small">
                No email notifications for this record.
              </p>
            )}
            <Button
              className="button quiet full"
              busy={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await api("/notifications/retry", {
                    method: "POST",
                    staff: true,
                    data: {},
                  });
                  await refresh();
                  setNotice(
                    "Due notifications were processed. Check their status here.",
                  );
                } catch (e) {
                  setError(e);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Process due notifications
            </Button>
          </section>
        </aside>
        <div className="staff-main">
          <div className="tabs" role="group" aria-label="Work tools">
            {[
              ["update", "Work & status"],
              ["estimate", "Estimate"],
              ["quality", "Checks & handover"],
            ].map(([key, label]) => (
              <button
                aria-pressed={tab === key}
                key={key}
                onClick={() => setTab(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <section className="panel staff-editor">
            {tab === "update" ? (
              <>
                {!job.current_estimate_id && !closed.has(job.status) ? (
                  <Classify
                    job={job}
                    busy={busy}
                    readOnly={config.readOnly}
                    onSave={(intake, reason) => {
                      edited("classify");
                      void save(
                        "classify",
                        { intake, reason },
                        "Category and workflow updated; the original request is preserved.",
                      );
                    }}
                  />
                ) : null}
                <span className="eyebrow">CUSTOMER-VISIBLE UPDATE</span>
                <h2>A clear next step.</h2>
                <label>
                  Diagnosis or assessment
                  <textarea
                    rows={5}
                    value={diagnosis}
                    onChange={(e) => {
                      setDiagnosis(e.target.value);
                      edited("diagnosis");
                    }}
                    maxLength={6000}
                    placeholder="Record what you actually found. State uncertainty where it remains."
                  />
                </label>
                <label>
                  What happens next?
                  <input
                    value={nextAction}
                    onChange={(e) => {
                      setNextAction(e.target.value);
                      edited("diagnosis");
                    }}
                    maxLength={1000}
                  />
                </label>
                <Button
                  className="button primary"
                  busy={busy}
                  disabled={config.readOnly || diagnosis.trim().length < 10}
                  onClick={() =>
                    save(
                      "diagnosis",
                      { diagnosis, nextAction },
                      "Assessment published to the customer’s record.",
                    )
                  }
                >
                  Publish assessment <ArrowUpRight size={17} />
                </Button>
                <hr />
                <h3>Move the work forward.</h3>
                {transitions.length ? (
                  <>
                    <label>
                      Next stage
                      <select
                        value={status}
                        onChange={(e) => {
                          setStatus(e.target.value);
                          edited("status");
                        }}
                      >
                        <option value="">Choose the next stage</option>
                        {transitions.map((value) => (
                          <option key={value} value={value}>
                            {labels[value]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Customer-visible explanation
                      <textarea
                        rows={3}
                        value={statusNote}
                        onChange={(e) => {
                          setStatusNote(e.target.value);
                          edited("status");
                        }}
                        maxLength={2000}
                      />
                    </label>
                    {["collected", "complete"].includes(status) ? (
                      <label>
                        Handover record
                        <textarea
                          rows={3}
                          value={handover}
                          onChange={(e) => {
                            setHandover(e.target.value);
                            edited("status");
                          }}
                          placeholder="Who received the device or project, when, and any agreed follow-up."
                          maxLength={4000}
                        />
                      </label>
                    ) : null}
                    <Button
                      className="button quiet"
                      busy={busy}
                      disabled={
                        !status ||
                        statusNote.trim().length < 3 ||
                        config.readOnly
                      }
                      onClick={() =>
                        save(
                          "status",
                          {
                            status,
                            note: statusNote,
                            ...(handover ? { handover } : {}),
                          },
                          "Stage updated.",
                        )
                      }
                    >
                      Update stage <Check size={17} />
                    </Button>
                  </>
                ) : (
                  <p className="muted">
                    {job.status === "awaiting_approval"
                      ? "Waiting for the customer’s decision on the current estimate."
                      : closed.has(job.status)
                        ? "This work is closed. Its history is preserved."
                        : "Prepare the scope and estimate before work proceeds."}
                  </p>
                )}
              </>
            ) : null}
            {tab === "estimate" ? (
              <>
                <span className="eyebrow">
                  AN EXACT SCOPE. AN INTENTIONAL DECISION.
                </span>
                <h2>
                  {currentEstimate
                    ? "Prepare a new revision."
                    : "Build the estimate."}
                </h2>
                <p className="muted small">
                  A new revision replaces the pending scope and requires a new
                  approval. Tax and terms are entered explicitly.
                </p>
                <label>
                  Scope
                  <textarea
                    value={scope}
                    onChange={(e) => {
                      setScope(e.target.value);
                      edited("estimates");
                    }}
                    rows={4}
                    maxLength={6000}
                  />
                </label>
                <label>
                  Exclusions or assumptions
                  <textarea
                    value={exclusions}
                    onChange={(e) => {
                      setExclusions(e.target.value);
                      edited("estimates");
                    }}
                    rows={2}
                    maxLength={3000}
                  />
                </label>
                <div className="line-items">
                  {items.map((item, index) => (
                    <div className="line-item" key={index}>
                      <label>
                        Description
                        <input
                          value={item.description}
                          onChange={(e) => {
                            setItems(
                              items.map((x, i) =>
                                i === index
                                  ? { ...x, description: e.target.value }
                                  : x,
                              ),
                            );
                            edited("estimates");
                          }}
                          maxLength={200}
                        />
                      </label>
                      <label>
                        Qty
                        <input
                          type="number"
                          min="1"
                          max="100"
                          value={item.quantity}
                          onChange={(e) => {
                            setItems(
                              items.map((x, i) =>
                                i === index
                                  ? { ...x, quantity: Number(e.target.value) }
                                  : x,
                              ),
                            );
                            edited("estimates");
                          }}
                        />
                      </label>
                      <label>
                        Unit $
                        <input
                          inputMode="decimal"
                          value={item.price}
                          onChange={(e) => {
                            setItems(
                              items.map((x, i) =>
                                i === index
                                  ? { ...x, price: e.target.value }
                                  : x,
                              ),
                            );
                            edited("estimates");
                          }}
                          placeholder="0.00"
                        />
                      </label>
                      <button
                        className="icon-button"
                        aria-label={`Remove item ${index + 1}`}
                        disabled={items.length === 1}
                        onClick={() => {
                          setItems(items.filter((_, i) => i !== index));
                          edited("estimates");
                        }}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  className="text-button"
                  disabled={items.length >= 30}
                  onClick={() => {
                    setItems([
                      ...items,
                      { description: "", quantity: 1, price: "" },
                    ]);
                    edited("estimates");
                  }}
                >
                  <Plus size={16} /> Add line item
                </button>
                <div className="fields">
                  <label>
                    Tax $
                    <input
                      inputMode="decimal"
                      value={tax}
                      onChange={(e) => {
                        setTax(e.target.value);
                        edited("estimates");
                      }}
                    />
                  </label>
                  <label>
                    Discount $
                    <input
                      inputMode="decimal"
                      value={discount}
                      onChange={(e) => {
                        setDiscount(e.target.value);
                        edited("estimates");
                      }}
                    />
                  </label>
                </div>
                <label>
                  Terms version
                  <input
                    value={termsVersion}
                    onChange={(e) => {
                      setTermsVersion(e.target.value);
                      edited("estimates");
                    }}
                    placeholder="Your approved terms reference"
                    maxLength={80}
                  />
                </label>
                <label>
                  Terms shown with this revision
                  <textarea
                    rows={5}
                    value={terms}
                    onChange={(e) => {
                      setTerms(e.target.value);
                      edited("estimates");
                    }}
                    placeholder="Use the shop’s approved terms for this scope. No fees or policies are supplied automatically."
                    maxLength={6000}
                  />
                </label>
                <Button
                  className="button primary"
                  busy={busy}
                  disabled={config.readOnly || closed.has(job.status)}
                  onClick={() => {
                    try {
                      void save(
                        "estimates",
                        {
                          scope,
                          exclusions,
                          terms,
                          termsVersion,
                          items: items.map((x) => ({
                            description: x.description,
                            quantity: x.quantity,
                            unitCents: cents(x.price),
                          })),
                          taxCents: cents(tax),
                          discountCents: cents(discount),
                        },
                        "The new revision is published and awaiting approval.",
                      );
                    } catch (e) {
                      setError(e);
                    }
                  }}
                >
                  Publish exact revision <ArrowUpRight size={18} />
                </Button>
                {currentEstimate && !currentEstimate.decision ? (
                  <div className="offline-decision">
                    <hr />
                    <span className="eyebrow">ASSISTED / OFFLINE CUSTOMER</span>
                    <h3>Record their decision.</h3>
                    <p className="small muted">
                      Revision {currentEstimate.revision} ·{" "}
                      {money(currentEstimate.total_cents)}. This records you as
                      the staff actor, with the customer’s agreement documented
                      below.
                    </p>
                    <label>
                      Conversation method
                      <select
                        value={offline}
                        onChange={(e) => {
                          setOffline(e.target.value as typeof offline);
                          edited("decision");
                        }}
                      >
                        <option value="in_person">In person</option>
                        <option value="phone">Phone</option>
                      </select>
                    </label>
                    <label>
                      Who, when, and what was agreed
                      <textarea
                        rows={3}
                        value={evidence}
                        onChange={(e) => {
                          setEvidence(e.target.value);
                          edited("decision");
                        }}
                        maxLength={1500}
                      />
                    </label>
                    <label className="check-label">
                      <input
                        type="checkbox"
                        checked={offlineConfirm}
                        onChange={(e) => setOfflineConfirm(e.target.checked)}
                      />
                      <span>
                        I reviewed this exact revision, scope, terms, and total
                        with the customer.
                      </span>
                    </label>
                    <div className="actions">
                      {(["approved", "declined"] as const).map((decision) => (
                        <Button
                          key={decision}
                          className={`button ${decision === "approved" ? "primary" : "quiet"}`}
                          busy={busy}
                          disabled={
                            !offlineConfirm ||
                            evidence.trim().length < 10 ||
                            config.readOnly
                          }
                          onClick={() =>
                            save(
                              "decision",
                              {
                                estimateId: currentEstimate.id,
                                decision,
                                totalCents: currentEstimate.total_cents,
                                confirmed: true,
                                mode: offline,
                                evidence,
                              },
                              `Offline ${decision === "approved" ? "approval" : "decline"} recorded with your staff identity.`,
                            )
                          }
                        >
                          Record{" "}
                          {decision === "approved" ? "approval" : "decline"}
                        </Button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </>
            ) : null}
            {tab === "quality" ? (
              <>
                <span className="eyebrow">PROOF BEFORE PROGRESS</span>
                <h2>Finish with confidence.</h2>
                <p className="muted">
                  Record checks performed against the agreed scope. The work
                  must be at its testing or customer-review stage.
                </p>
                {checks.map((label) => (
                  <label key={label} className="check-label quality-check">
                    <input
                      type="checkbox"
                      checked={quality[label] || false}
                      onChange={(e) => {
                        setQuality({ ...quality, [label]: e.target.checked });
                        edited("quality");
                      }}
                    />
                    <span>{label}</span>
                  </label>
                ))}
                <label>
                  What was tested, and what were the results?
                  <textarea
                    rows={5}
                    value={qualitySummary}
                    onChange={(e) => {
                      setQualitySummary(e.target.value);
                      edited("quality");
                    }}
                    maxLength={2000}
                  />
                </label>
                <Button
                  className="button primary"
                  busy={busy}
                  disabled={
                    !checks.every((label) => quality[label]) ||
                    qualitySummary.trim().length < 10 ||
                    config.readOnly
                  }
                  onClick={() =>
                    save(
                      "quality",
                      {
                        checks: checks.map((label) => ({
                          label,
                          result: "pass",
                          note: "",
                        })),
                        summary: qualitySummary,
                      },
                      "Quality checks recorded. The completion stage is now available.",
                    )
                  }
                >
                  Record checks <Check size={18} />
                </Button>
                <hr />
                <label>
                  Hosted invoice or payment link
                  <input
                    type="url"
                    value={invoice}
                    onChange={(e) => {
                      setInvoice(e.target.value);
                      edited("invoice");
                    }}
                    placeholder="https://square.link/…"
                    maxLength={1500}
                  />
                </label>
                <p className="fine">
                  Square, Stripe, or PayPal hosted pages. The portal does not
                  collect card details or mark a link as paid.
                </p>
                <Button
                  className="button quiet"
                  busy={busy}
                  disabled={!invoice || config.readOnly}
                  onClick={() =>
                    save(
                      "invoice",
                      { url: invoice },
                      "Hosted invoice link added.",
                    )
                  }
                >
                  Save invoice link <ArrowUpRight size={17} />
                </Button>
              </>
            ) : null}
          </section>
          {currentEstimate ? (
            <EstimateCard estimate={currentEstimate} current />
          ) : null}
          <section className="panel">
            <div className="section-heading">
              <h2>Photos & evidence</h2>
              <Button
                className="button quiet"
                busy={busy}
                disabled={config.readOnly || detail.attachments.length >= 8}
                onClick={() => photoPicker.current?.click()}
              >
                <Plus size={16} />{" "}
                {visibility === "internal"
                  ? "Internal photo"
                  : "Customer photo"}
              </Button>
              <input
                className="visually-hidden"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                ref={photoPicker}
                aria-label="Choose a service photo"
                onChange={(e) => {
                  if (e.target.files?.[0]) void photo(e.target.files[0]);
                }}
              />
            </div>
            <div className="photo-grid">
              {detail.attachments.map((image) => (
                <PrivatePhoto
                  key={image.id}
                  id={image.id}
                  name={image.name}
                  internal={image.visibility === "internal"}
                  config={config}
                />
              ))}
            </div>
            <p className="fine">
              Photo visibility follows the message visibility selected on the
              right.
            </p>
          </section>
        </div>
        <aside className="staff-history panel">
          <div className="section-heading">
            <h2>Work history</h2>
            <span className="eyebrow">LIVE RECORD</span>
          </div>
          <div className="event-list">
            {detail.events.map((event) => (
              <article
                className={`event ${event.visibility === "internal" ? "internal" : ""}`}
                key={event.id}
              >
                <div className="event-marker" />
                <div>
                  <span className="eyebrow">
                    {event.visibility === "internal"
                      ? "INTERNAL NOTE"
                      : event.kind.replaceAll("_", " ")}{" "}
                    · <DateText value={event.created_at} />
                  </span>
                  <p className="prewrap">{event.body}</p>
                </div>
              </article>
            ))}
          </div>
          <div
            className={`composer ${visibility === "internal" ? "internal" : ""}`}
          >
            <div className="segmented">
              <button
                className={visibility === "public" ? "selected" : ""}
                onClick={() => {
                  setVisibility("public");
                  edited("messages");
                }}
              >
                Customer message
              </button>
              <button
                className={visibility === "internal" ? "selected" : ""}
                onClick={() => {
                  setVisibility("internal");
                  edited("messages");
                }}
              >
                <LockKeyhole size={13} /> Internal note
              </button>
            </div>
            <label htmlFor="staff-note">
              {visibility === "internal"
                ? "Visible only to staff"
                : "Visible to the customer"}
            </label>
            <textarea
              id="staff-note"
              rows={4}
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                edited("messages");
              }}
              maxLength={6000}
            />
            <Button
              className={`button ${visibility === "internal" ? "quiet" : "primary"} full`}
              busy={busy}
              disabled={!message.trim() || config.readOnly}
              onClick={() =>
                save(
                  "messages",
                  { body: message, visibility },
                  visibility === "internal"
                    ? "Internal note saved."
                    : "Customer message saved.",
                )
              }
            >
              <Send size={16} />
              {visibility === "internal"
                ? "Save internal note"
                : "Publish message"}
            </Button>
          </div>
        </aside>
      </div>
    </>
  );
}
function PrivatePhoto({
  id,
  name,
  internal,
  config,
}: {
  id: string;
  name: string;
  internal: boolean;
  config: Config;
}) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let alive = true;
    let objectUrl = "";
    fetch(`/api/staff/attachments/${id}`, {
      headers: config.local ? { "X-Local-Staff": "preview" } : {},
    })
      .then((r) => {
        if (!r.ok) throw new Error();
        return r.blob();
      })
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob);
        if (alive) setUrl(objectUrl);
        else URL.revokeObjectURL(objectUrl);
      })
      .catch(() => {});
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id, config.local]);
  return (
    <a href={url || undefined} target="_blank" rel="noopener noreferrer">
      {url ? (
        <img src={url} alt={name} loading="lazy" />
      ) : (
        <span>Image unavailable</span>
      )}
      <span>
        {internal ? "Internal · " : ""}
        {name}
      </span>
    </a>
  );
}
