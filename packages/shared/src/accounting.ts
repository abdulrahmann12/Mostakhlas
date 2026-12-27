import { z } from 'zod';
import { START_DATE, amount, amountOrZero, choice, date, id, requiredText, signedAmount } from './fields.ts';

import type { ContractType, TransactionType } from './money.ts';

/* Periods */

export interface Quarter { year: number; quarter: number }
const pad = (n: number) => String(n).padStart(2, '0');
/** The first and last day of a quarter. */
export const quarterDates = ({ year, quarter }: Quarter) => ({ from: `${year}-${pad(quarter * 3 - 2)}-01`, to: `${year}-${pad(quarter * 3)}-${quarter === 1 || quarter === 4 ? 31 : 30}` });
export const nextQuarter = (last: Quarter | null): Quarter => (!last ? { year: Number(START_DATE.slice(0, 4)), quarter: 1 } : last.quarter === 4 ? { year: last.year + 1, quarter: 1 } : { year: last.year, quarter: last.quarter + 1 });
export const dayBefore = (iso: string) => new Date(Date.parse(iso) - 86_400_000).toISOString().slice(0, 10);

const quarter = { year: z.number().int().min(2026).max(2099), quarter: z.number().int().min(1).max(4) };
/** "total" is the revenue the person saw. If something changed since, closing is refused. */
export const closeSchema = z.object({ ...quarter, total: signedAmount, oldProjects: z.boolean().default(false) });
export const reopenSchema = z.object({ ...quarter, reason: requiredText(200) });

/* Manual entries and accounts */

export const LEDGER_TYPES = ['ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE'] as const;
export type LedgerType = (typeof LEDGER_TYPES)[number];
export const accountSchema = z.object({ name: requiredText(80), nameEn: z.string().trim().max(80, { error: 'too_long' }).nullish().transform((v) => v || null), type: choice(LEDGER_TYPES) });

const side = amountOrZero.nullish().transform((v) => v ?? 0);
export const entryTotals = (lines: { debit?: number | null; credit?: number | null }[]) => lines.reduce<{ debit: number; credit: number }>((sum, l) => ({ debit: sum.debit + (l.debit ?? 0), credit: sum.credit + (l.credit ?? 0) }), { debit: 0, credit: 0 });
export const entrySchema = z.object({
  date, description: requiredText(200),
  lines: z.array(z.object({ accountId: id, debit: side, credit: side }).refine((l) => (l.debit > 0) !== (l.credit > 0), { path: ['debit'], error: 'one_side' })).min(2, { error: 'invalid' }).max(40, { error: 'invalid' }),
}).refine((e) => { const { debit, credit } = entryTotals(e.lines); return debit === credit && amount.safeParse(debit).success; }, { path: ['lines'], error: 'unbalanced' });
export type EntryInput = z.output<typeof entrySchema>;

export const JOURNAL_KINDS = ['TRANSACTION', 'REVERSAL', 'MANUAL', 'REVENUE', 'CLOSING', 'OPENING'] as const;
export type JournalKind = (typeof JOURNAL_KINDS)[number];
const filterDate = z.iso.date().optional();
export const journalListSchema = z.object({
  q: z.string().trim().max(100).default(''), kind: z.enum(JOURNAL_KINDS).optional(), accountId: z.coerce.number().int().positive().optional(), from: filterDate, to: filterDate,
  page: z.coerce.number().int().min(1).max(100_000).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

/* Financial statements */

export const STATEMENTS = ['income', 'balance', 'cashFlow', 'trial'] as const;
export type StatementKey = (typeof STATEMENTS)[number];
export const isStatement = (key: string): key is StatementKey => (STATEMENTS as readonly string[]).includes(key);
export const statementQuerySchema = z.object({ from: filterDate, to: filterDate }).refine((q) => !q.from || !q.to || q.from <= q.to, { path: ['from'], error: 'period_order' });

/** Rows the system names itself. Any other row carries the name of an account or a project. */
export type StatementLabel = 'projectRevenue' | 'otherIncome' | 'materials' | 'labour' | 'projectCost' | 'grossProfit' | 'expenses' | 'netProfit'
  | 'assets' | 'liabilities' | 'equity' | 'receivable' | 'advances' | 'suppliers' | 'supplierAdvances' | 'capital' | 'unclosedProfit' | 'totalAssets' | 'totalLiabilities' | 'totalEquity' | 'liabilitiesAndEquity'
  | 'operating' | 'operatingNet' | 'investing' | 'financing' | 'taxes' | 'otherOperating' | 'net' | 'openingCash' | 'closingCash' | 'total' | TransactionType;
export type StatementColumn = 'amount' | 'revenue' | 'materials' | 'labour' | 'profit' | 'opening' | 'debit' | 'credit' | 'closingDebit' | 'closingCredit';
export interface FinancialLine {
  /** A heading has no amounts. */
  style: 'head' | 'line' | 'total'; label?: StatementLabel; code?: string; name?: string; nameEn?: string | null;
  accountId?: number; projectId?: number; amounts: number[];
}
export interface StatementTable { key: 'main' | 'projects'; columns: StatementColumn[]; lines: FinancialLine[] }
export interface FinancialStatement {
  key: StatementKey; from: string | null; to: string | null; tables: StatementTable[];
  /** Revenue in these numbers that waits for the quarter to be closed. */
  unposted: number;
  /** Fixed projects with cost or payments but no BOQ yet: their revenue is not known. */
  noValue: string[];
}

/* What the API returns */

export interface LedgerAccount { id: number; version: number; code: string; name: string; nameEn: string | null; type: LedgerType; /** Can be chosen in a manual entry. */ manual: boolean; own: boolean }
export interface JournalLineView { accountId: number; code: string; name: string; nameEn: string | null; debit: number; credit: number; projectName: string | null; partyName: string | null }
export interface JournalEntryView { id: number; date: string; kind: JournalKind; type: TransactionType | null; description: string | null; transactionId: number | null; reversesId: number | null; reversedById: number | null; byName: string; at: string; lines: JournalLineView[] }
export interface JournalPage { items: JournalEntryView[]; total: number }

export interface ClosingProject {
  id: number; name: string; contractType: ContractType; progress: number; /** Up to the end of the quarter. */ revenue: number; posted: number; /** What closing will post. */ amount: number;
  /** Worth checking before closing. */ checks: ('noValue' | 'noProgress' | 'startedBefore')[];
}
export interface ClosingPreview extends Quarter { from: string; to: string; ended: boolean; drafts: number; alerts: number; projects: ClosingProject[]; total: number; /** Moved to retained earnings when the year ends. */ yearProfit: number | null }
export interface Periods { closed: (Quarter & { from: string; to: string; closedAt: string; closedBy: string })[]; next: ClosingPreview }
