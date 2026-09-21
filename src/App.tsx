import { lazy, Suspense, useEffect, useState } from "react";
import {
  ArrowUpRight,
  LogOut,
  Plus,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { api, ApiError, configure, remember } from "./api";
import type { Config, User } from "./api";
import { ErrorMessage, LaptopArt, Link, Loading, navigate } from "./components";
import { CustomerOverview, WorkDetail } from "./Customer";
import Intake from "./Intake";
import FrontDeskCard from "./FrontDeskCard";
import { frontDeskUrl } from "./links";
const Staff = lazy(() => import("./Staff"));
export default function App() {
  const [path, setPath] = useState(location.pathname),
    [config, setConfig] = useState<Config>(),
    [user, setUser] = useState<User | null>(null),
    [loaded, setLoaded] = useState(false),
    [error, setError] = useState<unknown>();
  useEffect(() => {
    const changed = () => setPath(location.pathname);
    window.addEventListener("popstate", changed);
    return () => window.removeEventListener("popstate", changed);
  }, []);
  useEffect(() => {
    api<Config>("/config")
      .then((value) => {
        configure(value);
        setConfig(value);
        return api<User>("/me");
      })
      .then((value) => setUser(remember(value)))
      .catch((e) => {
        if (!(e instanceof ApiError && e.status === 401)) setError(e);
      })
      .finally(() => setLoaded(true));
  }, []);
  useEffect(() => {
    document.title = `${path.startsWith("/staff") ? "Shop workspace" : path.startsWith("/start") ? "Start a request" : path.startsWith("/work") ? "My work" : "Service portal"} · Digital Dropkick`;
    document.getElementById("main")?.focus();
  }, [path]);
  async function signOut(keepPlace = false) {
    try {
      await api("/auth/logout", { method: "POST", data: {} });
      setUser(null);
      if (!keepPlace) navigate("/");
    } catch (e) {
      setError(e);
    }
  }
  return (
    <>
      {config?.local ? (
        <div className="local-banner">
          <span>LOCAL PREVIEW</span> Fictional records · emails stay local{" "}
          <Link to={path.startsWith("/staff") ? "/work" : "/staff"}>
            {path.startsWith("/staff") ? "Customer view" : "Shop workspace"}{" "}
            <ArrowUpRight size={13} />
          </Link>
        </div>
      ) : null}
      <a href="#main" className="skip">
        Skip to content
      </a>
      <header className="header">
        <Link to="/" className="wordmark" aria-label="Digital Dropkick home">
          <img
            className="portal-logo"
            src="/images/dropkick-guy.png"
            width="52"
            height="52"
            alt=""
          />
          <span className="wordmark-text">
            DIGITAL <b>DROPKICK</b>
            <small>SERVICE PORTAL</small>
          </span>
        </Link>
        <nav aria-label="Main navigation">
          <Link to="/work" className={path.startsWith("/work") ? "active" : ""}>
            My work
          </Link>
          <Link to="/help" className={path === "/help" ? "active" : ""}>
            Help
          </Link>
          <Link to="/start" className="nav-start" aria-label="New request">
            <Plus size={16} />
            <span>New request</span>
          </Link>
        </nav>
        {user ? (
          <button
            className="avatar"
            title="Sign out"
            aria-label={`Sign out ${user.name || user.email}`}
            onClick={() => signOut()}
          >
            <LogOut size={17} />
          </button>
        ) : (
          <Link to="/work" className="avatar" aria-label="Sign in">
            <UserRound size={18} />
          </Link>
        )}
      </header>
      <main id="main" className="shell" tabIndex={-1}>
        <ErrorMessage error={error} />
        {!loaded || !config ? (
          <Loading />
        ) : config.readOnly ? (
          <div className="notice">
            The portal is temporarily read-only. You can still view your work.
            Contact <a href={`mailto:${config.replyTo}`}>{config.replyTo}</a>{" "}
            for help.
          </div>
        ) : null}
        {loaded && config ? (
          <Suspense fallback={<Loading />}>
            {path.startsWith("/staff") ? (
              <Staff path={path} config={config} />
            ) : path === "/start" ? (
              <Intake config={config} user={user} onLogin={setUser} />
            ) : path.startsWith("/work/") ? (
              <WorkDetail
                key={path.split("/")[2]}
                id={path.split("/")[2]}
                config={config}
                user={user}
                onLogin={setUser}
                onSwitchAccount={() => signOut(true)}
              />
            ) : path === "/work" ? (
              <CustomerOverview config={config} user={user} onLogin={setUser} />
            ) : path === "/help" ? (
              <section className="help-page">
                <span className="eyebrow">
                  A REAL PERSON. A CLEAR NEXT STEP.
                </span>
                <h1>We’re right here.</h1>
                <p className="lead">
                  Questions about a repair, an estimate, or where to start? Get
                  in touch.
                </p>
                <div className="help-grid">
                  <a className="panel" href={`mailto:${config.replyTo}`}>
                    <h2>
                      Email the shop <ArrowUpRight />
                    </h2>
                    <p>{config.replyTo}</p>
                  </a>
                  <a className="panel" href="tel:+15024279894">
                    <h2>
                      Give us a call <ArrowUpRight />
                    </h2>
                    <p>(502) 427-9894</p>
                  </a>
                </div>
                <div className="panel prose">
                  <h2>A few things to know.</h2>
                  <p>
                    A service request starts a conversation. It does not book an
                    appointment, authorize paid work, or grant access to a
                    device or system. You’ll review the scope, terms, and exact
                    estimate before deciding.
                  </p>
                  <p>
                    Keep passwords, unlock codes, recovery keys, payment
                    details, and sensitive files out of messages and photos.
                    We’ll arrange an appropriate exchange if one is needed.
                  </p>
                  <p>
                    Your work history is private. Signing in with the email
                    associated with your request lets you see your records. For
                    a walk-in without email, contact the shop using the
                    reference on your service summary.
                  </p>
                  <h2>Your information.</h2>
                  <p>
                    The portal stores your contact details, service request,
                    messages, photos, estimates, and decisions so the shop can
                    manage your work. Digital Dropkick staff can access these
                    records. Cloudflare provides hosting and private storage;
                    the configured email provider processes sign-in codes and
                    update notices. No advertising trackers are installed in the
                    portal.
                  </p>
                  <p>
                    Sign-in codes expire after ten minutes and sessions last up
                    to twelve hours. Request records are retained as part of the
                    service history. For a copy, correction, or deletion
                    request, contact{" "}
                    <a href={`mailto:${config.replyTo}`}>{config.replyTo}</a>.
                    The shop will explain what can be removed and any records it
                    needs to retain.
                  </p>
                  <p>
                    <a href="https://digital-dropkick.com/policies/">
                      Shop policies
                    </a>{" "}
                    ·{" "}
                    <a href="https://digital-dropkick.com/repair-intake-authorization/">
                      Repair intake information
                    </a>
                    . The terms attached to each estimate are shown before
                    approval.
                  </p>
                </div>
              </section>
            ) : path === "/" ? (
              <section className="landing">
                <div className="landing-main">
                  <div className="landing-copy">
                    <span className="eyebrow">
                      <i /> DIGITAL DROPKICK / GEORGETOWN, KY
                    </span>
                    <h1>
                      Good work.
                      <br />
                      <span>Clear next steps.</span>
                    </h1>
                    <p className="lead">
                      Your technology keeps life moving.
                      <br />
                      We’ll help you keep it that way.
                    </p>
                    <div className="actions">
                      <Link to="/start" className="button primary">
                        Start a request <ArrowUpRight size={20} />
                      </Link>
                      <Link to="/work" className="button quiet">
                        Track my work <ArrowUpRight size={18} />
                      </Link>
                    </div>
                    <p className="signature">
                      <span /> COMPUTERS. PHONES. SYSTEMS.
                      <br />
                      REAL PEOPLE. REAL REPAIRS.
                    </p>
                  </div>
                  <LaptopArt />
                </div>
                <div className="landing-bottom">
                  <div>
                    <span className="number">01</span>
                    <h3>Tell us what’s happening.</h3>
                    <p>
                      A few useful details. Questions that fit your device or
                      project.
                    </p>
                  </div>
                  <div>
                    <span className="number">02</span>
                    <h3>Know what comes next.</h3>
                    <p>
                      A clear scope and estimate. Your approval before paid work
                      begins.
                    </p>
                  </div>
                  <div>
                    <span className="number">03</span>
                    <h3>Follow the work.</h3>
                    <p>
                      Real updates, one conversation, and a history you can
                      return to.
                    </p>
                  </div>
                </div>
              </section>
            ) : (
              <section className="empty">
                <h1>That page isn’t here.</h1>
                <Link to="/work" className="button primary">
                  Go to my work
                </Link>
              </section>
            )}
          </Suspense>
        ) : null}
        {loaded && config && !path.startsWith("/staff") && <FrontDeskCard />}
      </main>
      <footer className="footer">
        <span>
          DIGITAL DROPKICK <span className="muted">/ GEORGETOWN, KENTUCKY</span>
        </span>
        <div>
          <Link to="/help">Help & privacy</Link>
          <a href={frontDeskUrl} target="_blank" rel="noopener noreferrer">
            AI Front Desk{" "}
            <span className="visually-hidden">(opens in a new tab)</span>
            <ArrowUpRight size={12} />
          </a>
          {user ? (
            <button className="text-button" onClick={() => signOut()}>
              Sign out
            </button>
          ) : null}
          <a href="https://digital-dropkick.com/">
            Main website <ArrowUpRight size={12} />
          </a>
          <Link to="/staff">
            <ShieldCheck size={13} /> Staff
          </Link>
        </div>
      </footer>
    </>
  );
}
