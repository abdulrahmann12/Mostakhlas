import { type Alert, type AlertLimits, type AlertList, alertLimitsSchema, dismissSchema } from '@mostakhlas/shared';
import { useQuery } from '@tanstack/react-query';
import { CircleCheck, SlidersHorizontal, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { useSession } from '../../shared/session.tsx';
import { Empty } from '../../shared/ui/feedback.tsx';
import { TextField } from '../../shared/ui/fields.tsx';
import { Loaded } from '../../shared/ui/Loaded.tsx';
import { NumberField } from '../../shared/ui/MoneyField.tsx';
import { PageHead } from '../../shared/ui/page.tsx';
import { useForm } from '../../shared/useForm.ts';
import { useSaved } from '../../shared/useSaved.ts';
import { RecordDialog } from '../records/RecordDialog.tsx';
import { useTransactionDialogs } from '../transactions/TransactionDialogs.tsx';

export const useAlerts = () => useQuery({ queryKey: ['alerts'], queryFn: () => api.get<AlertList>('/alerts') });

function useAlertText() {
  const { t, pick, money } = useI18n();
  return (a: Alert) => {
    const name = pick(a.name, a.nameEn ?? null);
    return { title: t.alerts.titles[a.kind](name), detail: t.alerts.details[a.kind]({ name, project: a.project ?? '', amount: money(a.amount ?? 0), other: money(a.other ?? 0), days: a.other ?? 0, percent: a.amount ?? 0 }) };
  };
}
export function AlertItems({ items, onDismiss }: { items: Alert[]; onDismiss?: (alert: Alert) => void }) {
  const { t } = useI18n(), text = useAlertText(), { open } = useTransactionDialogs(), navigate = useNavigate();
  const go = ({ link }: Alert) => (link.to === 'transaction' ? open(link.id) : void navigate({ account: `/transactions?account=${link.id}`, contract: `/contracts/${link.id}`, project: `/projects/${link.id}` }[link.to]));
  return (
    <ul className="rows alert-list">{items.map((a) => { const { title, detail } = text(a); return (
      <li key={a.key}><span className="tile"><TriangleAlert /></span><div className="text"><button className="name-button" onClick={() => go(a)}><span>{title}</span></button><span className="sub">{detail}</span></div>{onDismiss && <button aria-label={`${t.alerts.dismiss}: ${title}`} onClick={() => onDismiss(a)}>{t.alerts.dismiss}</button>}</li>); })}</ul>
  );
}
export function AlertsPage() {
  const { t, dateTime } = useI18n(), { can } = useSession(), query = useAlerts(), text = useAlertText(), saved = useSaved(), [dismissing, setDismissing] = useState<Alert | null>(null), [limits, setLimits] = useState(false);
  return (
    <>
      <PageHead title={t.modules.alerts} about={t.about.alerts}>{can('alerts.edit') && query.data && <button onClick={() => setLimits(true)}><SlidersHorizontal />{t.alerts.limits}</button>}</PageHead>
      <Loaded query={query}>{(data) => (
        <>
          <section className="card">{data.items.length ? <AlertItems items={data.items} onDismiss={can('alerts.edit') ? setDismissing : undefined} /> : <Empty icon={CircleCheck} text={t.alerts.none} />}</section>
          {data.dismissed.length > 0 && <details className="section"><summary className="link">{t.alerts.hidden} ({data.dismissed.length})</summary><ul className="rows card" style={{ marginTop: 12 }}>{data.dismissed.map((d) => <li key={d.key}><span>{d.reason}</span><small>{d.userName} · {dateTime(d.at)}</small></li>)}</ul></details>}
          {limits && <LimitsForm limits={data.limits} onClose={() => setLimits(false)} onDone={() => { setLimits(false); saved(); }} />}
        </>
      )}</Loaded>
      {dismissing && <DismissForm alert={dismissing} title={text(dismissing).title} onClose={() => setDismissing(null)} onDone={() => { setDismissing(null); saved(t.alerts.dismissed); }} />}
    </>
  );
}
/** On the home page: the first few, and a way to the rest. */
export function AlertsSummary() {
  const { t } = useI18n(), { data } = useAlerts();
  if (!data?.items.length) return null;
  return <section className="section"><header><h2>{t.modules.alerts} ({data.items.length})</h2><Link className="link" to="/alerts">{t.home.seeAll}</Link></header><div className="card"><AlertItems items={data.items.slice(0, 4)} /></div></section>;
}
function DismissForm({ alert, title, onDone, onClose }: { alert: Alert; title: string; onDone: () => void; onClose: () => void }) {
  const { t } = useI18n(), f = useForm(dismissSchema, { key: alert.key, reason: '' }, async (v) => { await api.post('/alerts/dismiss', v); onDone(); });
  return <RecordDialog title={t.alerts.dismissTitle} state={f} onClose={onClose}><p>{title}</p><TextField {...f.field('reason')} label={t.fields.reason} hint={t.alerts.dismissNote} autoFocus /></RecordDialog>;
}
const LIMITS = ['duplicateDays', 'custodyDays', 'budgetPercent', 'progressGap', 'unusualTimes'] as const;
function LimitsForm({ limits: { version, ...limits }, onDone, onClose }: { limits: AlertLimits; onDone: () => void; onClose: () => void }) {
  const { t } = useI18n(), f = useForm(alertLimitsSchema, limits as Record<(typeof LIMITS)[number], number | null>, async (v) => { await api.put('/alerts/limits', { ...v, version }); onDone(); });
  return <RecordDialog title={t.alerts.limits} state={f} onClose={onClose}>{LIMITS.map((key) => <NumberField key={key} {...f.field(key)} label={t.fields[key]} hint={t.alerts.limitHints[key]} decimals={0} />)}</RecordDialog>;
}
