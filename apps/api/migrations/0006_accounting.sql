-- Accounting close: closed quarters, manual entries, revenue and year-end entries.

-- One place for "today", in Cairo. Tests replace it to reach the end of a year.
CREATE FUNCTION business_today() RETURNS date LANGUAGE sql STABLE AS $$ SELECT (now() AT TIME ZONE 'Africa/Cairo')::date $$;

-- A row means the quarter is closed. Reopening removes it, and the activity log keeps who and why.
CREATE TABLE closed_quarters (
  year      integer NOT NULL CHECK (year BETWEEN 2026 AND 2099),
  quarter   integer NOT NULL CHECK (quarter BETWEEN 1 AND 4),
  ends      date GENERATED ALWAYS AS ((make_date(year, quarter * 3 - 2, 1) + interval '3 months' - interval '1 day')::date) STORED,
  closed_by integer NOT NULL REFERENCES users,
  closed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (year, quarter)
);

ALTER TABLE journal_entries DROP CONSTRAINT journal_entries_kind_check, DROP CONSTRAINT journal_entries_check, DROP CONSTRAINT journal_entries_check1;
ALTER TABLE journal_entries
  ADD COLUMN description text,
  ADD COLUMN reverses_id integer UNIQUE REFERENCES journal_entries,
  ADD COLUMN request_key uuid UNIQUE,
  ADD CONSTRAINT journal_entries_kind CHECK (kind IN ('TRANSACTION', 'REVERSAL', 'OPENING', 'MANUAL', 'REVENUE', 'CLOSING')),
  ADD CONSTRAINT journal_entries_source CHECK ((kind IN ('TRANSACTION', 'REVERSAL')) = (transaction_id IS NOT NULL)),
  ADD CONSTRAINT journal_entries_dated CHECK (CASE kind WHEN 'OPENING' THEN date = '2025-12-31' ELSE date >= '2026-01-01' END),
  ADD CONSTRAINT journal_entries_manual CHECK (CASE kind WHEN 'MANUAL' THEN description <> '' AND description IS NOT NULL ELSE reverses_id IS NULL END);

-- Nothing is posted into a closed quarter, whatever the program does.
-- Everyone who posts shares this lock, and closing takes it alone, so an entry cannot slip in while a quarter is being closed.
CREATE FUNCTION refuse_closed_date() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_advisory_xact_lock_shared(727276);
  IF NEW.date <= (SELECT max(ends) FROM closed_quarters) THEN RAISE EXCEPTION 'The period is closed' USING ERRCODE = 'MP001'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER journal_entries_open_period BEFORE INSERT ON journal_entries FOR EACH ROW EXECUTE FUNCTION refuse_closed_date();

-- "manual": can be used in a manual entry. Client, supplier, project and custody accounts cannot: their cards are built from transactions.
ALTER TABLE accounts ADD COLUMN manual boolean NOT NULL DEFAULT false, ADD COLUMN own boolean NOT NULL DEFAULT false, ADD COLUMN version integer NOT NULL DEFAULT 1;
UPDATE accounts SET manual = true WHERE code IN ('1500', '2200', '3100', '6900');
INSERT INTO accounts (code, name, name_en, type, manual) VALUES
  ('1590', 'مجمع إهلاك الأصول', 'Accumulated depreciation', 'ASSET', true), ('2300', 'قروض ومستحقات أخرى', 'Loans and other debts', 'LIABILITY', true),
  ('4900', 'إيرادات أخرى', 'Other income', 'REVENUE', true), ('6950', 'إهلاك الأصول', 'Depreciation', 'EXPENSE', true);
CREATE SEQUENCE own_account_codes;
CREATE UNIQUE INDEX accounts_name ON accounts (plain_text(name)) WHERE own;

UPDATE roles SET version = version + 1, permissions = permissions || '{journal.view,journal.create,journal.delete,periods.view,periods.approve,statements.view}' WHERE key = 'ACCOUNTANT';
