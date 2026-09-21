PRAGMA foreign_keys = ON;
CREATE TABLE customers (id TEXT PRIMARY KEY, email TEXT UNIQUE, name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
CREATE TABLE staff (email TEXT PRIMARY KEY, role TEXT NOT NULL CHECK(role IN ('owner','technician')), active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)));
CREATE TABLE sessions (hash TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customers(id), csrf TEXT NOT NULL, expires_at INTEGER NOT NULL, challenge_id TEXT UNIQUE);
CREATE INDEX sessions_expiry ON sessions(expires_at);
CREATE TABLE challenges (id TEXT PRIMARY KEY, email TEXT NOT NULL, code_hash TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, expires_at INTEGER NOT NULL, consumed INTEGER NOT NULL DEFAULT 0);
CREATE TABLE rate_limits (id TEXT PRIMARY KEY, count INTEGER NOT NULL, expires_at INTEGER NOT NULL);
CREATE TABLE jobs (
  id TEXT PRIMARY KEY, reference TEXT NOT NULL UNIQUE, customer_id TEXT NOT NULL REFERENCES customers(id),
  category TEXT NOT NULL, family TEXT NOT NULL CHECK(family IN ('hardware','infrastructure','project','unclassified')),
  title TEXT NOT NULL, description TEXT NOT NULL, intake_json TEXT NOT NULL,
  status TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, current_estimate_id TEXT, approved_estimate_id TEXT,
  diagnosis TEXT NOT NULL DEFAULT '', next_action TEXT NOT NULL DEFAULT '', quality_json TEXT, handover TEXT NOT NULL DEFAULT '', invoice_url TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX jobs_customer ON jobs(customer_id,created_at);
CREATE INDEX jobs_status ON jobs(status,updated_at);
CREATE TABLE commands (actor TEXT NOT NULL, id TEXT NOT NULL, hash TEXT NOT NULL, job_id TEXT, expected_version INTEGER, result_json TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(actor,id));
CREATE TRIGGER command_version BEFORE INSERT ON commands WHEN NEW.job_id IS NOT NULL BEGIN
  SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM jobs WHERE id=NEW.job_id AND version=NEW.expected_version) THEN RAISE(ABORT,'stale_version') END;
END;
CREATE TABLE events (id TEXT PRIMARY KEY, job_id TEXT NOT NULL REFERENCES jobs(id), actor TEXT NOT NULL, kind TEXT NOT NULL, visibility TEXT NOT NULL CHECK(visibility IN ('public','internal')), body TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX events_job ON events(job_id,created_at);
CREATE TABLE estimates (id TEXT PRIMARY KEY, job_id TEXT NOT NULL REFERENCES jobs(id), revision INTEGER NOT NULL, payload_json TEXT NOT NULL, total_cents INTEGER NOT NULL CHECK(total_cents>=0), created_at TEXT NOT NULL, UNIQUE(job_id,revision));
CREATE TRIGGER estimate_immutable BEFORE UPDATE ON estimates BEGIN SELECT RAISE(ABORT,'immutable_estimate'); END;
CREATE TRIGGER estimate_no_delete BEFORE DELETE ON estimates BEGIN SELECT RAISE(ABORT,'immutable_estimate'); END;
CREATE TABLE decisions (estimate_id TEXT PRIMARY KEY REFERENCES estimates(id), actor TEXT NOT NULL, customer_id TEXT NOT NULL REFERENCES customers(id), decision TEXT NOT NULL CHECK(decision IN ('approved','declined')), mode TEXT NOT NULL CHECK(mode IN ('online','phone','in_person')), evidence TEXT NOT NULL, total_cents INTEGER NOT NULL, created_at TEXT NOT NULL);
CREATE TRIGGER decision_immutable BEFORE UPDATE ON decisions BEGIN SELECT RAISE(ABORT,'immutable_decision'); END;
CREATE TABLE attachments (id TEXT PRIMARY KEY, job_id TEXT NOT NULL REFERENCES jobs(id), object_key TEXT NOT NULL UNIQUE, name TEXT NOT NULL, visibility TEXT NOT NULL CHECK(visibility IN ('public','internal')), size INTEGER NOT NULL, sha256 TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX attachments_job ON attachments(job_id);
CREATE TRIGGER attachment_quota BEFORE INSERT ON attachments BEGIN SELECT CASE WHEN (SELECT count(*) FROM attachments WHERE job_id=NEW.job_id)>=8 THEN RAISE(ABORT,'attachment_quota') END; END;
CREATE TABLE outbox (id TEXT PRIMARY KEY, job_id TEXT NOT NULL REFERENCES jobs(id), destination TEXT NOT NULL, kind TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','processing','provider_accepted','failed','local_sink')), attempts INTEGER NOT NULL DEFAULT 0, available_at INTEGER NOT NULL, lease_until INTEGER, provider_id TEXT, created_at TEXT NOT NULL);
CREATE INDEX outbox_pending ON outbox(state,available_at);
