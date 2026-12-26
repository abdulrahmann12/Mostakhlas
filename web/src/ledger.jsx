import { useState } from 'react';
import { Copy, Pencil, Search, Trash2, X } from 'lucide-react';
import * as c from '../../shared/index.js';
import TxForm, { fromTx } from './TxForm.jsx';
import { Confirm, Empty, Figures, Num, Page, Sheet, Tabs, fmtDate, fmtDay, fmtMonthYear, go, monthEnd, name, norm, sum, today, txTitle, useApp, where } from './ui.jsx';

export function Ledger({ arg }) {
  const { s, openTx } = useApp();
  const account = c.find(s.accounts, arg);
  const last = s.transactions.map((t) => t.date).sort().at(-1)?.slice(0, 7) || today().slice(0, 7);
  const [month, setMonth] = useState(last), [project, setProject] = useState('all'), [type, setType] = useState('all'), [q, setQ] = useState('');
  const from = month === 'all' ? '2026-01-01' : month + '-01', to = month === 'all' ? '9999-12-31' : monthEnd(month);
  const months = [...new Set(s.transactions.map((t) => t.date.slice(0, 7)))].sort().reverse();
  const st = account && c.statement(s, account.id, from, to);
  const filtered = project !== 'all' || type !== 'all' || q.trim();
  const match = (m) => (project === 'all' || m.projectId === project) && (type === 'all' || m.type === type) && (!q.trim() || norm(`${m.description} ${m.documentNo} ${where(s, m)} ${c.TYPES[m.type].label} ${m.amount / 100}`).includes(norm(q.trim()).replace(/,/g, '')));
  const all = c.visible(account ? st.rows : c.movements(s, to).filter((m) => m.date >= from));
  const rows = all.filter(match).reverse();
  const accounts = s.accounts.filter((a) => !a.archived || a.id === arg);
  return (
    <Page title="الحركات">
      <Tabs label="الحساب" value={account ? arg : 'all'} onChange={(v) => go(v === 'all' ? 'ledger' : 'ledger-' + v)} options={[['all', 'الكل'], ...accounts.map((a) => [a.id, a.name])]} />
      <div className="filters">
        <label className="search"><Search aria-hidden="true" /><input id="search" type="search" aria-label="بحث" placeholder="بيان أو مستند أو مبلغ" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <select id="month" aria-label="الشهر" value={month} onChange={(e) => setMonth(e.target.value)}><option value="all">كل الشهور</option>{months.map((m) => <option key={m} value={m}>{fmtMonthYear(m)}</option>)}</select>
        <select id="fproject" aria-label="المشروع" value={project} onChange={(e) => setProject(e.target.value)}><option value="all">كل المشروعات</option>{s.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <select id="ftype" aria-label="النوع" value={type} onChange={(e) => setType(e.target.value)}><option value="all">كل الأنواع</option>{Object.entries(c.TYPES).map(([id, t]) => <option key={id} value={id}>{t.label}</option>)}</select>
      </div>
      {filtered
        ? <div className="found"><span>{rows.length} حركة، إجمالي <Num v={sum(rows, (m) => m.sign * m.amount)} className="strong" /></span><button className="quiet" onClick={() => { setQ(''); setProject('all'); setType('all'); }}><X /> مسح الفلاتر</button></div>
        : account && <Figures items={[['رصيد أول المدة', st.opening], ['إيداعات', sum(all, (r) => r.in)], ['مصروفات', sum(all, (r) => r.out)], ['الرصيد', st.closing, st.closing < 0 ? 'neg' : '']]} />}
      {rows.length ? <TxTable rows={rows} account={account} openTx={openTx} /> : <Empty>مفيش حركات بالاختيارات دي.</Empty>}
    </Page>
  );
}

export function TxTable({ rows, account, openTx }) {
  const { s } = useApp();
  return (
    <div className="scroll"><table className="tx">
      <thead><tr><th>التاريخ</th><th>البيان</th><th className="opt">المستند</th>{account ? <><th className="n">إيداع</th><th className="n">مصروف</th><th className="n">الرصيد</th></> : <th className="n">المبلغ</th>}</tr></thead>
      <tbody>{rows.map((m) => (
        <tr key={m.key} className={'click' + (m.tx.status === 'CANCELLED' && m.sign > 0 ? ' off' : '')} onClick={() => openTx(m.id)}>
          <td className="nowrap muted">{fmtDay(m.date)}</td>
          <td><button className="cell">{txTitle(m)}</button><small>{where(s, m) || c.TYPES[m.type].label}</small></td>
          <td className="opt muted"><bdi>{m.documentNo}</bdi></td>
          {account ? <><td className="n"><Num v={m.in} blank /></td><td className="n"><Num v={m.out} blank /></td><td className="n strong"><Num v={m.balance} className={m.balance < 0 ? 'neg' : ''} /></td></> : <td className="n strong"><Num v={m.sign * m.amount} /></td>}
        </tr>
      ))}</tbody>
    </table></div>
  );
}

const STATUS = { POSTED: 'معتمدة', DRAFT: 'مستنية اعتماد', CANCELLED: 'ملغية', REJECTED: 'مرفوضة', WITHDRAWN: 'محذوفة' };
export function TxSheet({ id, onClose }) {
  const { s, user, run, say, show, openTx } = useApp();
  const t = c.find(s.transactions, id);
  if (!t) return null;
  const office = c.OFFICE.includes(user.role), draft = t.status === 'DRAFT';
  const closed = t.projectId && c.find(s.projects, t.projectId).status === 'CLOSED';
  const editable = !closed && (draft ? office || t.createdBy === user.id : office && t.status === 'POSTED');
  const act = async (a, msg) => { try { await run(a, { id }); say(msg); onClose(); } catch (e) { say(e.message); } };
  const edit = () => { onClose(); show((close) => <TxForm edit={t} onClose={close} />); };
  const copy = () => { onClose(); const { id: _, documentNo, photo, status, replaces, ...rest } = fromTx(t); show((close) => <TxForm preset={{ ...rest, date: today() }} onClose={close} />); };
  const remove = () => { onClose(); show((close) => <Confirm onClose={close} danger title={draft ? 'حذف المصروف؟' : 'إلغاء الحركة؟'} action={draft ? 'حذف' : 'تأكيد الإلغاء'}
    body={draft ? 'لسه ما اتعتمدش، فحذفه مش هيأثر على الحسابات.' : 'هيتعمل قيد عكسي بتاريخ النهارده، والحركة الأصلية هتفضل ظاهرة.'}
    run={async () => { await run(draft ? 'withdraw' : 'cancel', { id, today: today() }); say(draft ? 'المصروف اتحذف' : 'الحركة اتلغت بقيد عكسي'); }} />); };
  const facts = [['التاريخ', fmtDate(t.date)], ['المشروع', name(s.projects, t.projectId)], ['البند', name(s.workItems, t.workItemId)], ['التكلفة', t.costType && (t.costType === 'LABOUR' ? 'مصنعيات' : 'خامات')],
    ['المصروف', name(s.categories, t.categoryId)], ['الطرف', name(s.parties, t.partyId)], ['من', name(s.accounts, t.from)], ['إلى', name(s.accounts, t.to)], ['رقم المستند', t.documentNo], ['سجّلها', name(s.users, t.createdBy)], ['اعتمدها', name(s.users, t.approvedBy)],
    ['تاريخ الإلغاء', t.cancelledOn && fmtDate(t.cancelledOn)]].filter((f) => f[1]);
  const log = s.audit.filter((a) => a.ref === t.id && a.changes?.length);
  return (
    <Sheet title={c.TYPES[t.type].label} onClose={onClose}>
      <div className="sheet-body">
        <div><span className={'tag ' + t.status}>{STATUS[t.status]}</span><p className="big"><Num v={t.amount} /> <small>جنيه</small></p>{t.description && <p>{t.description}</p>}</div>
        {(editable || (office && !closed)) && <div className="toolbar">
          {editable && <button onClick={edit}><Pencil /> تعديل</button>}
          {(office || c.CUSTODY_TYPES.includes(t.type)) && <button onClick={copy}><Copy /> تكرار</button>}
          {editable && <button className="neg" onClick={remove}><Trash2 /> {draft ? 'حذف' : 'إلغاء الحركة'}</button>}
        </div>}
        {closed && <p className="muted">المشروع مقفول، فالحركة للعرض بس.</p>}
        <dl className="facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        {t.photo && <img className="invoice" src={t.photo} alt="صورة الفاتورة" />}
        {!!log.length && <div><h3>سجل التعديلات</h3><Changes list={log} /></div>}
        {t.replaces && <button className="quiet" onClick={() => { onClose(); openTx(t.replaces); }}>عرض الحركة قبل التعديل</button>}
        {t.replacedBy && <button className="quiet" onClick={() => { onClose(); openTx(t.replacedBy); }}>عرض الحركة بعد التعديل</button>}
        {office && ['POSTED', 'DRAFT', 'CANCELLED'].includes(t.status) && <details><summary>القيد المحاسبي</summary><table><thead><tr><th>الحساب</th><th className="n">مدين</th><th className="n">دائن</th></tr></thead><tbody>
          {c.post(s, t).map((l, i) => <tr key={i}><td>{c.accountName(s, l.code)}</td><td className="n"><Num v={l.debit} blank /></td><td className="n"><Num v={l.credit} blank /></td></tr>)}
        </tbody></table></details>}
      </div>
      {office && draft && <footer><button className="primary" onClick={() => act('approve', 'المصروف اتعتمد')}>اعتماد</button><button onClick={() => act('reject', 'المصروف اترفض')}>رفض</button></footer>}
    </Sheet>
  );
}

const stamp = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
export function Changes({ list }) {
  const { s } = useApp();
  return <ul className="log">{[...list].reverse().map((a, i) => <li key={i}>
    <p>{name(s.users, a.userId)} {a.text || 'غيّر في البيانات'}</p><small>{stamp.format(new Date(a.at))}</small>
    {a.changes?.map((x) => <p key={x.label} className="change"><span>{x.label}</span><s>{x.from || 'فاضي'}</s><b>{x.to || 'فاضي'}</b></p>)}
  </li>)}</ul>;
}
