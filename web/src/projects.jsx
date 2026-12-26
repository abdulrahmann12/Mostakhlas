import { useState } from 'react';
import { ArchiveRestore, Lock, Pencil, Plus, Trash2 } from 'lucide-react';
import * as c from '../../shared/index.js';
import { useForms } from './forms.jsx';
import { TxTable } from './ledger.jsx';
import { ContractTable } from './people.jsx';
import { Bar, Empty, Figures, Menu, Num, Page, Pct, Section, Tabs, fmtDate, go, name, sum, today, useApp } from './ui.jsx';

const spent = (k) => (k.expected ? (k.cost / k.expected) * 100 : NaN);

export function ProjectTable({ list }) {
  const { s } = useApp();
  const f = useForms();
  return (
    <div className="scroll"><table>
      <thead><tr><th>المشروع</th><th className="wide">المصروف من المتوقع</th><th className="n opt">التكلفة</th><th className="n opt">رصيد العميل</th><th className="n">الربح حتى الآن</th><th className="act"><span className="sr">إجراءات</span></th></tr></thead>
      <tbody>{list.map((p) => { const k = c.projectCard(s, p); return (
        <tr key={p.id} className="click" onClick={() => go('project-' + p.id)}>
          <td><a className="cell" href={'#project-' + p.id}>{p.name}</a><small>{name(s.clients, p.clientId)}</small></td>
          <td><span className="meter"><Bar value={k.cost} max={k.expected} /><Pct v={spent(k)} /></span></td>
          <td className="n opt"><Num v={k.cost} /></td>
          <td className="n opt"><Num v={k.clientBalance} className={k.clientBalance < 0 ? 'neg' : ''} /></td>
          <td className="n strong"><Num v={k.profit} className={k.profit < 0 ? 'neg' : ''} /></td>
          <td className="act"><ProjectMenu p={p} f={f} /></td>
        </tr>); })}</tbody>
    </table></div>
  );
}
function ProjectMenu({ p, f, after }) {
  const { s } = useApp(), open = p.status === 'ACTIVE', used = c.usage(s, 'projects', p.id);
  return <Menu label={'إجراءات ' + p.name} items={[['تعديل', () => f.editEntity('projects', p), Pencil],
    open ? (used ? ['إقفال المشروع', () => f.removeEntity('projects', p), Lock] : ['حذف', () => f.removeEntity('projects', p, after), Trash2, true]) : ['فتح المشروع تاني', () => f.restore('projects', p), ArchiveRestore]]} />;
}
export function Projects() {
  const { s } = useApp();
  const f = useForms();
  const active = s.projects.filter((p) => p.status === 'ACTIVE'), closed = s.projects.filter((p) => p.status === 'CLOSED');
  const add = <button className="primary" onClick={() => f.editEntity('projects')}><Plus /> مشروع جديد</button>;
  return (
    <Page title="المشروعات" note="رصيد العميل بالسالب معناه إن عليه فلوس للشركة" action={add}>
      {active.length ? <ProjectTable list={active} /> : <Empty>مفيش مشروعات شغالة.</Empty>}
      {!!closed.length && <Section title="مشروعات مقفولة"><ProjectTable list={closed} /></Section>}
    </Page>
  );
}

export function Project({ arg }) {
  const { s, user, openTx, newTx } = useApp();
  const f = useForms();
  const [tab, setTab] = useState('items'), [item, setItem] = useState(null);
  const p = c.find(s.projects, arg);
  if (!p) return <Empty>المشروع مش موجود.</Empty>;
  const k = c.projectCard(s, p), engineer = user.role === 'ENGINEER', fixed = p.contractType === 'FIXED', open = p.status === 'ACTIVE';
  const rows = c.visible(c.movements(s)).filter((m) => m.projectId === p.id && (!engineer || !['CLIENT_RECEIPT', 'SUPPLIER_PAYMENT'].includes(m.type)) && (!item || (m.workItemId === item && m.type !== 'SUPPLIER_PAYMENT'))).reverse();
  const tabs = [['items', 'البنود'], !engineer && ['contracts', 'المقاولون'], ['moves', 'الحركات'], ['progress', 'الإنجاز'], fixed && !engineer && ['boq', 'المقايسة']].filter(Boolean);
  const canEdit = open && !engineer;
  return (
    <Page title={p.name} back={engineer ? ['home', 'مشروعاتي'] : ['projects', 'المشروعات']} note={[name(s.clients, p.clientId), p.location, c.CONTRACT_TYPES[p.contractType] + (fixed ? '' : ` ${p.rate}%`), p.vat && 'عليه ضريبة 14%'].filter(Boolean).join('، ')}
      action={!engineer && <div className="actions">{open ? <button className="primary" onClick={() => newTx({ projectId: p.id })}><Plus /> مصروف</button> : <span className="tag">مقفول</span>}<ProjectMenu p={p} f={f} after={() => go('projects')} /></div>}>
      {!engineer && <Figures items={fixed
        ? [['قيمة العقد', k.value], ['دفع العميل', k.paid, '', p.vat ? 'بدون الضريبة' : ''], ['باقي على العقد', k.remaining], ['التكلفة الفعلية', k.cost], ['الربح حتى الآن', k.profit, k.profit < 0 ? 'neg' : 'pos']]
        : [['دفع العميل', k.paid], ['التكلفة + الإشراف', k.revenue], [k.clientBalance < 0 ? 'مستحق على العميل' : 'باقي من رصيده', Math.abs(k.clientBalance), k.clientBalance < 0 ? 'neg' : ''], ['التكلفة الفعلية', k.cost], ['الربح حتى الآن', k.profit, 'pos']]} />}
      <div className="compare">
        <div><span>نسبة الإنجاز</span><Bar value={k.progress} max={100} /><Pct v={k.progress} /></div>
        <div><span>المصروف من المتوقع</span><Bar value={k.cost} max={k.expected} /><Pct v={spent(k)} /></div>
      </div>
      <Tabs label="أقسام المشروع" value={tab} onChange={(t) => { setTab(t); setItem(null); }} options={tabs} />

      {tab === 'items' && <Section title="المصروف مقابل المتوقع" aside={canEdit && <button onClick={() => f.editPart('budget', p)}><Plus /> بند متوقع</button>}>
        {k.items.length ? <><div className="scroll"><table>
          <thead><tr><th>البند</th><th className="n">خامات</th><th className="n">مصنعيات</th><th className="n">الإجمالي</th><th className="n opt">المتوقع</th><th className="n">الباقي</th>{canEdit && <th className="act"><span className="sr">إجراءات</span></th>}</tr></thead>
          <tbody>{k.items.map((i) => { const b = p.budget.find((x) => x.workItemId === i.id); return (
            <tr key={i.id} className="click" onClick={() => { setTab('moves'); setItem(i.id); }}>
              <td><button className="cell">{i.name}</button></td>
              <td className="n"><Num v={i.materials} /><small><Num v={i.expMaterials} /></small></td>
              <td className="n"><Num v={i.labour} /><small><Num v={i.expLabour} /></small></td>
              <td className="n strong"><Num v={i.actual} /></td><td className="n opt"><Num v={i.expected} /></td>
              <td className="n"><Num v={i.expected - i.actual} className={i.actual > i.expected ? 'neg' : ''} /></td>
              {canEdit && <td className="act"><Menu label={'إجراءات ' + i.name} items={b ? [['تعديل المتوقع', () => f.editPart('budget', p, b), Pencil], ['حذف المتوقع', () => f.removePart('budget', p, b), Trash2, true]] : [['تحديد المتوقع', () => f.editPart('budget', p, null, { workItemId: i.id }), Plus]]} /></td>}
            </tr>); })}</tbody>
          <tfoot><tr><td>الإجمالي</td><td className="n"><Num v={sum(k.items, (i) => i.materials)} /></td><td className="n"><Num v={sum(k.items, (i) => i.labour)} /></td><td className="n"><Num v={k.cost} /></td><td className="n opt"><Num v={k.expected} /></td><td className="n"><Num v={k.expected - k.cost} /></td>{canEdit && <td />}</tr></tfoot>
        </table></div><p className="muted note">الرقم الصغير هو المتوقع. اضغط على بند لعرض حركاته.</p></>
          : <Empty action={canEdit && <button className="primary" onClick={() => f.editPart('budget', p)}><Plus /> أول بند</button>}>حدد التكلفة المتوقعة لكل بند علشان النظام ينبهك قبل ما المصروف يعدّيها.</Empty>}
        {!engineer && <BudgetHistory p={p} />}
      </Section>}

      {tab === 'contracts' && <><Section title="عقود المقاولين" aside={canEdit && <button onClick={() => f.editContract(null, { projectId: p.id })}><Plus /> عقد مقاول</button>}>
        {k.contracts.length ? <ContractTable list={k.contracts} by="party" /> : <Empty>مفيش عقود مقاولين على المشروع.</Empty>}</Section>
        {!!k.payables.length && <Section title="مستحق للموردين"><ul className="rows">{k.payables.map((x) => <li key={x.party.id}><a href={'#party-' + x.party.id}><b>{x.party.name}</b><Num v={x.due} /></a></li>)}</ul></Section>}</>}

      {tab === 'moves' && <Section title={item ? `حركات بند ${name(s.workItems, item)}` : 'كل الحركات'} aside={item && <button className="quiet" onClick={() => setItem(null)}>كل البنود</button>}>
        {rows.length ? <TxTable rows={rows} openTx={openTx} /> : <Empty action={canEdit && <button className="primary" onClick={() => newTx({ projectId: p.id, workItemId: item || undefined })}><Plus /> أول مصروف</button>}>مفيش حركات لسه.</Empty>}</Section>}

      {tab === 'progress' && <Section title="سجل الإنجاز" aside={open && <button onClick={() => f.editPart('progress', p)}><Plus /> نسبة جديدة</button>}>
        {p.progress.length ? <ul className="rows">{[...p.progress].sort((a, b) => b.date.localeCompare(a.date)).map((x) => <li key={x.id}><div><span><b><Pct v={x.percent} /></b><small>{fmtDate(x.date)}، {name(s.users, x.by)}</small></span>
          {open && (!engineer || x.by === user.id) && <Menu items={[['تعديل', () => f.editPart('progress', p, x), Pencil], ['حذف', () => f.removePart('progress', p, x), Trash2, true]]} />}</div></li>)}</ul> : <Empty>لسه مفيش نسبة إنجاز مسجلة.</Empty>}</Section>}

      {tab === 'boq' && <Section title="المقايسة والملاحق" aside={canEdit && <button onClick={() => f.editPart('boq', p)}><Plus /> ملحق أو تعديل</button>}>
        <ul className="rows">{p.boq.map((b) => <li key={b.id}><div><span><b>{b.note}</b><small>{c.BOQ_KINDS[b.kind]}، {fmtDate(b.date)}</small></span><span className="end"><Num v={b.amount} className={b.amount < 0 ? 'neg' : ''} />{canEdit && <Menu items={[['تعديل', () => f.editPart('boq', p, b), Pencil], ['حذف', () => f.removePart('boq', p, b), Trash2, true]]} />}</span></div></li>)}
          <li><div><b>أتعاب الإشراف</b><span className="end"><Num v={p.fee} />{canEdit && <Menu items={[['تعديل', () => f.editEntity('projects', p), Pencil]]} />}</span></div></li>
          <li><div className="strong"><span>قيمة العقد</span><Num v={k.value} /></div></li></ul></Section>}
    </Page>
  );
}
function BudgetHistory({ p }) {
  const { s } = useApp();
  if (!p.budgetHistory.length) return null;
  const say = (x) => (x ? <>خامات <Num v={x.materials} />، مصنعيات <Num v={x.labour} /></> : 'مفيش');
  return <details className="history"><summary>سجل تعديلات المتوقع ({p.budgetHistory.length})</summary><ul className="log">{[...p.budgetHistory].reverse().map((h, i) => <li key={i}><p><b>{name(s.workItems, h.workItemId)}</b> {h.reason}</p><small>{fmtDate(h.at.slice(0, 10))}، {name(s.users, h.by)}</small><p className="muted">قبل: {say(h.from)}. بعد: {say(h.to)}</p></li>)}</ul></details>;
}

export function Engineer() {
  const { s, user } = useApp();
  const list = s.projects.filter((p) => user.projectIds?.includes(p.id) && p.status === 'ACTIVE');
  return <div className="narrow"><Page title="مشروعاتي" note="حدّث نسبة الإنجاز كل ما الشغل يتقدم">{list.length ? list.map((p) => <ProgressCard key={p.id} p={p} />) : <Empty>مفيش مشروعات متحددة ليك. كلم المالك يضيفك على مشروع.</Empty>}</Page></div>;
}
function ProgressCard({ p }) {
  const { run, say } = useApp();
  const now = c.progressOf(p), last = p.progress.map((x) => x.date).sort().at(-1);
  const [v, setV] = useState(now);
  return (
    <section className="progress">
      <div className="sec-head"><h2><a href={'#project-' + p.id}>{p.name}</a></h2><strong><Pct v={v} /></strong></div>
      <input id={'range-' + p.id} aria-label={`نسبة إنجاز ${p.name}`} type="range" min="0" max="100" value={v} onChange={(e) => setV(Number(e.target.value))} style={{ '--v': v + '%' }} />
      <div className="sec-head"><span className="muted">{last ? `آخر تحديث ${fmtDate(last)}` : 'لسه مفيش نسبة مسجلة'}</span>
        <button className="primary" disabled={v === now} onClick={async () => { try { await run('saveProgress', { projectId: p.id, values: { percent: v, date: today() } }); say('النسبة اتحفظت'); } catch (e) { say(e.message); } }}>حفظ النسبة</button></div>
    </section>
  );
}
