-- Projects: team, contract value, expected cost, progress, contractor contracts and statements, alerts.
-- None of this posts to the journal. A project that only has setup rows can still be deleted; one with progress or contracts is closed.
CREATE TABLE project_engineers (
  project_id integer NOT NULL REFERENCES projects ON DELETE CASCADE,
  user_id    integer NOT NULL REFERENCES users,
  PRIMARY KEY (project_id, user_id)
);
CREATE INDEX project_engineers_user ON project_engineers (user_id);

-- The contract value is the sum of these. An amendment is the difference, plus or minus.
CREATE TABLE boq_versions (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id integer NOT NULL REFERENCES projects ON DELETE CASCADE,
  kind       text NOT NULL CHECK (kind IN ('ORIGINAL', 'ADDENDUM', 'AMENDMENT')),
  date       date NOT NULL,
  amount     numeric(14,2) NOT NULL CHECK (amount > 0 OR (kind = 'AMENDMENT' AND amount < 0)),
  note       text,
  created_by integer NOT NULL REFERENCES users,
  version    integer NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX boq_versions_kind ON boq_versions (project_id) WHERE kind = 'ORIGINAL';
CREATE INDEX boq_versions_project ON boq_versions (project_id);

CREATE TABLE budget_lines (
  id           integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id   integer NOT NULL REFERENCES projects ON DELETE CASCADE,
  work_item_id integer NOT NULL REFERENCES work_items,
  materials    numeric(14,2) NOT NULL CHECK (materials >= 0),
  labour       numeric(14,2) NOT NULL CHECK (labour >= 0),
  version      integer NOT NULL DEFAULT 1,
  CHECK (materials + labour > 0)
);
CREATE UNIQUE INDEX budget_lines_work_item_id ON budget_lines (project_id, work_item_id);
-- Every change to an expected cost. No "before" means added, no "after" means removed.
CREATE TABLE budget_history (
  id               integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id       integer NOT NULL REFERENCES projects ON DELETE CASCADE,
  work_item_id     integer NOT NULL REFERENCES work_items,
  before_materials numeric(14,2), before_labour numeric(14,2),
  after_materials  numeric(14,2), after_labour  numeric(14,2),
  reason           text,
  user_id          integer NOT NULL REFERENCES users,
  at               timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX budget_history_project ON budget_history (project_id);
CREATE TRIGGER budget_history_no_rewrite BEFORE UPDATE ON budget_history FOR EACH ROW EXECUTE FUNCTION refuse_change();

CREATE TABLE progress_entries (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id integer NOT NULL REFERENCES projects,
  date       date NOT NULL CHECK (date >= '2026-01-01'),
  percent    numeric(5,2) NOT NULL CHECK (percent BETWEEN 0 AND 100),
  created_by integer NOT NULL REFERENCES users,
  version    integer NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX progress_entries_date ON progress_entries (project_id, date);

-- What a contractor agreed to do in one work item of one project. Payments are matched by these same three.
CREATE TABLE contracts (
  id           integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id   integer NOT NULL REFERENCES projects,
  party_id     integer NOT NULL REFERENCES parties,
  work_item_id integer NOT NULL REFERENCES work_items,
  version      integer NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX contracts_party_id ON contracts (project_id, party_id, work_item_id);
CREATE INDEX contracts_party ON contracts (party_id);
CREATE TABLE contract_lines (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  contract_id integer NOT NULL REFERENCES contracts ON DELETE CASCADE,
  position    integer NOT NULL,
  description text NOT NULL CHECK (description <> ''),
  unit        text,
  qty         numeric(12,3) NOT NULL CHECK (qty > 0),
  rate        numeric(14,2) NOT NULL CHECK (rate > 0)
);
CREATE INDEX contract_lines_contract ON contract_lines (contract_id);
-- A statement (مستخلص): the quantity done since the one before, and the part of the value that may be paid.
CREATE TABLE statements (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  contract_id integer NOT NULL REFERENCES contracts ON DELETE CASCADE,
  date        date NOT NULL CHECK (date >= '2026-01-01'),
  created_by  integer NOT NULL REFERENCES users,
  version     integer NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX statements_date ON statements (contract_id, date);
CREATE TABLE statement_lines (
  statement_id integer NOT NULL REFERENCES statements ON DELETE CASCADE,
  line_id      integer NOT NULL REFERENCES contract_lines ON DELETE CASCADE,
  qty          numeric(12,3) NOT NULL CHECK (qty >= 0),
  payout       numeric(5,2) NOT NULL CHECK (payout BETWEEN 0 AND 100),
  PRIMARY KEY (statement_id, line_id)
);
CREATE INDEX statement_lines_line ON statement_lines (line_id);
CREATE INDEX transactions_party ON transactions (party_id);

-- Alerts are worked out when they are read. Only the limits and what someone dismissed are kept.
CREATE TABLE alert_limits (
  id              boolean PRIMARY KEY DEFAULT true CHECK (id),
  duplicate_days  integer NOT NULL DEFAULT 3 CHECK (duplicate_days BETWEEN 0 AND 60),
  custody_days    integer NOT NULL DEFAULT 30 CHECK (custody_days BETWEEN 1 AND 365),
  budget_percent  integer NOT NULL DEFAULT 90 CHECK (budget_percent BETWEEN 1 AND 100),
  progress_gap    integer NOT NULL DEFAULT 15 CHECK (progress_gap BETWEEN 1 AND 100),
  unusual_times   integer NOT NULL DEFAULT 3 CHECK (unusual_times BETWEEN 2 AND 100),
  version         integer NOT NULL DEFAULT 1
);
INSERT INTO alert_limits DEFAULT VALUES;
CREATE TABLE alert_dismissals (
  key     text PRIMARY KEY,
  weight  float8 NOT NULL,            -- how bad it was. The alert comes back when it gets worse.
  reason  text NOT NULL CHECK (reason <> ''),
  user_id integer NOT NULL REFERENCES users,
  at      timestamptz NOT NULL DEFAULT now()
);

UPDATE roles SET version = version + 1, permissions = permissions || '{contracts.view,contracts.create,contracts.edit,contracts.delete,alerts.view,alerts.edit}' WHERE key = 'ACCOUNTANT';
UPDATE roles SET version = version + 1, permissions = permissions || '{ownProjects.view,ownProjects.create}' WHERE key = 'ENGINEER';
