-- Chart of accounts. Bank, cash, each custody and each expense category has its own account.
CREATE TABLE accounts (
  id        integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code      text NOT NULL UNIQUE,
  name      text NOT NULL,
  name_en   text,
  type      text NOT NULL CHECK (type IN ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE')),
  parent_id integer REFERENCES accounts
);
INSERT INTO accounts (code, name, name_en, type) VALUES
  ('1120', 'العهد الفرعية', 'Custody', 'ASSET'), ('1200', 'حسابات العملاء', 'Client accounts', 'ASSET'), ('1500', 'الأصول الثابتة', 'Fixed assets', 'ASSET'),
  ('2100', 'الموردون', 'Suppliers', 'LIABILITY'), ('2200', 'ضريبة القيمة المضافة', 'VAT payable', 'LIABILITY'),
  ('3100', 'رأس المال والأرباح المرحّلة', 'Capital and retained earnings', 'EQUITY'), ('4100', 'إيرادات المشروعات', 'Project revenue', 'REVENUE'),
  ('5100', 'تكلفة مشروعات: خامات', 'Project cost: materials', 'EXPENSE'), ('5200', 'تكلفة مشروعات: مصنعيات', 'Project cost: labour', 'EXPENSE'),
  ('6000', 'مصاريف إدارية', 'Admin expenses', 'EXPENSE'), ('6900', 'مصاريف بنكية', 'Bank charges', 'EXPENSE');

CREATE TABLE cash_accounts (
  id             integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name           text NOT NULL CHECK (name <> ''),
  type           text NOT NULL DEFAULT 'SUB_CUSTODY' CHECK (type IN ('BANK', 'MAIN_CASH', 'SUB_CUSTODY')),
  holder_user_id integer REFERENCES users,
  account_id     integer NOT NULL UNIQUE REFERENCES accounts,
  archived_at    timestamptz,
  version        integer NOT NULL DEFAULT 1,
  CHECK ((type = 'SUB_CUSTODY') = (holder_user_id IS NOT NULL)),
  CHECK (type = 'SUB_CUSTODY' OR archived_at IS NULL)
);
CREATE UNIQUE INDEX cash_accounts_name ON cash_accounts (plain_text(name)) WHERE archived_at IS NULL;
CREATE UNIQUE INDEX cash_accounts_holder_user_id ON cash_accounts (holder_user_id) WHERE archived_at IS NULL;
CREATE UNIQUE INDEX cash_accounts_one_of_each ON cash_accounts (type) WHERE type <> 'SUB_CUSTODY';

ALTER TABLE admin_categories ADD COLUMN account_id integer UNIQUE REFERENCES accounts;

-- A custody or an expense category gets its account by itself, and the account keeps the same name.
CREATE SEQUENCE custody_codes;
CREATE SEQUENCE category_codes;
CREATE FUNCTION open_own_account() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.account_id IS NULL THEN
    IF TG_TABLE_NAME = 'cash_accounts' THEN
      INSERT INTO accounts (code, name, type, parent_id)
      VALUES (CASE NEW.type WHEN 'BANK' THEN '1100' WHEN 'MAIN_CASH' THEN '1110' ELSE '1120' || lpad(nextval('custody_codes')::text, 3, '0') END, NEW.name, 'ASSET',
        CASE NEW.type WHEN 'SUB_CUSTODY' THEN (SELECT id FROM accounts WHERE code = '1120') END) RETURNING id INTO NEW.account_id;
    ELSE
      INSERT INTO accounts (code, name, name_en, type, parent_id)
      VALUES ('6000' || lpad(nextval('category_codes')::text, 3, '0'), NEW.name, NEW.name_en, 'EXPENSE', (SELECT id FROM accounts WHERE code = '6000')) RETURNING id INTO NEW.account_id;
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE FUNCTION follow_own_account() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN DELETE FROM accounts WHERE id = OLD.account_id;
  ELSE UPDATE accounts SET name = NEW.name, name_en = to_jsonb(NEW) ->> 'name_en' WHERE id = NEW.account_id;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER cash_accounts_open BEFORE INSERT ON cash_accounts FOR EACH ROW EXECUTE FUNCTION open_own_account();
CREATE TRIGGER admin_categories_open BEFORE INSERT OR UPDATE ON admin_categories FOR EACH ROW EXECUTE FUNCTION open_own_account();
CREATE TRIGGER cash_accounts_follow AFTER UPDATE OF name OR DELETE ON cash_accounts FOR EACH ROW EXECUTE FUNCTION follow_own_account();
CREATE TRIGGER admin_categories_follow AFTER UPDATE OF name, name_en OR DELETE ON admin_categories FOR EACH ROW EXECUTE FUNCTION follow_own_account();
UPDATE admin_categories SET account_id = NULL; -- the trigger opens an account for each one that is already here
ALTER TABLE admin_categories ALTER COLUMN account_id SET NOT NULL;
INSERT INTO cash_accounts (name, type) VALUES ('البنك', 'BANK'), ('الخزنة', 'MAIN_CASH');

-- Projects. Budgets, contract value and progress come with the projects milestone.
CREATE SEQUENCE project_codes;
CREATE TABLE projects (
  id               integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code             text NOT NULL UNIQUE DEFAULT 'P' || lpad(nextval('project_codes')::text, 3, '0'),
  name             text NOT NULL CHECK (name <> ''),
  client_id        integer NOT NULL REFERENCES clients,
  location         text,
  contract_type    text NOT NULL CHECK (contract_type IN ('FIXED', 'PERCENTAGE')),
  supervision_fee  numeric(14,2) NOT NULL DEFAULT 0 CHECK (supervision_fee >= 0),
  supervision_rate numeric(5,2) NOT NULL DEFAULT 0 CHECK (supervision_rate BETWEEN 0 AND 100),
  vat_enabled      boolean NOT NULL DEFAULT false,
  archived_at      timestamptz,                  -- set when the project is closed
  version          integer NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX projects_name ON projects (plain_text(name)) WHERE archived_at IS NULL;
CREATE INDEX projects_client ON projects (client_id);

-- Every money movement, entered once.
CREATE TABLE transactions (
  id           integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  type         text NOT NULL CHECK (type IN ('CLIENT_RECEIPT', 'BANK_TO_CASH', 'CUSTODY_ISSUE', 'CUSTODY_RETURN', 'PROJECT_EXPENSE', 'CONTRACTOR_PAYMENT', 'SUPPLIER_INVOICE', 'SUPPLIER_PAYMENT', 'ADMIN_EXPENSE', 'BANK_FEE')),
  status       text NOT NULL CHECK (status IN ('DRAFT', 'POSTED', 'CANCELLED', 'REJECTED', 'WITHDRAWN')),
  date         date NOT NULL CHECK (date >= '2026-01-01'),
  amount       numeric(14,2) NOT NULL CHECK (amount > 0),
  from_id      integer REFERENCES cash_accounts,
  to_id        integer REFERENCES cash_accounts,
  project_id   integer REFERENCES projects,
  work_item_id integer REFERENCES work_items,
  cost_type    text CHECK (cost_type IN ('MATERIALS', 'LABOUR')),
  category_id  integer REFERENCES admin_categories,
  party_id     integer REFERENCES parties,
  document_no  text,
  description  text,
  created_by   integer NOT NULL REFERENCES users,
  created_at   timestamptz NOT NULL DEFAULT now(),
  approved_by  integer REFERENCES users,
  cancelled_by integer REFERENCES users,
  cancelled_on date CHECK (cancelled_on >= date),
  replaces_id  integer UNIQUE REFERENCES transactions,
  request_key  uuid UNIQUE,                      -- the same form sent twice is saved once
  version      integer NOT NULL DEFAULT 1,
  CHECK ((from_id IS NULL) = (type IN ('CLIENT_RECEIPT', 'SUPPLIER_INVOICE'))),
  CHECK ((to_id IS NOT NULL) = (type IN ('CLIENT_RECEIPT', 'BANK_TO_CASH', 'CUSTODY_ISSUE', 'CUSTODY_RETURN'))),
  CHECK (CASE WHEN type IN ('CLIENT_RECEIPT', 'PROJECT_EXPENSE', 'CONTRACTOR_PAYMENT', 'SUPPLIER_INVOICE') THEN project_id IS NOT NULL WHEN type = 'SUPPLIER_PAYMENT' THEN true ELSE project_id IS NULL END),
  CHECK ((work_item_id IS NOT NULL) = (type IN ('PROJECT_EXPENSE', 'CONTRACTOR_PAYMENT', 'SUPPLIER_INVOICE'))),
  CHECK ((cost_type IS NOT NULL) = (work_item_id IS NOT NULL)),
  CHECK ((category_id IS NOT NULL) = (type = 'ADMIN_EXPENSE')),
  CHECK ((party_id IS NOT NULL) = (type IN ('CONTRACTOR_PAYMENT', 'SUPPLIER_INVOICE', 'SUPPLIER_PAYMENT'))),
  CHECK ((status = 'CANCELLED') = (cancelled_on IS NOT NULL)),
  CHECK ((status IN ('POSTED', 'CANCELLED')) = (approved_by IS NOT NULL))
);
CREATE UNIQUE INDEX transactions_document_no ON transactions (plain_text(document_no)) WHERE status IN ('DRAFT', 'POSTED');
CREATE INDEX transactions_date ON transactions (date DESC, id DESC);
CREATE INDEX transactions_from ON transactions (from_id);
CREATE INDEX transactions_project ON transactions (project_id);
CREATE INDEX transactions_drafts ON transactions (id) WHERE status = 'DRAFT';

-- Never deleted. Once posted, only the wording can change: the rest is reversed and entered again.
CREATE FUNCTION protect_transaction() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Transactions are never deleted'; END IF;
  IF OLD.status IN ('CANCELLED', 'REJECTED', 'WITHDRAWN') THEN RAISE EXCEPTION 'This transaction is finished'; END IF;
  IF OLD.status = 'POSTED' AND (NEW.status NOT IN ('POSTED', 'CANCELLED') OR (OLD.type, OLD.date, OLD.amount, OLD.from_id, OLD.to_id, OLD.project_id, OLD.work_item_id, OLD.cost_type, OLD.category_id, OLD.party_id)
    IS DISTINCT FROM (NEW.type, NEW.date, NEW.amount, NEW.from_id, NEW.to_id, NEW.project_id, NEW.work_item_id, NEW.cost_type, NEW.category_id, NEW.party_id))
  THEN RAISE EXCEPTION 'A posted transaction cannot be changed'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER transactions_protect BEFORE UPDATE OR DELETE ON transactions FOR EACH ROW EXECUTE FUNCTION protect_transaction();

CREATE TABLE photos (
  id             integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  transaction_id integer NOT NULL REFERENCES transactions,
  mime           text NOT NULL CHECK (mime IN ('image/jpeg', 'image/png', 'image/webp')),
  data           bytea NOT NULL CHECK (length(data) <= 5242880),
  created_by     integer NOT NULL REFERENCES users,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX photos_transaction ON photos (transaction_id);

-- The journal. Written by the system, never rewritten.
CREATE TABLE journal_entries (
  id             integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  date           date NOT NULL,
  kind           text NOT NULL CHECK (kind IN ('TRANSACTION', 'REVERSAL', 'OPENING')),
  transaction_id integer REFERENCES transactions,
  created_by     integer NOT NULL REFERENCES users,
  created_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (transaction_id, kind),
  CHECK ((kind = 'OPENING') = (transaction_id IS NULL)),
  CHECK (CASE kind WHEN 'OPENING' THEN date = '2025-12-31' ELSE date >= '2026-01-01' END)
);
CREATE INDEX journal_entries_date ON journal_entries (date);
CREATE TABLE journal_lines (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  entry_id   integer NOT NULL REFERENCES journal_entries,
  account_id integer NOT NULL REFERENCES accounts,
  debit      numeric(14,2) NOT NULL CHECK (debit >= 0),
  credit     numeric(14,2) NOT NULL CHECK (credit >= 0),
  project_id integer REFERENCES projects,
  party_id   integer REFERENCES parties,
  CHECK ((debit > 0) <> (credit > 0))
);
CREATE INDEX journal_lines_entry ON journal_lines (entry_id);
CREATE INDEX journal_lines_account ON journal_lines (account_id);
CREATE INDEX journal_lines_project ON journal_lines (project_id);
CREATE INDEX journal_lines_party ON journal_lines (party_id);
CREATE TRIGGER journal_entries_append_only BEFORE UPDATE OR DELETE ON journal_entries FOR EACH ROW EXECUTE FUNCTION refuse_change();
CREATE TRIGGER journal_lines_append_only BEFORE UPDATE OR DELETE ON journal_lines FOR EACH ROW EXECUTE FUNCTION refuse_change();

-- Checked when the database transaction ends: debits equal credits in every entry.
CREATE FUNCTION check_balanced() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE entry integer := CASE TG_TABLE_NAME WHEN 'journal_lines' THEN (to_jsonb(NEW) ->> 'entry_id')::integer ELSE NEW.id END;
BEGIN
  IF (SELECT count(*) < 2 OR sum(debit) <> sum(credit) FROM journal_lines WHERE entry_id = entry) THEN RAISE EXCEPTION 'Journal entry % does not balance', entry; END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER journal_entries_balanced AFTER INSERT ON journal_entries DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_balanced();
CREATE CONSTRAINT TRIGGER journal_lines_balanced AFTER INSERT ON journal_lines DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_balanced();

UPDATE roles SET version = version + 1, permissions = permissions || '{projects.view,projects.create,projects.edit,projects.delete,transactions.view,transactions.create,transactions.edit,transactions.delete,transactions.approve,cashAccounts.view,openings.view}' WHERE key = 'ACCOUNTANT';
UPDATE roles SET version = version + 1, permissions = permissions || '{ownCustody.view,ownCustody.create}' WHERE key = 'CUSTODY';
