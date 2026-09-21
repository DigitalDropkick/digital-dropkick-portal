import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { ArrowLeft, ArrowUpRight, Check, ChevronRight } from "lucide-react";
import {
  categories,
  category,
  familyFor,
  intakeSchema,
} from "../shared/domain";
import type {
  CategoryCode,
  Field,
  Intake as IntakeData,
} from "../shared/domain";
import { api } from "./api";
import type { Config, User } from "./api";
import {
  Button,
  ErrorMessage,
  Icon,
  Link,
  navigate,
  SignIn,
} from "./components";
export default function Intake({
  config,
  user,
  onLogin,
  staff = false,
}: {
  config: Config;
  user: User | null;
  onLogin: (user: User) => void;
  staff?: boolean;
}) {
  const hint = new URLSearchParams(location.search).get("category") || "laptop";
  const [selected, setSelected] = useState<CategoryCode>(
      category(hint)?.code || "laptop",
    ),
    [step, setStep] = useState(0),
    [drafts, setDrafts] = useState<Record<string, Record<string, string>>>({}),
    [name, setName] = useState(user?.name || ""),
    [email, setEmail] = useState(user?.email || ""),
    [phone, setPhone] = useState(""),
    [business, setBusiness] = useState(""),
    [description, setDescription] = useState(""),
    [preference, setPreference] =
      useState<IntakeData["preference"]>("Discuss with me"),
    [timing, setTiming] = useState(""),
    [acknowledged, setAcknowledged] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>();
  const requestKey = useRef(crypto.randomUUID());
  const selectedCategory = category(selected)!;
  const answers = drafts[selected] || {};
  const fields: readonly Field[] = selectedCategory.fields;
  const input = (): IntakeData => ({
    category: selected,
    schemaVersion: 1,
    name,
    phone,
    business,
    description,
    preference,
    timing,
    answers,
    acknowledged: true,
  });
  function select(code: CategoryCode) {
    setSelected(code);
    if (["website", "ai"].includes(code) && preference === "Drop-off")
      setPreference("Discuss with me");
    setError(undefined);
  }
  function next(event: FormEvent) {
    event.preventDefault();
    setError(undefined);
    if (step === 2) {
      const result = intakeSchema.safeParse(input());
      if (!result.success) {
        setError(
          new Error(result.error.issues.map((x) => x.message).join(" ")),
        );
        return;
      }
    }
    setStep(Math.min(3, step + 1));
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  async function submit() {
    setBusy(true);
    setError(undefined);
    try {
      const parsed = intakeSchema.parse(input());
      const result = await api<{ id: string }>("/intakes", {
        method: "POST",
        staff,
        key: requestKey.current,
        data: staff ? { intake: parsed, email } : parsed,
      });
      navigate(`${staff ? "/staff/jobs" : "/work"}/${result.id}`);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="intake">
      <div className="page-heading">
        <div>
          <span className="eyebrow">
            {staff ? "SHOP / WALK-IN INTAKE" : "LET’S GET YOU MOVING AGAIN"}
          </span>
          <h1>
            {step === 0
              ? "What can we help with?"
              : step === 1
                ? "Tell us a little more."
                : step === 2
                  ? "Let’s stay in touch."
                  : "A clear place to start."}
          </h1>
          <p className="lead">
            {step === 0
              ? "One place for your devices, systems, and bigger ideas."
              : step === 1
                ? "You don’t need all the answers. Start with what you know."
                : step === 2
                  ? "A request starts a conversation. We’ll confirm the next step together."
                  : "Review your request, then send it to the shop."}
          </p>
        </div>
        <span className="step-count">
          0{step + 1} <span>/ 04</span>
        </span>
      </div>
      <ol className="intake-steps" aria-label="Request progress">
        {["Service", "Details", "Contact", "Review"].map((label, index) => (
          <li
            key={label}
            className={
              index === step ? "active" : index < step ? "complete" : ""
            }
          >
            {index < step ? <Check size={14} /> : <span>{index + 1}</span>}
            {label}
          </li>
        ))}
      </ol>
      <ErrorMessage error={error} />
      {step === 0 ? (
        <>
          <div className="category-grid">
            {categories.map((item) => (
              <button
                key={item.code}
                type="button"
                aria-pressed={selected === item.code}
                className={`category-tile ${selected === item.code ? "selected" : ""}`}
                onClick={() => select(item.code)}
              >
                <Icon code={item.code} size={32} />
                <span>
                  <strong>{item.name}</strong>
                  <small>{item.caption}</small>
                </span>
                <span className="tile-select">
                  {selected === item.code ? (
                    <Check size={15} />
                  ) : (
                    <ArrowUpRight size={17} />
                  )}
                </span>
              </button>
            ))}
          </div>
          <div className="form-actions">
            <Link to={staff ? "/staff" : "/"} className="button quiet">
              <ArrowLeft size={17} /> Back
            </Link>
            <button className="button primary" onClick={() => setStep(1)}>
              Continue with {selectedCategory.name.toLowerCase()}{" "}
              <ChevronRight size={18} />
            </button>
          </div>
        </>
      ) : null}
      {step === 1 || step === 2 ? (
        <form onSubmit={next} className="intake-form">
          <div className="form-main panel">
            {step === 1 ? (
              <>
                <div className="selected-service">
                  <Icon code={selected} size={25} />
                  <strong>{selectedCategory.name}</strong>
                  <button
                    className="text-button"
                    type="button"
                    onClick={() => setStep(0)}
                  >
                    Change
                  </button>
                </div>
                <div className="fields">
                  {fields.map((field) => (
                    <label key={field.key}>
                      {field.label}
                      {field.optional ? (
                        <span className="optional">Optional</span>
                      ) : null}
                      {field.options ? (
                        <select
                          value={answers[field.key] || ""}
                          required={!field.optional}
                          onChange={(e) =>
                            setDrafts({
                              ...drafts,
                              [selected]: {
                                ...answers,
                                [field.key]: e.target.value,
                              },
                            })
                          }
                        >
                          <option value="">Choose an option</option>
                          {field.options.map((option) => (
                            <option key={option}>{option}</option>
                          ))}
                        </select>
                      ) : (
                        <input
                          value={answers[field.key] || ""}
                          required={!field.optional}
                          maxLength={1000}
                          placeholder={field.hint}
                          onChange={(e) =>
                            setDrafts({
                              ...drafts,
                              [selected]: {
                                ...answers,
                                [field.key]: e.target.value,
                              },
                            })
                          }
                        />
                      )}
                    </label>
                  ))}
                  <label className="span-two">
                    Anything else we should know?
                    <textarea
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      required
                      minLength={10}
                      maxLength={4000}
                      rows={5}
                      placeholder="What’s happening, and what would you like to be different?"
                    />
                    <span className="fine">
                      A few specific details help. Please leave out passwords,
                      unlock codes, and sensitive files.
                    </span>
                  </label>
                </div>
              </>
            ) : (
              <div className="fields">
                <label>
                  Your name
                  <input
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    minLength={2}
                    maxLength={100}
                  />
                </label>
                <label>
                  Email{" "}
                  {staff ? (
                    <span className="optional">Optional for walk-ins</span>
                  ) : null}
                  <input
                    autoComplete="email"
                    type="email"
                    value={user && !staff ? user.email : email}
                    readOnly={!!user && !staff}
                    onChange={(e) => setEmail(e.target.value)}
                    required={!staff}
                    maxLength={254}
                  />
                </label>
                <label>
                  Phone<span className="optional">Optional</span>
                  <input
                    type="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    maxLength={40}
                  />
                </label>
                <label>
                  Business<span className="optional">Optional</span>
                  <input
                    autoComplete="organization"
                    value={business}
                    onChange={(e) => setBusiness(e.target.value)}
                    maxLength={120}
                  />
                </label>
                <label>
                  Service preference
                  <select
                    value={preference}
                    onChange={(e) =>
                      setPreference(e.target.value as IntakeData["preference"])
                    }
                  >
                    {[
                      "Discuss with me",
                      ...(["website", "ai"].includes(selected)
                        ? []
                        : ["Drop-off"]),
                      "Remote",
                      "On-site",
                    ].map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Timing or practical details
                  <span className="optional">Optional</span>
                  <input
                    value={timing}
                    onChange={(e) => setTiming(e.target.value)}
                    maxLength={200}
                    placeholder="Let us know what matters"
                  />
                </label>
              </div>
            )}
            <div className="form-actions">
              <button
                type="button"
                className="button quiet"
                onClick={() => setStep(step - 1)}
              >
                <ArrowLeft size={17} /> Back
              </button>
              <Button className="button primary">
                {step === 2 ? "Review request" : "Continue"}{" "}
                <ChevronRight size={18} />
              </Button>
            </div>
          </div>
          <aside className="form-aside">
            <span className="eyebrow">A LITTLE CLARITY</span>
            <h2>
              Good information.
              <br />
              Better next steps.
            </h2>
            <p>
              We’ll review what you share, ask anything else we need, and
              confirm the scope before work begins.
            </p>
            <p>
              You can add photos to your work record after sending your request.
            </p>
            <div className="aside-rule" />
            <span className="eyebrow">NEED A PERSON?</span>
            <a href={`mailto:${config.replyTo}`}>
              {config.replyTo} <ArrowUpRight size={14} />
            </a>
          </aside>
        </form>
      ) : null}
      {step === 3 ? (
        <div className="intake-form">
          <section className="panel review">
            <div className="selected-service">
              <Icon code={selected} size={28} />
              <div>
                <span className="eyebrow">
                  {familyFor(selected, answers) === "hardware"
                    ? "YOUR REPAIR"
                    : "YOUR REQUEST"}
                </span>
                <h2>{selectedCategory.name}</h2>
              </div>
            </div>
            <dl>
              <div>
                <dt>Name</dt>
                <dd>{name}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>
                  {user && !staff
                    ? user.email
                    : email || "Assisted contact through the shop"}
                </dd>
              </div>
              {phone ? (
                <div>
                  <dt>Phone</dt>
                  <dd>{phone}</dd>
                </div>
              ) : null}
              {fields
                .filter((field) => answers[field.key])
                .map((field) => (
                  <div key={field.key}>
                    <dt>{field.label}</dt>
                    <dd>{answers[field.key]}</dd>
                  </div>
                ))}
              <div>
                <dt>Your notes</dt>
                <dd className="prewrap">{description}</dd>
              </div>
              <div>
                <dt>Service preference</dt>
                <dd>{preference}</dd>
              </div>
              {timing ? (
                <div>
                  <dt>Timing</dt>
                  <dd>{timing}</dd>
                </div>
              ) : null}
            </dl>
            <label className="check-label">
              <input
                type="checkbox"
                checked={acknowledged}
                onChange={(e) => setAcknowledged(e.target.checked)}
              />
              <span>
                {staff
                  ? "I am recording this customer’s request."
                  : "I understand this request starts a conversation."}{" "}
                Paid work, appointments, and access to devices or systems
                require a separate agreement.
              </span>
            </label>
            <div className="form-actions">
              <button className="button quiet" onClick={() => setStep(2)}>
                <ArrowLeft size={17} /> Edit details
              </button>
              <Button
                className="button primary"
                busy={busy}
                disabled={!acknowledged || (!user && !staff) || config.readOnly}
                onClick={submit}
              >
                Send request <ArrowUpRight size={18} />
              </Button>
            </div>
            <p className="fine">
              Your request is saved only after the shop’s system confirms
              receipt.
            </p>
          </section>
          {!user && !staff ? (
            <SignIn config={config} initialEmail={email} onSuccess={onLogin} />
          ) : (
            <aside className="form-aside">
              <span className="eyebrow">WHAT HAPPENS NEXT</span>
              <h2>
                You’ll have
                <br />a place to follow along.
              </h2>
              <p>
                Your request gets a reference and its own work record. Updates,
                estimates, photos, and messages stay together.
              </p>
              <p>
                We’ll confirm availability and the next step after reviewing
                your request.
              </p>
            </aside>
          )}
        </div>
      ) : null}
    </section>
  );
}
