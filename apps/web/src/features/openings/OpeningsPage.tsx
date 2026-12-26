import { OPENING_KINDS, type Opening, openingSchema } from '@mostakhlas/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { useSession } from '../../shared/session.tsx';
import { LoadError, Skeleton, useToast } from '../../shared/ui/feedback.tsx';
import { Money } from '../../shared/ui/Money.tsx';
import { MoneyField } from '../../shared/ui/MoneyField.tsx';
import { PageHead } from '../../shared/ui/page.tsx';
import { useForm } from '../../shared/useForm.ts';
import { RecordDialog } from '../records/RecordDialog.tsx';
import './openings.css';

const OWED = new Set(['SUPPLIER', 'VAT']);

export function OpeningsPage() {
  const { t } = useI18n(), { can } = useSession(), client = useQueryClient(), toast = useToast(), [editing, setEditing] = useState<Opening | null>(null);
  const { data, error, refetch } = useQuery({ queryKey: ['openings'], queryFn: () => api.get<Opening[]>('/openings') });
  const nameOf = (o: Opening) => o.name ?? t.openings.kinds[o.kind];
  if (!data) return error ? <LoadError error={error} retry={() => void refetch()} /> : <Skeleton />;
  const capital = data.reduce((sum, o) => sum + (OWED.has(o.kind) ? -o.amount : o.amount), 0);
  return (
    <>
      <PageHead title={t.modules.openings} about={t.about.openings} />
      <div className="openings">
        {OPENING_KINDS.map((kind) => { const rows = data.filter((o) => o.kind === kind); return rows.length > 0 && (
          <section key={kind} className="card"><header><h2>{t.openings.kinds[kind]}</h2><p className="muted">{t.openings.hints[kind]}</p></header>
            <ul>{rows.map((o) => <li key={o.targetId}><span>{nameOf(o)}{o.detail && <span className="sub">{o.detail}</span>}</span><Money value={o.amount} />{can('openings.edit') && <button aria-label={`${t.common.edit}: ${nameOf(o)}`} onClick={() => setEditing(o)}>{t.common.edit}</button>}</li>)}</ul>
          </section>); })}
        <section className="card"><header><h2>{t.openings.capital}</h2><p className="muted">{t.openings.capitalNote}</p></header><ul><li><strong className="big"><Money value={capital} /></strong></li></ul></section>
      </div>
      {editing && <OpeningForm opening={editing} name={nameOf(editing)} onClose={() => setEditing(null)} onDone={() => { setEditing(null); void client.invalidateQueries(); toast(t.common.saved); }} />}
    </>
  );
}
function OpeningForm({ opening, name, onDone, onClose }: { opening: Opening; name: string; onDone: () => void; onClose: () => void }) {
  const { t } = useI18n();
  const f = useForm(openingSchema, { kind: opening.kind, targetId: opening.targetId, amount: opening.amount as number | null, was: opening.amount }, async (v) => { await api.put('/openings', v); onDone(); });
  return <RecordDialog title={name} state={f} onClose={onClose}><MoneyField {...f.field('amount')} label={t.fields.amount} hint={t.openings.hints[opening.kind]} signed large autoFocus unit={t.tx.currency} /></RecordDialog>;
}
