-- People, access and the activity log.
CREATE TABLE roles (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  key         text UNIQUE,                       -- set for the roles that come with the system
  name_ar     text NOT NULL CHECK (name_ar <> ''),
  name_en     text NOT NULL CHECK (name_en <> ''),
  is_admin    boolean NOT NULL DEFAULT false,    -- an admin role always has every permission
  permissions text[] NOT NULL DEFAULT '{}',
  version     integer NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX roles_name_ar ON roles (lower(name_ar));
CREATE UNIQUE INDEX roles_name_en ON roles (lower(name_en));

CREATE TABLE users (
  id                   integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name                 text NOT NULL CHECK (name <> ''),
  email                text NOT NULL CHECK (email = lower(email)),
  password_hash        text NOT NULL,
  role_id              integer NOT NULL REFERENCES roles,
  locale               text NOT NULL DEFAULT 'ar' CHECK (locale IN ('ar', 'en')),
  is_active            boolean NOT NULL DEFAULT true,
  must_change_password boolean NOT NULL DEFAULT true,
  last_login_at        timestamptz,
  version              integer NOT NULL DEFAULT 1,
  created_at           timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email ON users (email);
CREATE INDEX users_role ON users (role_id);

-- Only a hash of the session token is stored, so a copy of this table cannot be used to sign in.
CREATE TABLE sessions (
  token_hash bytea PRIMARY KEY,
  user_id    integer NOT NULL REFERENCES users ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user ON sessions (user_id);

CREATE TABLE login_failures (
  email text NOT NULL,
  ip    text NOT NULL,
  at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX login_failures_at ON login_failures (at);

CREATE TABLE audit_log (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at        timestamptz NOT NULL DEFAULT now(),
  user_id   integer REFERENCES users,
  action    text NOT NULL,
  entity    text NOT NULL,
  entity_id integer,
  label     text,
  changes   jsonb
);
CREATE INDEX audit_log_entity ON audit_log (entity, entity_id);

-- The log can be added to, never rewritten.
CREATE FUNCTION refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'This table is append only'; END $$;
CREATE TRIGGER audit_log_append_only BEFORE UPDATE OR DELETE ON audit_log FOR EACH ROW EXECUTE FUNCTION refuse_change();

INSERT INTO roles (key, name_ar, name_en, is_admin, permissions) VALUES
  ('ADMIN', 'المالك', 'Owner', true, '{}'),
  ('ACCOUNTANT', 'المحاسب', 'Accountant', false, '{audit.view,clients.view,clients.create,clients.edit,clients.delete,parties.view,parties.create,parties.edit,parties.delete,workItems.view,workItems.create,workItems.edit,workItems.delete,categories.view,categories.create,categories.edit,categories.delete}'),
  ('CUSTODY', 'صاحب عهدة', 'Custody holder', false, '{workItems.view}'),
  ('ENGINEER', 'مهندس', 'Engineer', false, '{workItems.view}');
