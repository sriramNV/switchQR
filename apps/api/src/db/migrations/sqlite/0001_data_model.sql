CREATE TABLE accounts (
  id TEXT NOT NULL CHECK(length(id)=36 AND id GLOB '[a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9]-[a-f0-9][a-f0-9][a-f0-9][a-f0-9]-[a-f0-9][a-f0-9][a-f0-9][a-f0-9]-[a-f0-9][a-f0-9][a-f0-9][a-f0-9]-[a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9]') PRIMARY KEY,
  auth_user_id TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  display_name TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  selection_state TEXT NOT NULL DEFAULT 'none',
  selection_limit INTEGER,
  CHECK ((selection_state='none' AND selection_limit IS NULL) OR
    (selection_state IN ('pending','locked') AND selection_limit IS NOT NULL AND selection_limit>0))
) STRICT;

CREATE TABLE subscriptions (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE RESTRICT,
  provider_ref TEXT UNIQUE,
  plan TEXT NOT NULL DEFAULT 'free',
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','expired')),
  paid_through INTEGER,
  cancel_at_end INTEGER NOT NULL DEFAULT 0 CHECK(cancel_at_end IN (0,1)),
  version INTEGER NOT NULL DEFAULT 1 CHECK(version>0),
  CHECK ((plan='free' AND status='active' AND paid_through IS NULL AND NOT cancel_at_end) OR
    (plan='pro' AND paid_through IS NOT NULL AND (status='active' OR NOT cancel_at_end)))
) STRICT;

CREATE TABLE folders (
  id TEXT NOT NULL CHECK(length(id)=36 AND id GLOB '[a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9]-[a-f0-9][a-f0-9][a-f0-9][a-f0-9]-[a-f0-9][a-f0-9][a-f0-9][a-f0-9]-[a-f0-9][a-f0-9][a-f0-9][a-f0-9]-[a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9]') PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL,
  UNIQUE(owner_id,id), UNIQUE(owner_id,name_key)
) STRICT;

CREATE TABLE editable_codes (
  id TEXT NOT NULL CHECK(length(id)=36 AND id GLOB '[a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9]-[a-f0-9][a-f0-9][a-f0-9][a-f0-9]-[a-f0-9][a-f0-9][a-f0-9][a-f0-9]-[a-f0-9][a-f0-9][a-f0-9][a-f0-9]-[a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9]') PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  slug TEXT NOT NULL UNIQUE CHECK(length(slug)=32 AND slug NOT GLOB '*[^0-9a-f]*'),
  create_key TEXT NOT NULL CHECK(length(create_key)=36 AND create_key GLOB '[a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9]-[a-f0-9][a-f0-9][a-f0-9][a-f0-9]-[a-f0-9][a-f0-9][a-f0-9][a-f0-9]-[a-f0-9][a-f0-9][a-f0-9][a-f0-9]-[a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9]'),
  create_fingerprint TEXT NOT NULL CHECK(length(create_fingerprint)=64 AND create_fingerprint NOT GLOB '*[^0-9a-f]*'),
  name TEXT NOT NULL,
  content_type TEXT NOT NULL CHECK(content_type IN ('website','whatsapp','social')),
  destination TEXT NOT NULL,
  design_version INTEGER NOT NULL DEFAULT 1 CHECK(design_version>0),
  foreground TEXT NOT NULL DEFAULT '#14231F' CHECK(foreground GLOB '#[A-F0-9][A-F0-9][A-F0-9][A-F0-9][A-F0-9][A-F0-9]'),
  logo_key TEXT,
  folder_id TEXT,
  paused INTEGER NOT NULL DEFAULT 0 CHECK(paused IN (0,1)),
  restricted INTEGER NOT NULL DEFAULT 0 CHECK(restricted IN (0,1)),
  free_slot INTEGER CHECK(free_slot>0),
  version INTEGER NOT NULL DEFAULT 1 CHECK(version>0),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL CHECK(updated_at>=created_at),
  UNIQUE(owner_id,id), UNIQUE(owner_id,create_key), UNIQUE(owner_id,free_slot),
  FOREIGN KEY(owner_id,folder_id) REFERENCES folders(owner_id,id) ON DELETE RESTRICT
) STRICT;
CREATE INDEX owner_page ON editable_codes(owner_id,updated_at,id);
CREATE INDEX membership ON editable_codes(owner_id,folder_id);

CREATE TRIGGER permanent_code BEFORE DELETE ON editable_codes
BEGIN SELECT RAISE(ABORT,'Permanent code'); END;
CREATE TRIGGER permanent_identity BEFORE UPDATE OF id,owner_id,slug,create_key,create_fingerprint,created_at ON editable_codes
WHEN NEW.id<>OLD.id OR NEW.owner_id<>OLD.owner_id OR NEW.slug<>OLD.slug OR
  NEW.create_key<>OLD.create_key OR NEW.create_fingerprint<>OLD.create_fingerprint OR NEW.created_at<>OLD.created_at
BEGIN SELECT RAISE(ABORT,'Permanent identity'); END;

CREATE TABLE destination_changes (
  code_id TEXT NOT NULL,
  code_version INTEGER NOT NULL CHECK(code_version>0),
  actor_id TEXT NOT NULL,
  changed_at INTEGER NOT NULL,
  change_type TEXT NOT NULL CHECK(change_type IN ('created','destination_changed')),
  PRIMARY KEY(code_id,code_version),
  FOREIGN KEY(actor_id,code_id) REFERENCES editable_codes(owner_id,id) ON DELETE RESTRICT
) STRICT;

CREATE TABLE daily_scans (
  code_id TEXT NOT NULL REFERENCES editable_codes(id) ON DELETE RESTRICT,
  utc_day TEXT NOT NULL,
  request_count INTEGER NOT NULL CHECK(request_count>0),
  last_request_at INTEGER NOT NULL,
  PRIMARY KEY(code_id,utc_day),
  CHECK(date(last_request_at/1000.0,'unixepoch') IS utc_day)
) STRICT;

CREATE TABLE abuse_reports (
  id TEXT NOT NULL CHECK(length(id)=36 AND id GLOB '[a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9]-[a-f0-9][a-f0-9][a-f0-9][a-f0-9]-[a-f0-9][a-f0-9][a-f0-9][a-f0-9]-[a-f0-9][a-f0-9][a-f0-9][a-f0-9]-[a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9]') PRIMARY KEY,
  slug TEXT NOT NULL REFERENCES editable_codes(slug) ON DELETE RESTRICT,
  category TEXT NOT NULL CHECK(category IN ('phishing','malware','spam','other')),
  description TEXT,
  submitted_at INTEGER NOT NULL,
  review_state TEXT NOT NULL DEFAULT 'pending' CHECK(review_state IN ('pending','dismissed','upheld'))
) STRICT;
CREATE INDEX review_queue ON abuse_reports(review_state,submitted_at,id);

CREATE TABLE access_changes (
  id TEXT NOT NULL CHECK(length(id)=36 AND id GLOB '[a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9]-[a-f0-9][a-f0-9][a-f0-9][a-f0-9]-[a-f0-9][a-f0-9][a-f0-9][a-f0-9]-[a-f0-9][a-f0-9][a-f0-9][a-f0-9]-[a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9]') PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  code_id TEXT,
  occurred_at INTEGER NOT NULL,
  actor_kind TEXT NOT NULL CHECK(actor_kind IN ('owner','system','support')),
  actor_ref TEXT NOT NULL,
  action TEXT NOT NULL CHECK(action IN ('plan_changed','selection_locked','paused','resumed','restricted','released')),
  FOREIGN KEY(account_id,code_id) REFERENCES editable_codes(owner_id,id) ON DELETE RESTRICT
) STRICT;
CREATE INDEX account_activity ON access_changes(account_id,occurred_at,id);

CREATE TRIGGER destination_changes_no_update BEFORE UPDATE ON destination_changes
BEGIN SELECT RAISE(ABORT,'Append only'); END;
CREATE TRIGGER destination_changes_no_delete BEFORE DELETE ON destination_changes
BEGIN SELECT RAISE(ABORT,'Append only'); END;
CREATE TRIGGER access_changes_no_update BEFORE UPDATE ON access_changes
BEGIN SELECT RAISE(ABORT,'Append only'); END;
CREATE TRIGGER access_changes_no_delete BEFORE DELETE ON access_changes
BEGIN SELECT RAISE(ABORT,'Append only'); END;
