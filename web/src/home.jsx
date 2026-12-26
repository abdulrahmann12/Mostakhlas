import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, BellRing, Building2, CheckCheck, Copy, FileWarning, HardHat, TriangleAlert, Wallet } from 'lucide-react';
import * as c from '../../shared/index.js';
import { ProjectTable } from './projects.jsx';
import { Empty, Num, Page, Section, fmtDate, fmtMonth, fmtMonthYear, go, sum, today, useApp } from './ui.jsx';

export function Home() {
  const { s, newTx } = useApp();
  const acc = c.live(s.accounts).map((a) => ({ ...a, v: c.balance(s, a.id) }));
  const drafts = s.transactions.filter((t) => t.status === 'DRAFT');
  const list = c.alerts(s, today());
  const [all, setAll] = useState(false);
  const active = s.projects.filter((p) => p.status === 'ACTIVE');
  return (
    <Page title="الرئيسية" note={fmtDate(today())} action={<div className="actions"><button onClick={() => newTx({ type: 'PROJECT_EXPENSE' })}><ArrowUpRight /> مصروف</button><button onClick={() => newTx({ type: 'CLIENT_RECEIPT' })}><ArrowDownLeft /> دفعة عميل</button></div>}>
      <div className="top">
        <div className="cash">
          <span className="muted">النقدية المتاحة</span><strong><Num v={sum(acc, (a) => a.v)} /> <small>جنيه</small></strong>
          <ul>{acc.map((a) => <li key={a.id}><a href={'#ledger-' + a.id}><span>{a.name}</span><Num v={a.v} className={a.v < 0 ? 'neg' : ''} /></a></li>)}</ul>
        </div>
        <CashChart data={c.cashFlow(s, c.monthsTo(s, today()).slice(-12))} />
      </div>
      <Section title="محتاج مراجعة">
        <ul className="rows">
          {!!drafts.length && <li><a href="#custody"><span className="lead"><CheckCheck /><span><b>{drafts.length} مصروفات عهدة مستنية اعتماد</b><small>إجمالي <Num v={sum(drafts, (t) => t.amount)} /></small></span></span><span className="link">مراجعة</span></a></li>}
          {(all ? list : list.slice(0, 4)).map((a) => <AlertRow key={a.id} a={a} />)}
          {!drafts.length && !list.length && <li><Empty>مفيش حاجة محتاجة مراجعة.</Empty></li>}
        </ul>
        {list.length > 4 && <button className="quiet" onClick={() => setAll(!all)}>{all ? 'عرض أقل' : `عرض كل التنبيهات (${list.length})`}</button>}
      </Section>
      <Section title="المشروعات الشغالة" aside={<a className="link" href="#projects">كل المشروعات</a>}>{active.length ? <ProjectTable list={active} /> : <Empty>مفيش مشروعات شغالة.</Empty>}</Section>
    </Page>
  );
}

const compact = (p) => (p >= 1e8 ? `${+(p / 1e8).toFixed(1)} مليون` : p ? `${Math.round(p / 1e5)} ألف` : '0');
function CashChart({ data }) {
  const [at, setAt] = useState(null);
  const top = Math.max(1e6, ...data.flatMap((d) => [d.in, d.out]));
  const unit = 10 ** Math.floor(Math.log10(top / 2)), step = [1, 2, 2.5, 5, 10].map((k) => k * unit).find((k) => k * 2 >= top), max = step * 2;
  const d = data[at ?? data.length - 1];
  return (
    <figure className="chart">
      <figcaption><h2>الداخل والخارج</h2>
        <p aria-live="polite"><b>{fmtMonthYear(d.month)}</b><span><i className="in" /> من العملاء <Num v={d.in} /></span><span><i className="out" /> مصروفات <Num v={d.out} /></span></p></figcaption>
      <div className="plot" onMouseLeave={() => setAt(null)}>
        <div className="axis" aria-hidden="true">{[max, step, 0].map((v) => <span key={v}>{compact(v)}</span>)}</div>
        <div className={'cols-plot' + (data.length > 7 ? ' many' : '')}>{data.map((x, i) => (
          <button key={x.month} type="button" aria-label={`${fmtMonthYear(x.month)}: من العملاء ${x.in / 100}، مصروفات ${x.out / 100}`} className={at === i ? 'on' : ''} onMouseEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)} onClick={() => setAt(i)}>
            <span className="pair"><i className="in" style={{ height: Math.max(0, x.in / max) * 100 + '%' }} /><i className="out" style={{ height: Math.max(0, x.out / max) * 100 + '%' }} /></span><small>{fmtMonth(x.month)}</small>
          </button>))}</div>
      </div>
      <details><summary>عرض الأرقام</summary><div className="scroll"><table><thead><tr><th>الشهر</th><th className="n">من العملاء</th><th className="n">مصروفات</th><th className="n">الفرق</th></tr></thead><tbody>{data.map((x) => <tr key={x.month}><td>{fmtMonth(x.month)}</td><td className="n"><Num v={x.in} /></td><td className="n"><Num v={x.out} /></td><td className="n"><Num v={x.in - x.out} /></td></tr>)}</tbody></table></div></details>
    </figure>
  );
}

const ICONS = { neg: TriangleAlert, old: Wallet, dup: Copy, edit: FileWarning, over: HardHat };
function AlertRow({ a }) {
  const { run, say, openTx } = useApp();
  const [reason, setReason] = useState(null);
  const Icon = ICONS[a.id.split('-')[0]] || (a.link.startsWith('project') ? Building2 : BellRing);
  if (reason !== null) return (
    <li><form className="inline" onSubmit={async (e) => { e.preventDefault(); try { await run('dismiss', { id: a.id, reason }); say('التنبيه اتقفل'); } catch (err) { say(err.message); } }}>
      <input id={'reason-' + a.id} aria-label="سبب إغلاق التنبيه" placeholder="السبب" autoFocus value={reason} onChange={(e) => setReason(e.target.value)} />
      <button className="primary">إغلاق التنبيه</button><button type="button" className="quiet" onClick={() => setReason(null)}>رجوع</button>
    </form></li>
  );
  return <li className="split"><button className="row" onClick={() => (a.link.startsWith('tx-') ? openTx(Number(a.link.slice(3))) : go(a.link))}><span className="lead"><Icon /><span><b>{a.title}</b><small>{a.detail}</small></span></span></button><button className="quiet" onClick={() => setReason('')}>تجاهل</button></li>;
}
