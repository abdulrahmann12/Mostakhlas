import { z } from 'zod';
import { amountOrZero, choice, date, id, optionalId, optionalText, percent, quantity, requiredText, signedAmount, amount } from './fields.ts';
import type { CostType, ContractType, Transaction } from './money.ts';
import type { Client, Page, Party } from './schemas.ts';

export const BOQ_KINDS = ['ORIGINAL', 'ADDENDUM', 'AMENDMENT'] as const;
export type BoqKind = (typeof BOQ_KINDS)[number];

/** A contract may be older than the system, so any real date is accepted. */
const contractDate = z.iso.date({ error: 'required' }).refine((v) => v >= '2000-01-01' && v <= '2099-12-31', { error: 'invalid' });
/** An amendment is the difference, so only that may be negative. */
export const boqSchema = z.object({ kind: choice(BOQ_KINDS), date: contractDate, amount: signedAmount, note: optionalText(200) })
  .refine((v) => v.amount !== 0 && (v.amount > 0 || v.kind === 'AMENDMENT'), { path: ['amount'], error: 'amount_invalid' });
export const budgetSchema = z.object({ workItemId: id, materials: amountOrZero, labour: amountOrZero, reason: optionalText(200) })
  .refine((v) => v.materials + v.labour > 0, { path: ['materials'], error: 'required' });
export const progressSchema = z.object({ date, percent });
export const engineersSchema = z.object({ userIds: z.array(id, { error: 'required' }).max(100, { error: 'invalid' }) });

export const contractSchema = z.object({
  projectId: id, partyId: id, workItemId: id,
  lines: z.array(z.object({ id: optionalId, description: requiredText(200), unit: optionalText(20), qty: quantity.positive({ error: 'invalid' }), rate: amount }), { error: 'required' }).min(1, { error: 'required' }).max(100, { error: 'invalid' }),
});
export const statementInputSchema = z.object({ date, lines: z.array(z.object({ lineId: id, qty: quantity, payout: percent }), { error: 'required' }).min(1, { error: 'required' }).max(100, { error: 'invalid' }) });
export const contractListSchema = z.object({
  q: z.string().trim().max(100).default(''), projectId: z.coerce.number().int().positive().optional(), partyId: z.coerce.number().int().positive().optional(),
  page: z.coerce.number().int().min(1).max(100_000).default(1), pageSize: z.coerce.number().int().min(1).max(200).default(25),
});

const limit = (min: number, max: number) => z.number({ error: 'required' }).refine(Number.isInteger, { error: 'invalid' }).min(min, { error: 'invalid' }).max(max, { error: 'invalid' });
export const alertLimitsSchema = z.object({ duplicateDays: limit(0, 60), custodyDays: limit(1, 365), budgetPercent: limit(1, 100), progressGap: limit(1, 100), unusualTimes: limit(2, 100) });
export const dismissSchema = z.object({ key: requiredText(80), reason: requiredText(200) });

/* The sums. Whole numbers all the way, so the screen and the server always round the same. */

const divide = (n: bigint, d: bigint) => Number((n < 0n ? -1n : 1n) * (((n < 0n ? -n : n) * 2n + d) / (d * 2n)));
/** Quantity (to 3 decimals) x rate in piasters x percent (to 2 decimals), to the nearest piaster. */
export const lineValue = (qty: number, rate: number, payout = 100): number => divide(BigInt(Math.round(qty * 1000)) * BigInt(rate) * BigInt(Math.round(payout * 100)), 10_000_000n);
export const percentOf = (value: number, rate: number): number => divide(BigInt(value) * BigInt(Math.round(rate * 100)), 10_000n);
/** Adds quantities without 0.1 + 0.2 surprises. */
export const addQty = (...values: number[]): number => values.reduce((sum, v) => sum + Math.round(v * 1000), 0) / 1000;

export interface ProjectBasis { contractType: ContractType; supervisionFee: number; supervisionRate: number; /** null until there is a BOQ */ boq: number | null; progress: number; paid: number; cost: number }
export interface ProjectResult { value: number | null; revenue: number | null; profit: number | null; remaining: number | null; clientBalance: number | null }
/** Revenue of a fixed contract follows progress. Of a percentage contract, it is the cost plus supervision. null means not known yet. */
export function projectResult(p: ProjectBasis): ProjectResult {
  const value = p.contractType === 'FIXED' && p.boq !== null ? p.boq + p.supervisionFee : null;
  const revenue = p.contractType === 'PERCENTAGE' ? p.cost + percentOf(p.cost, p.supervisionRate) : value === null ? null : percentOf(value, p.progress);
  return { value, revenue, profit: revenue === null ? null : revenue - p.cost, remaining: value === null ? null : value - p.paid, clientBalance: revenue === null ? null : p.paid - revenue };
}

export interface StatementLineInput { lineId: number; qty: number; payout: number }
export interface StatementLine extends StatementLineInput { previous: number; total: number; value: number }
export interface DatedStatement { id: number; date: string; version: number; lines: StatementLineInput[] }
export interface ContractLine { id: number; description: string; unit: string | null; qty: number; rate: number }
/** Every line as it stood on a date. The payout % of the latest statement applies to the whole quantity. */
export function linesAt(lines: ContractLine[], statements: DatedStatement[], date: string): StatementLine[] {
  const until = statements.filter((s) => s.date <= date).sort((a, b) => a.date.localeCompare(b.date));
  return lines.map((line) => {
    const rows = until.flatMap((s) => s.lines.filter((x) => x.lineId === line.id).map((x) => ({ ...x, date: s.date })));
    const previous = addQty(...rows.filter((r) => r.date < date).map((r) => r.qty)), qty = addQty(...rows.filter((r) => r.date === date).map((r) => r.qty));
    const total = addQty(previous, qty), payout = rows.at(-1)?.payout ?? 0;
    return { lineId: line.id, previous, qty, total, payout, value: lineValue(total, line.rate, payout) };
  });
}

/* What the API returns */
export interface ProjectFigures extends ProjectBasis, ProjectResult { id: number; version: number; code: string; name: string; clientId: number; clientName: string; location: string | null; vatEnabled: boolean; closed: boolean; expected: number; /** Before 2026: positive if the client owed money. */ opening: number }
export interface CostItem { workItemId: number; name: string; nameEn: string | null; budgetId: number | null; budgetVersion: number | null; expectedMaterials: number; expectedLabour: number; materials: number; labour: number }
export interface BoqVersion { id: number; version: number; kind: BoqKind; date: string; amount: number; note: string | null }
export interface ProgressEntry { id: number; version: number; date: string; percent: number; byName: string; canEdit: boolean }
export interface SupplierDue { partyId: number; partyName: string; projectId: number | null; projectName: string | null; invoiced: number; paid: number; due: number }
export interface ContractRow { id: number; version: number; projectId: number; projectName: string; projectClosed: boolean; partyId: number; partyName: string; workItemId: number; workItemName: string; workItemNameEn: string | null; agreed: number; value: number; paid: number; due: number; lastDate: string | null }
/** What an engineer sees of a project they are assigned to. */
export interface OwnProject { id: number; code: string; name: string; clientName: string; location: string | null; closed: boolean; progress: number; cost: number; expected: number }
export interface ProjectCard extends OwnProject {
  items: CostItem[]; progressEntries: ProgressEntry[]; can: { edit: boolean; progress: boolean };
  /** Only for people who may see every project. */
  office: { figures: ProjectFigures; boq: BoqVersion[]; contracts: ContractRow[] | null; suppliers: SupplierDue[]; engineers: { id: number; name: string }[] } | null;
}
export interface ProjectOptions { workItems: { id: number; name: string; nameEn: string | null }[]; engineers: { id: number; name: string }[] }
export interface BudgetChange { id: number; at: string; userName: string; workItemName: string; workItemNameEn: string | null; reason: string | null; before: { materials: number; labour: number } | null; after: { materials: number; labour: number } | null }
export interface ContractStatement extends DatedStatement { number: number; rows: StatementLine[]; value: number; paid: number; due: number }
export interface ContractDetail extends ContractRow { lines: ContractLine[]; statements: ContractStatement[]; payments: Transaction[]; can: { edit: boolean; delete: boolean } }
export interface ContractOptions { projects: { id: number; name: string; clientName: string }[]; contractors: { id: number; name: string }[]; workItems: { id: number; name: string; nameEn: string | null }[] }
export type ContractPage = Page<ContractRow>;
export interface ClientCard { client: Client; projects: ProjectFigures[] }
export interface PartyCard { party: Party; contracts: ContractRow[] | null; suppliers: SupplierDue[] | null }

export const ALERT_KINDS = ['negative', 'custody_old', 'duplicate', 'edited', 'unusual', 'overpaid', 'budget_near', 'budget_over', 'client_exhausted', 'spending_ahead'] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];
export interface Alert {
  key: string; kind: AlertKind; weight: number; link: { to: 'account' | 'transaction' | 'contract' | 'project'; id: number };
  /** The words and numbers the sentence is made of. */
  name: string; nameEn?: string | null; project?: string; amount?: number; other?: number; costType?: CostType;
}
export interface AlertLimits extends z.output<typeof alertLimitsSchema> { version: number }
export interface AlertList { items: Alert[]; dismissed: { key: string; reason: string; at: string; userName: string }[]; limits: AlertLimits }
