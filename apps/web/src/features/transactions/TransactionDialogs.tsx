import type { Transaction, TransactionInput, TransactionType } from '@mostakhlas/shared';
import { type ReactNode, createContext, use, useMemo, useState } from 'react';
import { TransactionDialog } from './TransactionDialog.tsx';
import { TransactionForm } from './TransactionForm.tsx';

export interface Preset { type?: TransactionType; copy?: Transaction; edit?: Transaction; /** Filled in before the person starts. */ values?: Partial<Pick<TransactionInput, 'projectId' | 'workItemId' | 'partyId' | 'amount'>> }
interface Dialogs { create: (preset?: Preset) => void; open: (id: number) => void }
const Context = createContext<Dialogs>({ create: () => {}, open: () => {} });
/** Opens the transaction form or details from any page. */
export const useTransactionDialogs = () => use(Context);

export function TransactionDialogs({ children }: { children: ReactNode }) {
  const [form, setForm] = useState<Preset | null>(null), [shown, setShown] = useState<number | null>(null);
  const value = useMemo<Dialogs>(() => ({ create: (preset = {}) => { setShown(null); setForm(preset); }, open: setShown }), []);
  return (
    <Context value={value}>
      {children}
      {form && <TransactionForm preset={form} onClose={() => setForm(null)} />}
      {shown !== null && <TransactionDialog key={shown} id={shown} onClose={() => setShown(null)} />}
    </Context>
  );
}
