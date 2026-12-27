-- Reports people made. Only the definition is kept: the numbers are always read again, with the rights of whoever opens it.
CREATE TABLE reports (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id   integer NOT NULL REFERENCES users,
  name       text NOT NULL CHECK (name <> ''),
  note       text,
  definition jsonb NOT NULL,
  version    integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX reports_name ON reports (owner_id, plain_text(name));
CREATE TABLE report_shares (
  report_id integer NOT NULL REFERENCES reports ON DELETE CASCADE,
  role_id   integer NOT NULL REFERENCES roles ON DELETE CASCADE,
  PRIMARY KEY (report_id, role_id)
);
CREATE INDEX report_shares_role ON report_shares (role_id);
-- What each person opened last.
CREATE TABLE report_views (
  user_id   integer NOT NULL REFERENCES users,
  key       text NOT NULL,
  report_id integer REFERENCES reports ON DELETE CASCADE,
  at        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, key)
);
CREATE INDEX report_views_report ON report_views (report_id);

UPDATE roles SET version = version + 1, permissions = permissions || '{reports.view,reports.create}' WHERE key = 'ACCOUNTANT';
