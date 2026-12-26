import { type Preview, transactionSchema } from '@mostakhlas/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { Money } from '../../shared/ui/Money.tsx';

/** Shows what saving would do, a moment after the form is complete. */
export function Effect({ values, editing }: { values: object; editing: number | null }) {
  const { t, date, money } = useI18n();
  const ready = transactionSchema.safeParse({ ...values, description: '', documentNo: '' }), wanted = ready.success ? JSON.stringify({ ...ready.data, editing }) : '';
  const [body, setBody] = useState('');
  useEffect(() => { const timer = setTimeout(() => setBody(wanted), 300); return () => clearTimeout(timer); }, [wanted]);
  const { data } = useQuery({ queryKey: ['preview', body], queryFn: () => api.post<Preview>('/transactions/preview', JSON.parse(body)), enabled: !!body, placeholderData: keepPreviousData, retry: false, gcTime: 0 });
  if (!data || !wanted) return null;
  return (
    <div className="effect" aria-live="polite">
      {data.accounts.map((a) => <p key={a.id}><span>{t.tx.after(a.name)}</span><Money value={a.after} /></p>)}
      {data.vat > 0 && <p><span>{t.tx.vat}</span><Money value={data.vat} /></p>}
      {data.warnings.map((w) => <p key={w.code} className="warn"><TriangleAlert /><span>{w.code === 'overpaid' || w.code === 'over_budget' ? t.tx[w.code](money(w.amount!)) : t.tx[w.code]}{w.transaction && ` (#${w.transaction.id} · ${date(w.transaction.date)})`}</span></p>)}
    </div>
  );
}
