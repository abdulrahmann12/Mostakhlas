import { z } from 'zod';
import { START_DATE, amount, amountOrZero, choice, date, id, optionalId, optionalText, percent, requiredText, signedAmount, version } from './fields.ts';
import type { AuditEntry, Page, Stored } from './schemas.ts';

export const VAT_RATE = 0.14;
/** The part of a VAT receipt that belongs to the client's account. The rest is VAT. */
export const netOfVat = (gross: number) => Math.round(gross / (1 + VAT_RATE));

export const TRANSACTION_TYPES = ['PROJECT_EXPENSE', 'CONTRACTOR_PAYMENT', 'SUPPLIER_PAYMENT', 'ADMIN_EXPENSE', 'BANK_FEE', 'CLIENT_RECEIPT', 'BANK_TO_CASH', 'CUSTODY_ISSUE', 'CUSTODY_RETURN', 'SUPPLIER_INVOICE'] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];
export type TransactionGroup = 'out' | 'in' | 'move' | 'credit';
type Detail = 'projectId' | 'workItemId' | 'partyId' | 'categoryId' | 'custodyId' | 'fromId' | 'costType';

/** What each type of transaction asks for. The form, the API and the tests all read this. */
export const TYPE_RULES: Record<TransactionType, { group: TransactionGroup; needs: Detail[]; may?: Detail[] }> = {
  PROJECT_EXPENSE: { group: 'out', needs: ['projectId', 'workItemId', 'costType', 'fromId'] },
  CONTRACTOR_PAYMENT: { group: 'out', needs: ['projectId', 'workItemId', 'partyId', 'fromId'] },
  SUPPLIER_PAYMENT: { group: 'out', needs: ['partyId', 'fromId'], may: ['projectId'] },
  ADMIN_EXPENSE: { group: 'out', needs: ['categoryId', 'fromId'] },
  BANK_FEE: { group: 'out', needs: [] },
  CLIENT_RECEIPT: { group: 'in', needs: ['projectId'] },
  BANK_TO_CASH: { group: 'move', needs: [] },
  CUSTODY_ISSUE: { group: 'move', needs: ['custodyId'] },
  CUSTODY_RETURN: { group: 'move', needs: ['custodyId'] },
  SUPPLIER_INVOICE: { group: 'credit', needs: ['projectId', 'workItemId', 'partyId'] },
};
export const CUSTODY_TYPES: TransactionType[] = ['PROJECT_EXPENSE', 'CONTRACTOR_PAYMENT', 'ADMIN_EXPENSE'];
export const COST_TYPES = ['MATERIALS', 'LABOUR'] as const;
export type CostType = (typeof COST_TYPES)[number];
export const TRANSACTION_STATUSES = ['DRAFT', 'POSTED', 'CANCELLED', 'REJECTED', 'WITHDRAWN'] as const;
export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];

const DETAILS: Detail[] = ['projectId', 'workItemId', 'partyId', 'categoryId', 'custodyId', 'fromId', 'costType'];
const fields = z.object({
  type: choice(TRANSACTION_TYPES), date, amount,
  fromId: optionalId, custodyId: optionalId, projectId: optionalId, workItemId: optionalId, partyId: optionalId, categoryId: optionalId,
  costType: z.enum(COST_TYPES, { error: 'invalid' }).nullish().transform((v) => v ?? null),
  documentNo: optionalText(30), description: optionalText(200),
});
/** Details the type does not use are dropped, so a leftover choice in the form is never saved. */
export const transactionSchema = DETAILS.reduce((schema, field) => schema.refine(
  (v) => !TYPE_RULES[v.type]?.needs.includes(field) || v[field] != null,
  { path: [field], error: 'required', when: () => true },
), fields).transform((v) => {
  const { needs, may = [] } = TYPE_RULES[v.type], used = new Set([...needs, ...may]);
  const kept = { ...v };
  for (const field of DETAILS) if (!used.has(field)) (kept as Record<Detail, unknown>)[field] = null;
  return kept;
});
export type TransactionInput = z.output<typeof transactionSchema>;

const filterId = z.coerce.number().int().positive().optional();
const filterDate = z.iso.date().optional();
export const transactionListSchema = z.object({
  q: z.string().trim().max(100).default(''),
  type: z.enum(TRANSACTION_TYPES).optional(), status: z.enum(TRANSACTION_STATUSES).optional(),
  projectId: filterId, accountId: filterId, workItemId: filterId, partyId: filterId, costType: z.enum(COST_TYPES).optional(), from: filterDate, to: filterDate,
  page: z.coerce.number().int().min(1).max(100_000).default(1), pageSize: z.coerce.number().int().min(1).max(200).default(25),
});
export const statementSchema = transactionListSchema.pick({ page: true, pageSize: true }).extend({ from: z.iso.date().default(START_DATE), to: z.iso.date().default('2099-12-31') });
/** The version is what the approver saw. If the holder changed the entry since, it is not approved. */
export const approveSchema = z.object({ items: z.array(z.object({ id, version }), { error: 'required' }).min(1, { error: 'required' }).max(200, { error: 'invalid' }) });

export const cashAccountSchema = z.object({ name: requiredText(60), holderUserId: optionalId });
export const CONTRACT_TYPES = ['FIXED', 'PERCENTAGE'] as const;
export type ContractType = (typeof CONTRACT_TYPES)[number];
export const projectSchema = z.object({
  name: requiredText(), clientId: id, location: optionalText(200), contractType: choice(CONTRACT_TYPES),
  supervisionFee: amountOrZero, supervisionRate: percent, vatEnabled: z.boolean({ error: 'invalid' }),
});

export const OPENING_KINDS = ['CASH', 'CLIENT', 'SUPPLIER', 'FIXED_ASSETS', 'VAT'] as const;
export type OpeningKind = (typeof OPENING_KINDS)[number];
/** targetId is the cash account, the project or the supplier. "was" is the value the person saw. */
export const openingSchema = z.object({ kind: choice(OPENING_KINDS), targetId: optionalId, amount: signedAmount, was: signedAmount });

/* What the API returns */
export type CashAccountType = 'BANK' | 'MAIN_CASH' | 'SUB_CUSTODY';
export interface CashAccount extends Stored { name: string; type: CashAccountType; holderUserId: number | null; holderName: string | null; balance: number; pending: number; lastDate: string | null }
export interface Project extends Stored { code: string; name: string; clientId: number; clientName: string; location: string | null; contractType: ContractType; supervisionFee: number; supervisionRate: number; vatEnabled: boolean }
export interface Transaction {
  id: number; version: number; type: TransactionType; status: TransactionStatus; date: string; amount: number;
  fromId: number | null; fromName: string | null; toId: number | null; toName: string | null;
  projectId: number | null; projectName: string | null; projectClosed: boolean;
  workItemId: number | null; workItemName: string | null; workItemNameEn: string | null; costType: CostType | null;
  categoryId: number | null; categoryName: string | null; categoryNameEn: string | null;
  partyId: number | null; partyName: string | null; documentNo: string | null; description: string | null;
  createdBy: number; createdByName: string; approvedByName: string | null; cancelledOn: string | null; replacesId: number | null; replacedById: number | null; photoIds: number[];
}
export interface TransactionDetail extends Transaction { history: AuditEntry[]; can: { edit: boolean; cancel: boolean; withdraw: boolean; approve: boolean } }
export interface TransactionPage extends Page<Transaction> { sum: number }
export interface StatementRow { key: number; date: string; reversal: boolean; change: number; balance: number; /** null for a manual entry, which has only a description. */ transaction: Transaction | null; description: string | null }
export interface Statement extends Page<StatementRow> { opening: number; in: number; out: number; closing: number }
interface Choice { id: number; name: string }
export interface TransactionOptions {
  accounts: (Choice & { type: CashAccountType })[]; projects: (Choice & { clientName: string; vatEnabled: boolean })[];
  workItems: (Choice & { nameEn: string | null })[]; categories: (Choice & { nameEn: string | null })[];
  suppliers: Choice[];
  /** What contractors can be paid for. A custody holder does not see the amount due. */
  contracts: { id: number; partyId: number; partyName: string; projectId: number; projectName: string; workItemId: number; workItemName: string; workItemNameEn: string | null; due: number | null }[];
  /** What is owed to each supplier, by project. */
  supplierDues: { partyId: number; projectId: number | null; amount: number }[];
}
export interface Preview { accounts: { id: number; name: string; after: number }[]; vat: number; warnings: { code: 'negative' | 'similar' | 'future' | 'overpaid' | 'over_budget'; amount?: number; transaction?: { id: number; date: string; description: string | null } }[] }
export interface MyCustody { account: { id: number; name: string } | null; balance: number; pending: number }
export interface Opening { kind: OpeningKind; targetId: number | null; name: string | null; detail: string | null; amount: number }
