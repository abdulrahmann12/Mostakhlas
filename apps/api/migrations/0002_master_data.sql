-- Same letter, different spelling: used for search and for refusing duplicate names.
CREATE FUNCTION plain_text(value text) RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT lower(regexp_replace(translate(value, 'أإآةى٠١٢٣٤٥٦٧٨٩', 'اااهي0123456789'), '[\u064B-\u0652\u0640]', '', 'g'))
$$;

CREATE TABLE clients (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        text NOT NULL CHECK (name <> ''),
  phone       text,
  notes       text,
  archived_at timestamptz,
  version     integer NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX clients_name ON clients (plain_text(name)) WHERE archived_at IS NULL;

CREATE TABLE parties (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        text NOT NULL CHECK (name <> ''),
  type        text NOT NULL CHECK (type IN ('CONTRACTOR', 'SUPPLIER', 'EMPLOYEE')),
  phone       text,
  notes       text,
  archived_at timestamptz,
  version     integer NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX parties_name ON parties (type, plain_text(name)) WHERE archived_at IS NULL;

CREATE TABLE work_items (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        text NOT NULL CHECK (name <> ''),
  name_en     text,
  parent_id   integer REFERENCES work_items CHECK (parent_id <> id),
  archived_at timestamptz,
  version     integer NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX work_items_name ON work_items (plain_text(name)) WHERE archived_at IS NULL;
CREATE INDEX work_items_parent ON work_items (parent_id);

CREATE TABLE admin_categories (LIKE work_items INCLUDING DEFAULTS INCLUDING CONSTRAINTS INCLUDING IDENTITY);
ALTER TABLE admin_categories ADD PRIMARY KEY (id), ADD FOREIGN KEY (parent_id) REFERENCES admin_categories;
CREATE UNIQUE INDEX admin_categories_name ON admin_categories (plain_text(name)) WHERE archived_at IS NULL;
CREATE INDEX admin_categories_parent ON admin_categories (parent_id);

INSERT INTO work_items (name, name_en) VALUES
  ('مباني', 'Masonry'), ('تكسير', 'Demolition'), ('محارة', 'Plastering'), ('كهرباء', 'Electrical'), ('سباكة', 'Plumbing'), ('تكييف', 'Air conditioning'), ('دهانات', 'Painting'),
  ('مازيكو', 'Tiling'), ('رخام', 'Marble'), ('ألوميتال', 'Aluminium'), ('نجارة', 'Carpentry'), ('جبس', 'Gypsum'), ('أخرى', 'Other');
INSERT INTO admin_categories (name, name_en) VALUES
  ('إيجار', 'Rent'), ('مرتبات', 'Salaries'), ('انتقالات', 'Transport'), ('بوفيه', 'Buffet'), ('نظافة', 'Cleaning'), ('صيانة', 'Maintenance'), ('كهرباء ومياه', 'Utilities'),
  ('إنترنت وتليفونات', 'Internet and phones'), ('أدوات مكتبية', 'Stationery'), ('رسوم حكومية', 'Government fees');
