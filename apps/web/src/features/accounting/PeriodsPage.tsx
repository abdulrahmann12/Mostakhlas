import { type ClosingPreview, type Periods, type Quarter, reopenSchema } from '@mostakhlas/shared';
import { useQuery } from '@tanstack/react-query';
import { CircleCheck, Lock, LockOpen, TriangleAlert } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { useSession } from '../../shared/session.tsx';
import { ConfirmDialog } from '../../shared/ui/Dialog.tsx';
import { TextField } from '../../shared/ui/fields.tsx';
import { Loaded } from '../../shared/ui/Loaded.tsx';
import { Money } from '../../shared/ui/Money.tsx';
import { DataTable, PageHead } from '../../shared/ui/page.tsx';
import { useForm } from '../../shared/useForm.ts';
import { useSaved } from '../../shared/useSaved.ts';
import { RecordDialog } from '../records/RecordDialog.tsx';
import './accounting.css';

export function PeriodsPage() {
  const { t, date } = useI18n(), a = t.accounting, { can } = useSession(), saved = useSaved(), [reopening, setReopening] = useState<Quarter | null>(null);
  const query = useQuery({ queryKey: ['accounting', 'periods'], queryFn: () => api.get<Periods>('/accounting/periods') });
  return (
    <>
      <PageHead title={t.modules.periods} about={t.about.periods} />
      <Loaded query={query}>{({ next, closed }) => (
        <div className="stack">
          <NextQuarter key={`${next.year}/${next.quarter}/${next.total}`} next={next} />
          <section className="card"><div className="bar"><h2>{a.closedTitle}</h2></div>
            {closed.length ? <ul className="rows">{closed.map((q, i) => <li key={q.from}><span><strong>{a.quarter(q.quarter, q.year)}</strong><span className="sub">{a.closedBy(q.closedBy, date(q.closedAt))}</span></span>{i === 0 && can('periods.edit') ? <button onClick={() => setReopening(q)}><LockOpen />{a.reopen}</button> : <span className="badge">{a.closed}</span>}</li>)}</ul> : <p className="muted quiet">{a.noClosed}</p>}
          </section>
        </div>)}</Loaded>
      {reopening && <ReopenForm quarter={reopening} onClose={() => setReopening(null)} onDone={() => { setReopening(null); saved(a.reopened); }} />}
    </>
  );
}
/** What to check, what will be posted, and the button. Nothing is posted before the numbers are on the screen. */
function NextQuarter({ next: q }: { next: ClosingPreview }) {
  const { t, date } = useI18n(), a = t.accounting, { can } = useSession(), saved = useSaved(), name = a.quarter(q.quarter, q.year), [confirming, setConfirming] = useState(false), [checked, setChecked] = useState(false);
  const old = q.projects.filter((p) => p.checks.includes('startedBefore')), ready = q.ended && !q.drafts && (!old.length || checked);
  const check = (ok: boolean, text: string, stop = false, link?: ReactNode) => <li className={ok ? 'ok' : stop ? 'stop' : 'warn'}>{ok ? <CircleCheck /> : <TriangleAlert />}<span>{text}</span>{link}</li>;
  return (
    <section className="card">
      <div className="bar"><div><h2>{name}</h2><p className="muted">{t.report.between(date(q.from), date(q.to))}</p></div>{can('periods.approve') && <button className="primary" disabled={!ready} onClick={() => setConfirming(true)}><Lock />{a.close}</button>}</div>
      <ul className="checklist" aria-label={a.before}>
        {check(q.ended, q.ended ? a.checks.ended : a.checks.notEnded(date(q.to)), true)}
        {check(!q.drafts, q.drafts ? a.checks.drafts(q.drafts) : a.checks.noDrafts, true, q.drafts > 0 && can('cashAccounts.view') && <Link className="link" to="/custody">{a.checks.see}</Link>)}
        {check(!q.alerts, q.alerts ? a.checks.alerts(q.alerts) : a.checks.noAlerts, false, q.alerts > 0 && can('alerts.view') && <Link className="link" to="/alerts">{a.checks.see}</Link>)}
      </ul>
      <div className="bar"><div><h2>{a.revenue}</h2><p className="muted">{a.revenueNote}</p></div></div>
      {q.projects.length ? <DataTable rows={q.projects} totals={{ name: t.project.total, amount: <Money value={q.total} /> }} columns={[
        { key: 'name', label: a.project, cell: (p) => <>{can('projects.view') ? <Link className="link" to={`/projects/${p.id}`}>{p.name}</Link> : p.name}{p.checks.map((c) => <span className="sub warn-text" key={c}>{a.projectChecks[c]}</span>)}</> },
        { key: 'type', label: t.fields.contractType, cell: (p) => t.contractTypes[p.contractType] }, { key: 'progress', label: t.project.progress, number: true, cell: (p) => (p.contractType === 'FIXED' ? <bdi>{p.progress}%</bdi> : '–') },
        { key: 'revenue', label: a.toDate, number: true, cell: (p) => <Money value={p.revenue} /> }, { key: 'posted', label: a.posted, number: true, cell: (p) => <Money value={p.posted} /> }, { key: 'amount', label: a.toPost, number: true, cell: (p) => <strong><Money value={p.amount} /></strong> },
      ]} /> : <p className="muted quiet">{a.noRevenue}</p>}
      {old.length > 0 && <div className="caution"><strong>{a.oldTitle}</strong><p>{a.oldNote}</p>{can('periods.approve') && <label className="row"><input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />{a.oldConfirm}</label>}</div>}
      {q.yearProfit !== null && <dl className="figures"><div><dt>{a.yearProfit}</dt><dd><Money value={q.yearProfit} /><small>{a.yearNote}</small></dd></div></dl>}
      {confirming && <ConfirmDialog title={a.closeTitle(name)} note={[a.closeNote, q.yearProfit !== null && a.closeYear].filter(Boolean).join(' ')} action={a.close} onClose={() => setConfirming(false)} onConfirm={async () => { await api.post('/accounting/periods/close', { year: q.year, quarter: q.quarter, total: q.total, oldProjects: checked }); setConfirming(false); saved(a.done); }} />}
    </section>
  );
}
function ReopenForm({ quarter: { year, quarter }, onDone, onClose }: { quarter: Quarter; onDone: () => void; onClose: () => void }) {
  const { t } = useI18n(), a = t.accounting, f = useForm(reopenSchema, { year, quarter, reason: '' }, async (v) => { await api.post('/accounting/periods/reopen', v); onDone(); });
  return <RecordDialog title={a.reopenTitle(a.quarter(quarter, year))} state={f} onClose={onClose}><p className="muted">{a.reopenNote}</p><TextField {...f.field('reason')} label={t.fields.reason} autoFocus /></RecordDialog>;
}
