import { useState } from 'react';
import * as c from '../../shared/index.js';
import { Empty, Figures, Num, Page, Pct, Section, Select, Tabs, fmtDate, fmtMonth, fmtMonthYear, go, monthEnd, name, sum, today, useApp } from './ui.jsx';

export function Reports({ arg }) {
  const { s } = useApp();
  const tab = arg || 'income';
  const months = c.monthsTo(s, today()), end = months.at(-1);
  const label = end > '2026-12' ? fmtMonthYear : fmtMonth;
  const [from, setFrom] = useState(months[0]);
  const [to, setTo] = useState(end);
  const a = from + '-01', b = monthEnd(to < from ? from : to);
  const pick = (id, word, v, on) => <Select id={id} value={v} onChange={on} options={months.filter((m) => id === 'rfrom' || m >= from).map((m) => [m, `${word} ${label(m)}`])} />;
  const ranged = ['income', 'admin', 'vat'].includes(tab);
  return (
    <Page title="التقارير" note={ranged ? null : `حتى ${fmtDate(b)}`} action={<div className="actions">{ranged && pick('rfrom', 'من', from, (v) => { setFrom(v); if (to < v) setTo(v); })}{pick('rto', ranged ? 'إلى' : 'حتى آخر', to < from ? from : to, setTo)}</div>}>
      <Tabs label="التقرير" value={tab} onChange={(v) => go('reports-' + v)} options={[['income', 'الأرباح والخسائر'], ['balance', 'المركز المالي'], ['admin', 'مصاريف إدارية'], ['vat', 'ضريبة القيمة المضافة'], ['trial', 'ميزان المراجعة']]} />
      {tab === 'income' && <Income r={c.incomeStatement(s, a, b)} />}
      {tab === 'balance' && <Balance r={c.balanceSheet(s, b)} />}
      {tab === 'admin' && <Admin s={s} label={label} months={months.filter((m) => m >= from && m <= b)} />}
      {tab === 'vat' && <Vat s={s} a={a} b={b} />}
      {tab === 'trial' && <Trial rows={c.trialBalance(s, b)} />}
    </Page>
  );
}
const Income = ({ r }) => <>
  <Figures items={[['الإيرادات', r.revenue], ['تكلفة المشروعات', r.cost], ['مصاريف إدارية', r.adminTotal], [r.net < 0 ? 'صافي خسارة' : 'صافي الربح', Math.abs(r.net), r.net < 0 ? 'neg' : 'pos']]} />
  <Section title="ربح كل مشروع"><div className="scroll"><table><thead><tr><th>المشروع</th><th className="n">إيراد</th><th className="n">تكلفة</th><th className="n">ربح</th><th className="n opt">من الإيراد</th></tr></thead>
    <tbody>{r.projects.map((p) => <tr key={p.id} className="click" onClick={() => go('project-' + p.id)}><td><a className="cell" href={'#project-' + p.id}>{p.name}</a></td><td className="n"><Num v={p.revenue} /></td><td className="n"><Num v={p.cost} /></td><td className="n strong"><Num v={p.profit} className={p.profit < 0 ? 'neg' : ''} /></td><td className="n opt">{p.revenue ? <Pct v={(p.profit / p.revenue) * 100} /> : null}</td></tr>)}</tbody>
    <tfoot><tr><td>الإجمالي</td><td className="n"><Num v={r.revenue} /></td><td className="n"><Num v={r.cost} /></td><td className="n"><Num v={r.gross} /></td><td className="opt" /></tr></tfoot></table></div></Section>
  <Section title="المصاريف الإدارية"><Lines list={r.admin} total={r.adminTotal} /></Section>
</>;
const Lines = ({ list, total }) => <table><tbody>{list.map((x) => <tr key={x.name}><td>{x.name}</td><td className="n"><Num v={x.amount} className={x.amount < 0 ? 'neg' : ''} /></td></tr>)}</tbody><tfoot><tr><td>الإجمالي</td><td className="n"><Num v={total} /></td></tr></tfoot></table>;
const Balance = ({ r }) => <div className="cols">
  <Section title="اللي للشركة"><Lines list={r.assets} total={r.totalAssets} /></Section>
  <Section title="اللي على الشركة وحقوق الملكية"><Lines list={[...r.liabilities, ...r.equity]} total={r.totalOther} /></Section>
</div>;
function Admin({ s, months, label }) {
  const rows = c.movements(s).filter((m) => m.type === 'ADMIN_EXPENSE');
  const cell = (cat, m) => sum(rows.filter((r) => (!cat || r.categoryId === cat) && r.date.startsWith(m)), (r) => r.sign * r.amount);
  return <div className="scroll"><table className="matrix"><thead><tr><th>النوع</th>{months.map((m) => <th key={m} className="n">{label(m)}</th>)}<th className="n">الإجمالي</th></tr></thead>
    <tbody>{s.categories.map((x) => <tr key={x.id}><td>{x.name}</td>{months.map((m) => <td key={m} className="n"><Num v={cell(x.id, m)} blank /></td>)}<td className="n strong"><Num v={sum(months, (m) => cell(x.id, m))} /></td></tr>)}</tbody>
    <tfoot><tr><td>الإجمالي</td>{months.map((m) => <td key={m} className="n"><Num v={cell(null, m)} /></td>)}<td className="n"><Num v={sum(months, (m) => cell(null, m))} /></td></tr></tfoot></table></div>;
}
function Vat({ s, a, b }) {
  const rows = c.visible(c.movements(s, b)).filter((m) => m.date >= a && m.type === 'CLIENT_RECEIPT' && c.find(s.projects, m.projectId).vat).map((m) => ({ ...m, gross: m.sign * m.amount, net: m.sign * c.netOfVat(m.amount) }));
  if (!rows.length) return <Empty>مفيش دفعات عليها ضريبة في الفترة دي.</Empty>;
  return <div className="scroll"><table><thead><tr><th>الدفعة</th><th className="n">المبلغ</th><th className="n">الصافي</th><th className="n">الضريبة</th></tr></thead>
    <tbody>{rows.map((m) => <tr key={m.key}><td>{name(s.projects, m.projectId)}<small>{fmtDate(m.date)}</small></td><td className="n"><Num v={m.gross} /></td><td className="n"><Num v={m.net} /></td><td className="n strong"><Num v={m.gross - m.net} /></td></tr>)}</tbody>
    <tfoot><tr><td>الإجمالي</td><td className="n"><Num v={sum(rows, (m) => m.gross)} /></td><td className="n"><Num v={sum(rows, (m) => m.net)} /></td><td className="n"><Num v={sum(rows, (m) => m.gross - m.net)} /></td></tr></tfoot></table></div>;
}
const Trial = ({ rows }) => <div className="scroll"><table><thead><tr><th>الحساب</th><th className="n">مدين</th><th className="n">دائن</th></tr></thead>
  <tbody>{rows.map((r) => <tr key={r.code}><td>{r.name}<small>{r.code}</small></td><td className="n"><Num v={r.debit} blank /></td><td className="n"><Num v={r.credit} blank /></td></tr>)}</tbody>
  <tfoot><tr><td>الإجمالي</td><td className="n"><Num v={sum(rows, (r) => r.debit)} /></td><td className="n"><Num v={sum(rows, (r) => r.credit)} /></td></tr></tfoot></table></div>;
