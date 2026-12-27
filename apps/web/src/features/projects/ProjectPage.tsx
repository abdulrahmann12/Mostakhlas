import type { BudgetChange, CostItem, ProgressEntry, ProjectCard, ProjectFigures } from '@mostakhlas/shared';
import { useQuery } from '@tanstack/react-query';
import { FileSignature, FileSpreadsheet, Info, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Link, useParams } from 'react-router';
import { api } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { useSession } from '../../shared/session.tsx';
import { ConfirmDialog } from '../../shared/ui/Dialog.tsx';
import { Empty } from '../../shared/ui/feedback.tsx';
import { Loaded } from '../../shared/ui/Loaded.tsx';
import { Meter } from '../../shared/ui/Meter.tsx';
import { Money } from '../../shared/ui/Money.tsx';
import { DataTable, PageHead, Tabs, useListState } from '../../shared/ui/page.tsx';
import { useSaved } from '../../shared/useSaved.ts';
import { ContractForm } from '../contracts/ContractForm.tsx';
import { ContractTable } from '../contracts/ContractTable.tsx';
import { readyLink } from '../reports/links.ts';
import { useTransactionDialogs } from '../transactions/TransactionDialogs.tsx';
import { BoqForm, BudgetForm, EngineersForm, ProgressForm } from './forms.tsx';
import { ProjectForm } from './ProjectsPage.tsx';

/** What is open on top of the page. */
type Show = (dialog: (close: () => void) => ReactNode) => void;
type Section = 'costs' | 'value' | 'progress' | 'contracts';
const spent = (p: { cost: number; expected: number }) => (p.cost / p.expected) * 100;

export function ProjectPage() {
  const id = Number(useParams().id), query = useQuery({ queryKey: ['/projects', id], queryFn: () => api.get<ProjectCard>(`/projects/${id}/card`) });
  return <Loaded query={query}>{(card) => <Card key={id} card={card} />}</Loaded>;
}

function Card({ card }: { card: ProjectCard }) {
  const { t } = useI18n(), p = t.project, { can } = useSession(), { create } = useTransactionDialogs(), list = useListState(), saved = useSaved(), [dialog, setDialog] = useState<ReactNode>(null);
  const { office } = card, show: Show = (make) => setDialog(make(() => setDialog(null)));
  const done = () => { setDialog(null); saved(); };
  const sections: Section[] = office ? (office.figures.contractType === 'FIXED' ? ['costs', 'value', 'progress', 'contracts'] : ['costs', 'progress', 'contracts']) : ['costs', 'progress'];
  const section = sections.find((s) => s === list.get('tab')) ?? 'costs', f = office?.figures;
  const about = [card.clientName, card.location, f && `${t.contractTypes[f.contractType]}${f.contractType === 'PERCENTAGE' ? ` ${f.supervisionRate}%` : ''}`, f?.vatEnabled && p.vat].filter(Boolean).join(' · ');
  const editProject = () => f && show((close) => <ProjectForm row={{ ...f, archivedAt: null }} onClose={close} onDone={done} />);
  return (
    <>
      <PageHead title={card.name} about={about} back={office ? { to: '/projects', label: t.modules.projects } : { to: '/my-projects', label: t.modules.ownProjects }}>
        {card.closed && <span className="badge CANCELLED">{p.closed}</span>}
        {can('transactions.view') && <Link className="button" to={`/transactions?project=${card.id}`}>{p.all}</Link>}
        {!card.closed && can('transactions.create') && <button className="primary" onClick={() => create({ values: { projectId: card.id } })}><Plus />{t.tx.addExpense}</button>}
        {!office && card.can.progress && <button className="primary" onClick={() => show((close) => <ProgressForm projectId={card.id} row={null} onClose={close} onDone={done} />)}><Plus />{p.addProgress}</button>}
      </PageHead>
      <div className="stack">
        {f && f.contractType === 'FIXED' && f.value === null && <p className="notice"><Info />{p.noValue}</p>}
        {f && <OpeningNotice projects={[f]} />}
        <section className="card">
          {f && <Figures card={card} />}
          <dl className="bars"><div><dt>{p.progress}</dt><dd><Meter value={card.progress} label={p.progress} /></dd></div>{card.expected > 0 && <div><dt>{p.spent}</dt><dd><Meter value={spent(card)} label={p.spent} /></dd></div>}</dl>
        </section>
      </div>
      <div className="sections"><Tabs label={card.name} value={section} options={sections.map((value) => ({ value, label: p.tabs[value] }))} onChange={(tab) => list.set({ tab: tab === 'costs' ? '' : tab })} /></div>
      {section === 'costs' && <Costs card={card} show={show} done={done} />}
      {section === 'value' && <Value card={card} show={show} done={done} editProject={editProject} />}
      {section === 'progress' && <Progress card={card} show={show} done={done} />}
      {section === 'contracts' && <Contracts card={card} show={show} done={done} />}
      {office && section === 'costs' && <Team card={card} show={show} done={done} />}
      {dialog}
    </>
  );
}
/** A balance from before 2026 is not part of the other numbers, so the page says so. */
export function OpeningNotice({ projects }: { projects: ProjectFigures[] }) {
  const { t, money } = useI18n();
  return <>{projects.filter((x) => x.opening !== 0).map((x) => <p key={x.id} className="notice"><Info /><span>{projects.length > 1 && <strong>{x.name}: </strong>}{t.project.opening(money(x.opening))}</span></p>)}</>;
}
function Figures({ card }: { card: ProjectCard }) {
  const { t } = useI18n(), p = t.project, f = card.office!.figures, fixed = f.contractType === 'FIXED';
  const figure = (label: string, value: number | null, note?: string, bad = false) => <div key={label}><dt>{label}</dt><dd className={bad ? 'negative' : undefined}>{value === null ? '–' : <Money value={value} />}{note && <small>{note}</small>}</dd></div>;
  const balance = f.clientBalance ?? 0, noVat = f.vatEnabled ? p.noVat : undefined;
  return (
    <dl className="figures">
      {fixed ? figure(p.value, f.value) : figure(p.costPlus, f.revenue)}
      {figure(p.paid, f.paid, noVat)}
      {fixed ? figure(p.remaining, f.remaining) : figure(balance < 0 ? p.owes : p.held, Math.abs(balance), undefined, balance < 0)}
      {figure(p.cost, f.cost)}
      {figure(p.profit, f.profit)}
    </dl>
  );
}

interface PartProps { card: ProjectCard; show: Show; done: () => void }

function Costs({ card, show, done }: PartProps) {
  const { t, pick, money } = useI18n(), p = t.project, { can } = useSession(), drill = can('transactions.view');
  const sum = (key: keyof CostItem) => card.items.reduce((total, i) => total + (i[key] as number), 0), rows = card.items.map((i) => ({ ...i, id: i.workItemId, actual: i.materials + i.labour, expected: i.expectedMaterials + i.expectedLabour }));
  const edit = (row: CostItem | null) => show((close) => <BudgetForm projectId={card.id} row={row} onClose={close} onDone={done} />);
  const remove = (row: CostItem) => show((close) => <ConfirmDialog danger title={p.removeBudget} note={p.removeBudgetNote} action={t.common.delete} onClose={close} onConfirm={async () => { await api.delete(`/projects/${card.id}/budget/${row.budgetId}`); done(); }} />);
  const cost = (value: number, item: number, kind = '') => (drill && value ? <Link className="number-link" to={`/transactions?project=${card.id}&item=${item}${kind && `&cost=${kind}`}`}><Money value={value} /></Link> : <Money value={value} />);
  const pair = (value: number, expected: number, item: number, kind: string) => <>{cost(value, item, kind)}{expected > 0 && <span className="sub">{p.of(money(expected))}</span>}</>;
  return (
    <section className="card">
      <div className="bar"><h2>{p.tabs.costs}</h2><div className="row">{card.office && can('reports.view') && rows.length > 0 && <Link className="button" to={readyLink('budget', [{ field: 'project', values: [card.id] }])}><FileSpreadsheet />{t.report.report}</Link>}{card.can.edit && <button onClick={() => edit(null)}><Plus />{p.setBudget}</button>}</div></div>
      {!rows.length ? <Empty text={p.noItems} /> : (
        <>
          <DataTable rows={rows} over={(r) => r.expected > 0 && r.actual > r.expected} columns={[
            { key: 'item', label: p.item, cell: (r) => <strong>{pick(r.name, r.nameEn)}</strong> },
            { key: 'materials', label: p.materials, number: true, cell: (r) => pair(r.materials, r.expectedMaterials, r.id, 'MATERIALS') },
            { key: 'labour', label: p.labour, number: true, cell: (r) => pair(r.labour, r.expectedLabour, r.id, 'LABOUR') },
            { key: 'actual', label: p.actual, number: true, cell: (r) => <strong>{cost(r.actual, r.id)}</strong> },
            { key: 'expected', label: p.expected, number: true, cell: (r) => (r.expected ? <Money value={r.expected} /> : '–') },
            { key: 'left', label: p.left, number: true, cell: (r) => (r.expected ? <Money value={r.expected - r.actual} /> : '–') },
          ]} totals={rows.length > 1 ? { item: p.total, materials: <Money value={sum('materials')} />, labour: <Money value={sum('labour')} />, actual: <Money value={card.cost} />, expected: card.expected > 0 && <Money value={card.expected} />, left: card.expected > 0 && <Money value={card.expected - card.cost} /> } : undefined}
          actions={card.can.edit ? (r) => { const name = pick(r.name, r.nameEn); return <><button className="icon" aria-label={`${p.editBudget}: ${name}`} title={p.editBudget} onClick={() => edit(r)}><Pencil /></button>{r.budgetId && <button className="icon" aria-label={`${t.common.delete}: ${name}`} title={t.common.delete} onClick={() => remove(r)}><Trash2 /></button>}</>; } : undefined} />
          {drill && <p className="note">{p.drill}</p>}
        </>
      )}
      {card.office && <History projectId={card.id} />}
    </section>
  );
}
function History({ projectId }: { projectId: number }) {
  const { t, pick, money, dateTime } = useI18n(), p = t.project;
  const { data } = useQuery({ queryKey: ['/projects', projectId, 'budget-history'], queryFn: () => api.get<BudgetChange[]>(`/projects/${projectId}/budget-history`) });
  if (!data?.length) return null;
  const words = (c: BudgetChange['before']) => (c ? p.historyLine(money(c.materials), money(c.labour)) : p.nothing);
  return (
    <details className="note"><summary className="link">{p.history} ({data.length})</summary>
      <ul className="rows">{data.map((h) => <li key={h.id}><div><strong>{pick(h.workItemName, h.workItemNameEn)}</strong>{h.reason && `: ${h.reason}`}<span className="sub">{p.before}: {words(h.before)} · {p.after}: {words(h.after)}</span></div><small>{h.userName} · {dateTime(h.at)}</small></li>)}</ul>
    </details>
  );
}

function Value({ card, show, done, editProject }: PartProps & { editProject: () => void }) {
  const { t, date } = useI18n(), p = t.project, { boq, figures: f } = card.office!, first = !boq.length;
  const edit = (row: (typeof boq)[number] | null) => show((close) => <BoqForm projectId={card.id} row={row} first={first} onClose={close} onDone={done} />);
  const remove = (id: number) => show((close) => <ConfirmDialog danger title={p.removeBoq} note={p.removeBoqNote} action={t.common.delete} onClose={close} onConfirm={async () => { await api.delete(`/projects/${card.id}/boq/${id}`); done(); }} />);
  const add = card.can.edit && <button className={first ? 'primary' : undefined} onClick={() => edit(null)}><Plus />{first ? p.firstBoq : p.addBoq}</button>;
  return (
    <section className="card">
      <div className="bar"><h2>{p.tabs.value}</h2>{!first && add}</div>
      {first ? <Empty icon={FileSignature} text={p.noBoq}>{add}</Empty> : (
        <ul className="rows">
          {boq.map((b) => <li key={b.id}><div>{b.note || t.boqKinds[b.kind]}<span className="sub">{[b.note && t.boqKinds[b.kind], date(b.date)].filter(Boolean).join(' · ')}</span></div><div className="row"><Money value={b.amount} />{card.can.edit && <><button className="icon" aria-label={`${t.common.edit}: ${b.note || t.boqKinds[b.kind]}`} onClick={() => edit(b)}><Pencil /></button><button className="icon" aria-label={`${t.common.delete}: ${b.note || t.boqKinds[b.kind]}`} onClick={() => remove(b.id)}><Trash2 /></button></>}</div></li>)}
          <li><span>{p.fee}</span><div className="row"><Money value={f.supervisionFee} />{card.can.edit && <button className="icon" aria-label={`${t.common.edit}: ${p.fee}`} onClick={editProject}><Pencil /></button>}</div></li>
          <li className="strong"><span>{p.value}</span><Money value={f.value!} /></li>
        </ul>
      )}
    </section>
  );
}
function Progress({ card, show, done }: PartProps) {
  const { t, date } = useI18n(), p = t.project;
  const edit = (row: ProgressEntry | null) => show((close) => <ProgressForm projectId={card.id} row={row} onClose={close} onDone={done} />);
  const remove = (id: number) => show((close) => <ConfirmDialog danger title={p.removeProgress} note={p.removeProgressNote} action={t.common.delete} onClose={close} onConfirm={async () => { await api.delete(`/projects/${card.id}/progress/${id}`); done(); }} />);
  return (
    <section className="card">
      <div className="bar"><h2>{p.tabs.progress}</h2>{card.can.progress && <button onClick={() => edit(null)}><Plus />{p.addProgress}</button>}</div>
      {!card.progressEntries.length ? <Empty text={p.noProgress} /> : <ul className="rows">{card.progressEntries.map((e) => <li key={e.id}><div><Meter value={e.percent} label={date(e.date)} /><span className="sub">{date(e.date)} · {e.byName}</span></div>{e.canEdit && <div className="row"><button className="icon" aria-label={`${t.common.edit}: ${e.percent}%`} onClick={() => edit(e)}><Pencil /></button><button className="icon" aria-label={`${t.common.delete}: ${e.percent}%`} onClick={() => remove(e.id)}><Trash2 /></button></div>}</li>)}</ul>}
    </section>
  );
}
function Contracts({ card, show, done }: PartProps) {
  const { t } = useI18n(), { can } = useSession(), { contracts, suppliers } = card.office!, owed = suppliers.filter((s) => s.due !== 0);
  const add = !card.closed && can('contracts.create') && <button onClick={() => show((close) => <ContractForm contract={null} projectId={card.id} onClose={close} onDone={done} />)}><Plus />{t.addNew.contracts}</button>;
  return (
    <div className="stack">
      {contracts && <section className="card"><div className="bar"><h2>{t.modules.contracts}</h2>{add}</div>{contracts.length ? <ContractTable rows={contracts} by="party" /> : <Empty text={t.contract.noneFound} />}</section>}
      {(owed.length > 0 || !contracts) && <section className="card"><div className="bar"><h2>{t.project.suppliers}</h2></div>{owed.length ? <ul className="rows">{owed.map((s) => <li key={s.partyId}>{can('parties.view') ? <Link className="link" to={`/parties/${s.partyId}`}>{s.partyName}</Link> : s.partyName}<Money value={s.due} /></li>)}</ul> : <Empty text={t.tx.empty} />}</section>}
    </div>
  );
}
function Team({ card, show, done }: PartProps) {
  const { t } = useI18n(), p = t.project, { engineers } = card.office!;
  return (
    <section className="section card">
      <div className="bar"><div><h2>{p.team}</h2><p className="muted">{engineers.length ? engineers.map((e) => e.name).join('، ') : p.noTeam}</p></div>{card.can.edit && <button onClick={() => show((close) => <EngineersForm projectId={card.id} chosen={engineers} onClose={close} onDone={done} />)}><Users />{p.editTeam}</button>}</div>
    </section>
  );
}
