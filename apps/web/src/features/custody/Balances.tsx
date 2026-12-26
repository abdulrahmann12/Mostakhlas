import type { CashAccount } from '@mostakhlas/shared';
import { useQuery } from '@tanstack/react-query';
import { Landmark, Vault, Wallet } from 'lucide-react';
import { Link } from 'react-router';
import { api } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { LoadError, Skeleton } from '../../shared/ui/feedback.tsx';
import { Money } from '../../shared/ui/Money.tsx';

export const useCashAccounts = () => useQuery({ queryKey: ['cash-accounts'], queryFn: () => api.get<CashAccount[]>('/cash-accounts/balances') });
const ICONS = { BANK: Landmark, MAIN_CASH: Vault, SUB_CUSTODY: Wallet };

/** One card for each account with money in it. A card opens its statement. */
export function Balances() {
  const { t, money } = useI18n(), { data, error, refetch } = useCashAccounts();
  if (!data) return error ? <LoadError error={error} retry={() => void refetch()} /> : <Skeleton rows={2} />;
  return (
    <div className="cards">
      {data.filter((a) => !a.archivedAt).map((a) => { const Icon = ICONS[a.type]; return (
        <Link key={a.id} className="card home-card" to={`/transactions?account=${a.id}`}><span className="tile"><Icon /></span><div><strong><Money value={a.balance} /></strong><span className="muted">{a.name}</span>{a.pending > 0 && <span className="sub">{t.custody.pending}: {money(a.pending)}</span>}</div></Link>); })}
    </div>
  );
}
