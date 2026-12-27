import { type CostType, type TransactionType, netOfVat } from '@mostakhlas/shared';

/** Fixed accounts in the chart. Bank, cash, custody and expense categories have their own codes. */
export const ACCOUNT = { clients: '1200', fixedAssets: '1500', suppliers: '2100', vat: '2200', capital: '3100', revenue: '4100', materials: '5100', labour: '5200', bankCharges: '6900' } as const;

export interface Postable { type: TransactionType; amount: number; fromCode: string | null; toCode: string | null; categoryCode: string | null; costType: CostType | null; vatEnabled: boolean }
export interface JournalLine { code: string; debit: number; credit: number }

/** The journal lines for one transaction. Always balances, in whole piasters. */
export function journalLines(t: Postable): JournalLine[] {
  const debit = (code: string | null, amount = t.amount): JournalLine => ({ code: code!, debit: amount, credit: 0 });
  const credit = (code: string | null, amount = t.amount): JournalLine => ({ code: code!, debit: 0, credit: amount });
  switch (t.type) {
    case 'CLIENT_RECEIPT': {
      const net = t.vatEnabled ? netOfVat(t.amount) : t.amount, vat = t.amount - net;
      return [debit(t.toCode), credit(ACCOUNT.clients, net), ...(vat ? [credit(ACCOUNT.vat, vat)] : [])];
    }
    case 'BANK_TO_CASH': case 'CUSTODY_ISSUE': case 'CUSTODY_RETURN': return [debit(t.toCode), credit(t.fromCode)];
    case 'PROJECT_EXPENSE': return [debit(t.costType === 'LABOUR' ? ACCOUNT.labour : ACCOUNT.materials), credit(t.fromCode)];
    case 'CONTRACTOR_PAYMENT': return [debit(ACCOUNT.labour), credit(t.fromCode)];
    case 'SUPPLIER_INVOICE': return [debit(ACCOUNT.materials), credit(ACCOUNT.suppliers)];
    case 'SUPPLIER_PAYMENT': return [debit(ACCOUNT.suppliers), credit(t.fromCode)];
    case 'ADMIN_EXPENSE': return [debit(t.categoryCode), credit(t.fromCode)];
    case 'BANK_FEE': return [debit(ACCOUNT.bankCharges), credit(t.fromCode)];
  }
}
