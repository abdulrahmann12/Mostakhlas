import { useState } from 'react';
import { CheckCheck, Plus } from 'lucide-react';
import * as c from '../../shared/index.js';
import { useForms } from './forms.jsx';
import { EntityMenu } from './people.jsx';
import { Empty, Num, Page, Section, fmtDay, go, name, sum, txTitle, useApp, where } from './ui.jsx';

export function Custody() {
  const { s, openTx, newTx, run, say } = useApp(), f = useForms();
  const [off, setOff] = useState([]);
  const drafts = s.transactions.filter((t) => t.status === 'DRAFT');
  const ids = drafts.map((t) => t.id).filter((id) => !off.includes(id));
  const act = async (a, p, msg) => { try { await run(a, p); say(msg); } catch (e) { say(e.message); } };
  return (
    <Page title="العهد" action={<div className="actions"><button onClick={() => newTx({ type: 'CUSTODY_RETURN' })}>رد عهدة</button><button className="primary" onClick={() => newTx({ type: 'CUSTODY_ISSUE' })}><Plus /> صرف عهدة</button></div>}>
      <Section title="مستنية اعتماد" aside={!!drafts.length && <button className="primary" disabled={!ids.length} onClick={() => act('approve', { ids }, `اتعتمد ${ids.length}`)}><CheckCheck /> اعتماد المحدد ({ids.length})</button>}>
        {drafts.length ? <ul className="rows">{drafts.map((t) => <li key={t.id} className="split">
          <input type="checkbox" id={'d' + t.id} aria-label={'تحديد ' + txTitle(t)} checked={!off.includes(t.id)} onChange={() => setOff(off.includes(t.id) ? off.filter((x) => x !== t.id) : [...off, t.id])} />
          <button className="row" onClick={() => openTx(t.id)}><span><b>{txTitle(t)}</b><small>{name(s.users, t.createdBy)}، {where(s, t)}، {fmtDay(t.date)}</small></span><Num v={t.amount} className="strong" /></button>
          <button className="quiet" onClick={() => act('reject', { id: t.id }, 'المصروف اترفض')}>رفض</button></li>)}</ul> : <Empty>كل مصروفات العهد متراجعة.</Empty>}
      </Section>
      <Section title="أرصدة العهد" aside={f.can('accounts') && <button onClick={() => f.editEntity('accounts')}><Plus /> عهدة جديدة</button>}><div className="scroll"><table>
        <thead><tr><th>العهدة</th><th className="n">الرصيد</th><th className="n opt">تحت المراجعة</th><th className="n">بعد الاعتماد</th><th className="act"><span className="sr">إجراءات</span></th></tr></thead>
        <tbody>{c.live(s.accounts).filter((a) => a.type === 'SUB_CUSTODY').map((a) => { const b = c.balance(s, a.id), d = c.pendingOf(s, a.id), last = c.statement(s, a.id).rows.at(-1); return (
          <tr key={a.id} className="click" onClick={() => go('ledger-' + a.id)}><td><a className="cell" href={'#ledger-' + a.id}>{a.name}</a><small>{last ? `آخر حركة ${fmtDay(last.date)}` : 'مفيش حركات'}</small></td><td className="n"><Num v={b} /></td><td className="n opt"><Num v={d} /></td><td className="n strong"><Num v={b - d} className={b - d < 0 ? 'neg' : ''} /></td><td className="act"><EntityMenu entity="accounts" item={a} /></td></tr>); })}</tbody>
      </table></div></Section>
    </Page>
  );
}

const LABEL = { DRAFT: 'مستني اعتماد', REJECTED: 'مرفوض', CANCELLED: 'ملغي' };
export function MyCustody() {
  const { s, user, openTx, newTx } = useApp();
  if (!c.find(s.accounts, user.accountId)) return <div className="narrow"><Empty>مفيش عهدة مربوطة بيك. كلم المالك يضيفها.</Empty></div>;
  const st = c.statement(s, user.accountId), pending = c.pendingOf(s, user.accountId);
  const mine = s.transactions.filter((t) => (t.from === user.accountId || t.to === user.accountId) && t.status !== 'WITHDRAWN' && !t.replacedBy).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  return (
    <div className="narrow">
      <div className="hero"><span className="muted">معاك من العهدة</span><strong><Num v={st.closing - pending} /> <small>جنيه</small></strong>{!!pending && <p className="muted">بعد خصم <Num v={pending} /> تحت المراجعة</p>}
        <button className="primary" onClick={() => newTx({})}><Plus /> تسجيل مصروف</button></div>
      <Section title="حركاتي">{mine.length ? <ul className="rows">{mine.map((t) => <li key={t.id}><button className="row" onClick={() => openTx(t.id)}><span><b>{txTitle(t)}</b><small>{fmtDay(t.date)}{t.projectId && '، ' + name(s.projects, t.projectId)}</small>{LABEL[t.status] && <span className={'tag ' + t.status}>{LABEL[t.status]}</span>}</span><span className={t.to === user.accountId ? 'pos' : ''}>{t.to === user.accountId ? 'استلام ' : ''}<Num v={t.amount} /></span></button></li>)}</ul> : <Empty>لسه مفيش حركات. أول مصروف هتسجله هيظهر هنا.</Empty>}</Section>
    </div>
  );
}
