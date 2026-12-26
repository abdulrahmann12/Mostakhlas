import { useState } from 'react';
import { Archive, ArchiveRestore, Pencil, Plus, Trash2, Wallet } from 'lucide-react';
import * as c from '../../shared/index.js';
import { useForms } from './forms.jsx';
import { TxTable } from './ledger.jsx';
import { Empty, Figures, Menu, Num, Page, Pct, Section, Tabs, fmtDate, go, norm, sum, useApp } from './ui.jsx';

const Due = ({ v, none }) => (v === 0 ? <span className="muted">{none || 'خالص'}</span> : v < 0 ? <span className="neg">زيادة <Num v={-v} /></span> : <Num v={v} />);

/** Edit and delete, the same everywhere a record appears. */
export function EntityMenu({ entity, item, after }) {
  const { s } = useApp(), f = useForms();
  if (!f.can(entity)) return null;
  if (item.archived) return <Menu label={'إجراءات ' + item.name} items={[['استرجاع', () => f.restore(entity, item), ArchiveRestore]]} />;
  const used = c.usage(s, entity, item.id), basic = entity === 'accounts' && item.type !== 'SUB_CUSTODY';
  return <Menu label={'إجراءات ' + item.name} items={[['تعديل', () => f.editEntity(entity, item), Pencil], !basic && (used ? ['أرشفة', () => f.removeEntity(entity, item, after), Archive] : ['حذف', () => f.removeEntity(entity, item, after), Trash2, true])]} />;
}

export function ContractTable({ list, by }) {
  const f = useForms();
  return (
    <div className="scroll"><table>
      <thead><tr><th>{by === 'party' ? 'المقاول' : 'الموقع'}</th><th className="n">المستخلص</th><th className="n">المدفوع</th><th className="n">المستحق له</th><th className="act"><span className="sr">إجراءات</span></th></tr></thead>
      <tbody>{list.map((k) => <tr key={k.id} className="click" onClick={() => go('statement-' + k.id)}>
        <td><a className="cell" href={'#statement-' + k.id}>{k[by].name}</a><small>{k.workItem.name}</small></td>
        <td className="n"><Num v={k.value} /></td><td className="n"><Num v={k.paid} /></td><td className="n strong"><Due v={k.due} none={k.value ? '' : 'لسه مفيش'} /></td>
        <td className="act">{k.project.status === 'ACTIVE' && <Menu label={'إجراءات عقد ' + k.party.name} items={[['تعديل العقد', () => f.editContract(k), Pencil], ['حذف العقد', () => f.removeContract(k), Trash2, true]]} />}</td></tr>)}</tbody>
      {list.length > 1 && <tfoot><tr><td>الإجمالي</td><td className="n"><Num v={sum(list, (k) => k.value)} /></td><td className="n"><Num v={sum(list, (k) => k.paid)} /></td><td className="n"><Due v={sum(list, (k) => k.due)} /></td><td /></tr></tfoot>}
    </table></div>
  );
}

const TABS = { contractors: ['CONTRACTOR', 'مقاول'], suppliers: ['SUPPLIER', 'مورد'], clients: [null, 'عميل'], employees: ['EMPLOYEE', 'موظف'] };
export function People({ arg }) {
  const { s } = useApp(), f = useForms();
  const [q, setQ] = useState(''), [old, setOld] = useState(false);
  const tab = Object.hasOwn(TABS, arg) ? arg : 'contractors', [type, one] = TABS[tab], entity = type ? 'parties' : 'clients';
  const source = type ? s.parties.filter((p) => p.type === type) : s.clients;
  const list = source.filter((x) => !!x.archived === old && norm(x.name + (x.phone || '')).includes(norm(q.trim())));
  const archived = source.some((x) => x.archived);
  const contracts = s.contracts.map((x) => c.contractCard(s, x));
  const cells = (x) => {
    if (tab === 'contractors') { const l = contracts.filter((k) => k.partyId === x.id); return [l.map((k) => k.project.name).join('، '), <Num v={sum(l, (k) => k.value)} />, <Num v={sum(l, (k) => k.paid)} />, <Due v={sum(l, (k) => k.due)} />]; }
    if (tab === 'suppliers') return [x.phone, <Due v={c.supplierDue(s, x.id)} />];
    if (tab === 'employees') return [x.phone];
    const l = s.projects.filter((p) => p.clientId === x.id).map((p) => ({ p, k: c.projectCard(s, p) })), b = sum(l, (y) => y.k.clientBalance);
    return [l.map((y) => y.p.name).join('، '), <Num v={sum(l, (y) => y.k.paid)} />, <Num v={b} className={b < 0 ? 'neg' : ''} />];
  };
  const heads = { contractors: ['المستخلصات', 'المدفوع', 'المستحق له'], suppliers: ['المستحق له'], clients: ['دفع', 'رصيده'], employees: [] }[tab];
  const add = () => f.editEntity(entity, null, type && { type });
  return (
    <Page title="الأطراف" action={<button className="primary" onClick={add}><Plus /> {one} جديد</button>}>
      <Tabs label="نوع الطرف" value={tab} onChange={(v) => { setOld(false); go('people-' + v); }} options={[['contractors', 'مقاولون'], ['suppliers', 'موردون'], ['clients', 'عملاء'], ['employees', 'موظفون']]} />
      <div className="filters slim"><input id="people-search" type="search" aria-label="بحث" placeholder="بحث بالاسم أو التليفون" value={q} onChange={(e) => setQ(e.target.value)} />{archived && <button aria-pressed={old} onClick={() => setOld(!old)}>{old ? 'رجوع للقائمة' : 'الأرشيف'}</button>}</div>
      {list.length ? <div className="scroll"><table><thead><tr><th>الاسم</th>{heads.map((h) => <th key={h} className="n">{h}</th>)}<th className="act"><span className="sr">إجراءات</span></th></tr></thead>
        <tbody>{list.map((x) => { const [sub, ...rest] = cells(x); return <tr key={x.id} className="click" onClick={() => go('party-' + x.id)}><td><a className="cell" href={'#party-' + x.id}>{x.name}</a><small>{sub}</small></td>{rest.map((y, i) => <td key={i} className="n">{y}</td>)}<td className="act"><EntityMenu entity={entity} item={x} /></td></tr>; })}</tbody></table></div>
        : <Empty action={!q && !old && <button onClick={add}><Plus /> إضافة {one}</button>}>{q ? 'مفيش نتائج للبحث ده.' : 'القائمة فاضية.'}</Empty>}
    </Page>
  );
}

export function Party({ arg }) {
  const { s, openTx, newTx } = useApp(), f = useForms();
  const client = c.find(s.clients, arg), p = c.find(s.parties, arg);
  const info = (x, kind) => [kind, x.phone, x.notes, x.archived && 'في الأرشيف'].filter(Boolean).join('، ');
  if (client) {
    const list = s.projects.filter((x) => x.clientId === arg).map((x) => ({ p: x, k: c.projectCard(s, x) }));
    return (
      <Page title={client.name} back={['people-clients', 'العملاء']} note={info(client, 'عميل')} action={<div className="actions"><button onClick={() => f.editEntity('projects', null, { clientId: arg })}><Plus /> مشروع</button><EntityMenu entity="clients" item={client} after={() => go('people-clients')} /></div>}>
        {list.length ? <><div className="scroll"><table><thead><tr><th>المشروع</th><th className="n">قيمة العقد</th><th className="n">دفع</th><th className="n">الباقي</th><th className="n opt">الإنجاز</th></tr></thead>
          <tbody>{list.map(({ p: x, k }) => <tr key={x.id} className="click" onClick={() => go('project-' + x.id)}><td><a className="cell" href={'#project-' + x.id}>{x.name}</a><small>{c.CONTRACT_TYPES[x.contractType]}</small></td>
            <td className="n">{k.value === null ? <span className="muted">حسب التكلفة</span> : <Num v={k.value} />}</td><td className="n"><Num v={k.paid} /></td><td className="n strong"><Num v={k.remaining ?? Math.max(0, -k.clientBalance)} /></td><td className="n opt"><Pct v={k.progress} /></td></tr>)}</tbody>
          {list.length > 1 && <tfoot><tr><td>الإجمالي</td><td className="n"><Num v={sum(list, (x) => x.k.value || 0)} /></td><td className="n"><Num v={sum(list, (x) => x.k.paid)} /></td><td className="n"><Num v={sum(list, (x) => x.k.remaining ?? Math.max(0, -x.k.clientBalance))} /></td><td className="opt" /></tr></tfoot>}
        </table></div><p className="muted note">المبالغ بدون ضريبة القيمة المضافة.</p></> : <Empty>مفيش مشروعات للعميل ده.</Empty>}
      </Page>
    );
  }
  if (!p) return <Empty>الطرف مش موجود.</Empty>;
  const rows = c.visible(c.movements(s)).filter((m) => m.partyId === arg).reverse();
  const contractor = p.type === 'CONTRACTOR', back = { CONTRACTOR: ['people-contractors', 'المقاولون'], SUPPLIER: ['people-suppliers', 'الموردون'], EMPLOYEE: ['people-employees', 'الموظفون'] }[p.type];
  const mine = s.contracts.filter((x) => x.partyId === arg).map((x) => c.contractCard(s, x));
  return (
    <Page title={p.name} back={back} note={info(p, c.PARTY_TYPES[p.type])} action={<div className="actions">
      {!p.archived && contractor && <button onClick={() => f.editContract(null, { partyId: arg })}><Plus /> عقد</button>}
      {!p.archived && p.type === 'SUPPLIER' && <><button onClick={() => newTx({ type: 'SUPPLIER_INVOICE', partyId: arg })}><Plus /> فاتورة</button><button onClick={() => newTx({ type: 'SUPPLIER_PAYMENT' })}><Wallet /> سداد</button></>}
      <EntityMenu entity="parties" item={p} after={() => go(back[0])} /></div>}>
      {contractor && (mine.length ? <ContractTable list={mine} by="project" /> : <Empty>مفيش عقود للمقاول ده.</Empty>)}
      {p.type === 'SUPPLIER' && <Figures items={[['فواتير', sum(rows.filter((m) => m.type === 'SUPPLIER_INVOICE'), (m) => m.sign * m.amount)], ['مدفوع', sum(rows.filter((m) => m.type === 'SUPPLIER_PAYMENT'), (m) => m.sign * m.amount)], ['المستحق له', c.supplierDue(s, arg)]]} />}
      {p.type !== 'EMPLOYEE' && <Section title={contractor ? 'الدفعات' : 'الفواتير والدفعات'}>{rows.length ? <TxTable rows={rows} openTx={openTx} /> : <Empty>مفيش حركات لسه.</Empty>}</Section>}
    </Page>
  );
}

export function Statement({ arg }) {
  const { s, openTx, newTx } = useApp(), f = useForms();
  const raw = c.find(s.contracts, arg);
  if (!raw) return <Empty>العقد مش موجود.</Empty>;
  const k = c.contractCard(s, raw), open = k.project.status === 'ACTIVE';
  const dates = [...new Set(k.lines.flatMap((l) => l.progress.map((x) => x.date)))].sort().reverse();
  const valueAt = (d) => c.contractCard(s, raw, d).value;
  return (
    <Page title={k.party.name} back={['party-' + k.partyId, 'كل مواقع المقاول']} note={[k.project.name, k.workItem.name, k.lastDate && `آخر مستخلص ${fmtDate(k.lastDate)}`].filter(Boolean).join('، ')}
      action={open && <div className="actions"><button className="primary" onClick={() => f.editStatement(k)}><Plus /> مستخلص</button><button onClick={() => newTx({ type: 'CONTRACTOR_PAYMENT', contractId: k.id, amountText: k.due > 0 ? String(k.due / 100) : '' })}><Wallet /> دفعة</button><Menu label="إجراءات العقد" items={[['تعديل العقد', () => f.editContract(k), Pencil], ['حذف العقد', () => f.removeContract(k, () => go('party-' + k.partyId)), Trash2, true]]} /></div>}>
      <Figures items={[['قيمة العقد', k.agreed], ['المستحق عن الأعمال', k.value], ['المدفوع', k.paid], [k.due < 0 ? 'مدفوع بالزيادة' : 'المستحق الآن', Math.abs(k.due), k.due < 0 ? 'neg' : 'pos']]} />
      <Section title="الأعمال"><div className="scroll"><table>
        <thead><tr><th>البيان</th><th className="n">الفئة</th><th className="n">سابق</th><th className="n">حالي</th><th className="n">الإجمالي</th><th className="n">نسبة الصرف</th><th className="n">المستحق</th></tr></thead>
        <tbody>{k.lines.map((l) => <tr key={l.id}><td className="wide">{l.description}<small>المتعاقد عليه {l.qty} {l.unit}</small></td><td className="n"><Num v={l.rate} /></td><td className="n">{l.previous}</td><td className="n">{l.current}</td><td className={'n' + (l.done > l.qty ? ' neg' : '')}>{l.done}</td><td className="n"><Pct v={l.payout} /></td><td className="n strong"><Num v={l.value} /></td></tr>)}</tbody>
      </table></div></Section>
      <Section title="المستخلصات">{dates.length ? <ul className="rows">{dates.map((d, i) => <li key={d}><div><span><b>مستخلص {dates.length - i}</b><small>{fmtDate(d)}</small></span><span className="end"><Num v={valueAt(d) - (dates[i + 1] ? valueAt(dates[i + 1]) : 0)} />{open && <Menu label={'إجراءات مستخلص ' + (dates.length - i)} items={[['تعديل', () => f.editStatement(k, d), Pencil], ['حذف', () => f.removeStatement(k, d), Trash2, true]]} />}</span></div></li>)}</ul>
        : <Empty action={open && <button className="primary" onClick={() => f.editStatement(k)}><Plus /> أول مستخلص</button>}>سجّل الكميات المنفذة علشان يتحسب المستحق للمقاول.</Empty>}</Section>
      <Section title="الدفعات">{c.visible(k.payments).length ? <TxTable rows={c.visible(k.payments).reverse()} openTx={openTx} /> : <Empty>مفيش دفعات لسه.</Empty>}</Section>
    </Page>
  );
}
