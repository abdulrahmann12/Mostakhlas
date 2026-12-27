import { z } from 'zod';
import { type FieldError, id, optionalText, requiredText } from './fields.ts';
import { CONTRACT_TYPES, COST_TYPES, TRANSACTION_TYPES } from './money.ts';
import type { Permission } from './permissions.ts';

/* What reports can be made of. The form, the server and the tests all read this. */

export type FieldKind = 'money' | 'percent' | 'date' | 'month' | 'text' | 'entity' | 'choice';
export type OptionSource = 'projects' | 'clients' | 'workItems' | 'categories' | 'parties' | 'contractors' | 'suppliers' | 'accounts';
export interface ReportField {
  kind: FieldKind;
  /** Where the choices of an entity come from. */
  source?: OptionSource;
  /** The choices of a "choice" field. */
  options?: readonly string[];
  /** A balance or a progress % cannot be added up. */
  total?: false;
  /** Worked out from two other numbers, so a group gets its own correct %. */
  ratio?: readonly [part: string, whole: string];
  /** Added up only when every row is the same kind of movement: receipts and transfers make no sense in one total. */
  sameFlow?: true;
  /** An empty value means "not known", so the total leaves something out. */
  gaps?: true;
}
export interface Dataset { permissions: readonly Permission[]; /** Movements between two dates, or the position on one date. */ time: 'period' | 'asOf'; fields: Record<string, ReportField>; /** Rows below zero here are marked. */ limit?: string }

const money = { kind: 'money' } as const, unknown = { kind: 'money', gaps: true } as const, text = { kind: 'text' } as const, date = { kind: 'date' } as const;
const entity = (source: OptionSource) => ({ kind: 'entity', source }) as const, choice = (options: readonly string[]) => ({ kind: 'choice', options }) as const;
export const ENTRY_KINDS = ['POSTED', 'REVERSAL', 'OPENING'] as const, PROJECT_STATES = ['OPEN', 'CLOSED'] as const, ACCOUNT_TYPES = ['BANK', 'MAIN_CASH', 'SUB_CUSTODY'] as const;
const project = entity('projects'), client = entity('clients'), workItem = entity('workItems'), state = choice(PROJECT_STATES);

const define = <const T extends Record<string, Dataset>>(sets: T) => sets;
export const DATASETS = define({
  movements: {
    permissions: ['transactions.view'], time: 'period',
    fields: {
      date, month: { kind: 'month' }, type: choice(TRANSACTION_TYPES), entry: choice(['POSTED', 'REVERSAL']), description: text, documentNo: text, project, client, workItem, costType: choice(COST_TYPES), category: entity('categories'), party: entity('parties'), from: entity('accounts'), to: entity('accounts'), vatProject: choice(['YES', 'NO']),
      amount: { kind: 'money', sameFlow: true }, received: money, net: money, vat: money, spent: money, cost: money,
    },
  },
  ledger: {
    permissions: ['cashAccounts.view', 'transactions.view'], time: 'period',
    fields: { date, month: { kind: 'month' }, account: entity('accounts'), entry: choice([...ENTRY_KINDS, 'MANUAL']), type: choice(TRANSACTION_TYPES), description: text, documentNo: text, project, workItem, category: entity('categories'), party: entity('parties'), moneyIn: money, moneyOut: money, balance: { kind: 'money', total: false } },
  },
  cash: {
    permissions: ['cashAccounts.view'], time: 'period', limit: 'closing',
    fields: { account: entity('accounts'), accountType: choice(ACCOUNT_TYPES), holder: text, opening: money, moneyIn: money, moneyOut: money, closing: money },
  },
  projects: {
    permissions: ['projects.view'], time: 'period',
    fields: {
      project, code: text, client, location: text, contractType: choice(CONTRACT_TYPES), state,
      value: unknown, paid: money, remaining: unknown, cost: money, revenue: unknown, profit: unknown, margin: { kind: 'percent', ratio: ['profit', 'revenue'] }, clientBalance: unknown, opening: money, progress: { kind: 'percent', total: false }, expected: money, spentShare: { kind: 'percent', ratio: ['cost', 'expected'] },
      periodPaid: money, periodCost: money, periodRevenue: unknown, periodProfit: unknown,
    },
  },
  costs: {
    permissions: ['projects.view'], time: 'asOf', limit: 'left',
    fields: { project, client, state, workItem, expectedMaterials: money, materials: money, expectedLabour: money, labour: money, expected: money, cost: money, left: money, spentShare: { kind: 'percent', ratio: ['cost', 'expected'] } },
  },
  contracts: {
    permissions: ['contracts.view'], time: 'asOf', limit: 'due',
    fields: { party: entity('contractors'), project, state, workItem, lastDate: date, agreed: money, done: money, paid: money, due: money, paidShare: { kind: 'percent', ratio: ['paid', 'done'] } },
  },
  suppliers: {
    permissions: ['parties.view', 'transactions.view'], time: 'asOf',
    fields: { party: entity('suppliers'), project, invoiced: money, paid: money, due: money },
  },
});
export type DatasetKey = keyof typeof DATASETS;
export const DATASET_KEYS = Object.keys(DATASETS) as [DatasetKey, ...DatasetKey[]];
export type ReportFieldKey = { [K in DatasetKey]: keyof (typeof DATASETS)[K]['fields'] }[DatasetKey] & string;
export const fieldsOf = (key: DatasetKey) => DATASETS[key].fields as Record<string, ReportField>;
export const isNumber = (f: ReportField | undefined) => f?.kind === 'money' || f?.kind === 'percent';
/** Free text and single days make a group for every row, so months are used instead. */
export const canGroup = (f: ReportField | undefined) => f?.kind === 'entity' || f?.kind === 'choice' || f?.kind === 'month';
/** Few enough values to become columns. */
export const canSpread = (f: ReportField | undefined) => f?.kind === 'choice' || f?.kind === 'month';

/* A report somebody made */

export const PERIODS = ['all', 'thisMonth', 'lastMonth', 'thisQuarter', 'lastQuarter', 'thisYear', 'lastYear', 'custom'] as const;
export type PeriodPreset = (typeof PERIODS)[number];
const name = z.string({ error: 'invalid' }).max(40, { error: 'invalid' }), day = z.iso.date({ error: 'invalid' }).refine((v) => v >= '2000-01-01' && v <= '2099-12-31', { error: 'invalid' }).nullable();
const number = z.number({ error: 'invalid' }).min(-Number.MAX_SAFE_INTEGER).max(Number.MAX_SAFE_INTEGER).nullish();
export const filterSchema = z.object({ field: name, values: z.array(z.union([z.number(), z.string().max(40)]), { error: 'invalid' }).max(200, { error: 'invalid' }).optional(), min: number, max: number, text: z.string().trim().max(100, { error: 'too_long' }).optional() });
export type ReportFilter = z.output<typeof filterSchema>;

export const reportSchema = z.object({
  dataset: z.enum(DATASET_KEYS, { error: 'required' }),
  columns: z.array(name, { error: 'required' }).min(1, { error: 'required' }).max(40, { error: 'invalid' }),
  group: z.array(name).max(3, { error: 'invalid' }),
  /** Each value of this field becomes a column, for the first chosen number. */
  across: name.nullable(),
  filters: z.array(filterSchema).max(20, { error: 'invalid' }),
  sort: z.object({ field: name, desc: z.boolean() }).nullable(),
  period: z.object({ preset: z.enum(PERIODS, { error: 'invalid' }), from: day, to: day }),
  chart: z.boolean(),
}).superRefine((r, ctx) => {
  const fields = fieldsOf(r.dataset), known = (key: string) => Object.hasOwn(fields, key), wrong = (path: string, message: FieldError) => ctx.addIssue({ code: 'custom', path: [path], message });
  const unique = (list: string[]) => new Set(list).size === list.length;
  if (!r.columns.every(known) || !unique(r.columns)) wrong('columns', 'invalid');
  else if (r.group.length && !r.columns.some((c) => isNumber(fields[c]))) wrong('columns', 'number_needed');
  if (!unique(r.group) || !r.group.every((g) => known(g) && canGroup(fields[g]))) wrong('group', 'invalid');
  if (r.across !== null) {
    if (!r.group.length) wrong('group', 'required');
    if (!known(r.across) || !canSpread(fields[r.across]) || r.group.includes(r.across)) wrong('across', 'invalid');
  }
  if (!unique(r.filters.map((f) => f.field)) || !r.filters.every((f) => known(f.field))) wrong('filters', 'invalid');
  if (r.sort && !known(r.sort.field)) wrong('sort', 'invalid');
  const { preset, from, to } = r.period;
  if (preset === 'custom' && !from && !to) wrong('period', 'required');
  if (preset === 'custom' && from && to && from > to) wrong('period', 'period_order');
});
export type ReportDefinition = z.output<typeof reportSchema>;
export const savedReportSchema = z.object({ name: requiredText(80), note: optionalText(200), definition: reportSchema, roleIds: z.array(id).max(50, { error: 'invalid' }) });

/** From and to of a period, both included. null means no limit. Dates are plain text, so no time zone can move them. */
export function resolvePeriod({ preset, from, to }: ReportDefinition['period'], today: string): { from: string | null; to: string | null } {
  const year = Number(today.slice(0, 4)), month = Number(today.slice(5, 7)) - 1, quarter = month - (month % 3);
  const months = (start: number, count: number) => ({ from: new Date(Date.UTC(year, start, 1)).toISOString().slice(0, 10), to: new Date(Date.UTC(year, start + count, 0)).toISOString().slice(0, 10) });
  switch (preset) {
    case 'all': return { from: null, to: null };
    case 'custom': return { from, to };
    case 'thisMonth': return months(month, 1);
    case 'lastMonth': return months(month - 1, 1);
    case 'thisQuarter': return months(quarter, 3);
    case 'lastQuarter': return months(quarter - 3, 3);
    case 'thisYear': return months(0, 12);
    case 'lastYear': return months(-12, 12);
  }
}

/* The result */

export interface EntityCell { id: number; name: string; nameEn?: string | null }
export type Cell = string | number | EntityCell | null;
/** One record as it was read. "open" is a transaction that can be opened, "flow" the kind of movement. */
export type SourceRow = Record<string, Cell | undefined> & { open?: number; flow?: string };
export interface ResultColumn { field: string; kind: FieldKind; /** Set on the columns made by "across". */ spread?: { value: Cell } | { total: true } }
export interface ResultRow { cells: Cell[]; open?: number; over?: true }
export interface ReportTable { columns: ResultColumn[]; rows: ResultRow[]; totals: (number | null)[] | null; /** Some empty numbers are not in the totals. */ gaps: boolean }
export type ReportNote = 'gaps' | 'opening' | 'budget';
export interface ReportResult extends ReportTable { from: string | null; to: string | null; notes: ReportNote[] }

const isEntity = (v: Cell | undefined): v is EntityCell => typeof v === 'object' && v !== null;
/** Records are matched by id: two of them may have the same name. */
const keyOf = (v: Cell | undefined) => (isEntity(v) ? v.id : (v ?? null));
const round = (n: number) => Math.round(n * 100) / 100;

/** One number for many records: a sum, a %, or nothing when a sum would be wrong. */
function sumUp(rows: SourceRow[], key: string, field: ReportField): number | null {
  if (field.ratio) {
    const [part, whole] = field.ratio.map((k) => sumUp(rows, k, { kind: 'money' })) as [number | null, number | null];
    return part === null || !whole ? null : round((part * 100) / whole);
  }
  if (field.total === false) return rows.length === 1 ? ((rows[0]![key] as number | null | undefined) ?? null) : null;
  if (field.sameFlow && new Set(rows.map((r) => r.flow)).size > 1) return null;
  const known = rows.map((r) => r[key]).filter((v) => typeof v === 'number');
  return known.length ? known.reduce((a, b) => a + b, 0) : null;
}
function passes(row: SourceRow, f: ReportFilter): boolean {
  const value = row[f.field];
  if (f.values?.length && !f.values.includes(keyOf(value) as string)) return false;
  return !f.text || plain(String(value ?? '')).includes(plain(f.text));
}
/** أ/ا, ة/ه and ى/ي are the same letter in a search. */
const plain = (v: string) => v.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
function compare(a: Cell, b: Cell): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  const word = (v: Cell) => (isEntity(v) ? v.name : String(v));
  return word(a).localeCompare(word(b), 'ar', { numeric: true });
}

/** Turns records into the table of a report: filter, group, spread, sort and total. */
export function buildReport(def: ReportDefinition, source: SourceRow[]): ReportTable {
  const set: Dataset = DATASETS[def.dataset], fields = fieldsOf(def.dataset), numbers = def.columns.filter((c) => isNumber(fields[c]));
  const matching = source.filter((row) => def.filters.every((f) => isNumber(fields[f.field]) || passes(row, f)));

  const groups = new Map<unknown, SourceRow[]>();
  matching.forEach((row, i) => { const key = def.group.length ? JSON.stringify(def.group.map((g) => keyOf(row[g]))) : i; groups.get(key)?.push(row) ?? groups.set(key, [row]); });
  // A filter on a number looks at the number in the table, so it is applied to finished groups.
  const limits = def.filters.filter((f) => isNumber(fields[f.field]) && (f.min != null || f.max != null));
  // A group with nothing to show, such as a work item in a report of receipts, is left out. An unknown number is not nothing: it stays.
  const nothing = (rows: SourceRow[]) => def.group.length > 0 && (def.across ? numbers.slice(0, 1) : numbers).every((c) => !fields[c]!.gaps && sumUp(rows, c, fields[c]!) === null);
  const kept = [...groups.values()].filter((rows) => !nothing(rows) && limits.every((f) => { const v = sumUp(rows, f.field, fields[f.field]!); return v !== null && (f.min == null || v >= f.min) && (f.max == null || v <= f.max); }));

  const measure = numbers[0]!, spread = def.across, values = new Map<unknown, Cell>();
  if (spread) for (const row of kept.flat()) values.set(keyOf(row[spread]), row[spread] ?? null);
  const plainColumns = def.group.length ? [...def.group, ...(spread ? [] : numbers)] : def.columns;
  const columns: ResultColumn[] = plainColumns.map((c) => ({ field: c, kind: fields[c]!.kind }));
  if (spread) {
    const order = fields[spread]!.options, sorted = [...values.values()].sort((a, b) => (a === null ? 1 : b === null ? -1 : order ? order.indexOf(a as string) - order.indexOf(b as string) : compare(a, b)));
    columns.push(...sorted.map((value) => ({ field: measure, kind: fields[measure]!.kind, spread: { value } })), { field: measure, kind: fields[measure]!.kind, spread: { total: true } });
  }
  const cellOf = (rows: SourceRow[], c: ResultColumn): Cell => {
    if (!isNumber(fields[c.field])) return rows[0]![c.field] ?? null;
    const { spread: s } = c;
    return sumUp(s && 'value' in s ? rows.filter((r) => keyOf(r[spread!]) === keyOf(s.value)) : rows, c.field, fields[c.field]!);
  };
  const rows = kept.map((records): ResultRow => {
    const below = set.limit ? sumUp(records, set.limit, fields[set.limit]!) : null;
    return { cells: columns.map((c) => cellOf(records, c)), ...(!def.group.length && records[0]!.open && { open: records[0]!.open }), ...(below !== null && below < 0 && { over: true as const }) };
  });
  const by = def.sort ? columns.findLastIndex((c) => c.field === def.sort!.field) : -1; // the last one is the total of a spread number
  if (by >= 0) rows.sort((a, b) => { const x = a.cells[by]!, y = b.cells[by]!; return x === null || y === null ? Number(x === null) - Number(y === null) : (def.sort!.desc ? -1 : 1) * compare(x, y); });

  const all = kept.flat(), shown = columns.filter((c) => isNumber(fields[c.field]));
  return {
    columns, rows, totals: rows.length > 1 && shown.length ? columns.map((c) => (isNumber(fields[c.field]) ? (cellOf(all, c) as number | null) : null)) : null,
    gaps: all.some((r) => shown.some((c) => fields[c.field]!.gaps && r[c.field] == null)),
  };
}

/* The ready-made reports: ordinary definitions, so every one of them can be changed and saved as your own. */

type Draft = Pick<ReportDefinition, 'dataset' | 'columns'> & Partial<ReportDefinition>;
export const newReport = (d: Draft): ReportDefinition => ({ group: [], across: null, filters: [], sort: null, period: { preset: 'all', from: null, to: null }, chart: false, ...d });
const during = (preset: PeriodPreset) => ({ preset, from: null, to: null });
export const READY_REPORTS = {
  profit: newReport({ dataset: 'projects', columns: ['project', 'client', 'value', 'paid', 'cost', 'revenue', 'profit', 'progress'], sort: { field: 'profit', desc: true } }),
  budget: newReport({ dataset: 'costs', columns: ['project', 'workItem', 'expectedMaterials', 'materials', 'expectedLabour', 'labour', 'left', 'spentShare'], sort: { field: 'project', desc: false } }),
  clients: newReport({ dataset: 'projects', columns: ['client', 'value', 'paid', 'remaining', 'clientBalance'], group: ['client'], sort: { field: 'client', desc: false } }),
  contractors: newReport({ dataset: 'contracts', columns: ['party', 'project', 'workItem', 'agreed', 'done', 'paid', 'due'], sort: { field: 'party', desc: false } }),
  suppliers: newReport({ dataset: 'suppliers', columns: ['party', 'project', 'invoiced', 'paid', 'due'], filters: [{ field: 'due', min: 1 }], sort: { field: 'due', desc: true } }),
  spending: newReport({ dataset: 'movements', columns: ['workItem', 'cost'], group: ['workItem'], across: 'costType', filters: [{ field: 'type', values: ['PROJECT_EXPENSE', 'CONTRACTOR_PAYMENT', 'SUPPLIER_INVOICE'] }], sort: { field: 'cost', desc: true }, period: during('thisYear'), chart: true }),
  admin: newReport({ dataset: 'movements', columns: ['category', 'spent'], group: ['category'], across: 'month', filters: [{ field: 'type', values: ['ADMIN_EXPENSE'] }], sort: { field: 'spent', desc: true }, period: during('thisYear') }),
  monthly: newReport({ dataset: 'movements', columns: ['month', 'received', 'spent'], group: ['month'], sort: { field: 'month', desc: false }, period: during('thisYear'), chart: true }),
  custody: newReport({ dataset: 'cash', columns: ['account', 'holder', 'opening', 'moneyIn', 'moneyOut', 'closing'], period: during('thisMonth') }),
  statement: newReport({ dataset: 'ledger', columns: ['date', 'account', 'entry', 'type', 'project', 'description', 'documentNo', 'moneyIn', 'moneyOut', 'balance'], period: during('thisMonth') }),
  vat: newReport({ dataset: 'movements', columns: ['date', 'project', 'client', 'documentNo', 'received', 'net', 'vat'], filters: [{ field: 'type', values: ['CLIENT_RECEIPT'] }, { field: 'vatProject', values: ['YES'] }], sort: { field: 'date', desc: false }, period: during('thisQuarter') }),
} satisfies Record<string, ReportDefinition>;
export type ReadyKey = keyof typeof READY_REPORTS;
export const isReady = (key: string): key is ReadyKey => Object.hasOwn(READY_REPORTS, key);
export const mayRead = (dataset: DatasetKey, permissions: readonly Permission[]) => DATASETS[dataset].permissions.every((p) => permissions.includes(p));

/* What the API returns */
/** "ready:profit" or "saved:12" */
export const recentSchema = z.object({ key: z.string().regex(/^(ready:[a-z]+|saved:\d{1,9})$/, { error: 'invalid' }) });
export interface SavedReport { id: number; version: number; name: string; note: string | null; dataset: DatasetKey; period: PeriodPreset; ownerName: string; mine: boolean; /** With whom it is shared. Only the owner is told. */ roleIds: number[] | null }
export interface SavedReportDetail extends SavedReport { definition: ReportDefinition }
export interface ReportsHome { saved: SavedReport[]; recent: { key: string; name: string | null; dataset: DatasetKey; at: string }[] }
export type ReportOptions = Partial<Record<OptionSource, EntityCell[]>>;
export interface ShareRole { id: number; nameAr: string; nameEn: string; /** What this role can open. */ datasets: DatasetKey[] }
