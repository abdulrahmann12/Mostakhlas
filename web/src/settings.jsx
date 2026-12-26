import { useState } from 'react';
import { Plus, RotateCcw } from 'lucide-react';
import * as c from '../../shared/index.js';
import { useForms } from './forms.jsx';
import { Changes } from './ledger.jsx';
import { EntityMenu } from './people.jsx';
import { Empty, Num, Page, Section, Tabs, go, name, useApp } from './ui.jsx';

const TABS = { items: ['workItems', 'بنود الأعمال'], categories: ['categories', 'مصاريف إدارية'], accounts: ['accounts', 'الحسابات والعهد'], users: ['users', 'المستخدمون'], log: [null, 'سجل النشاط'] };
export function Settings({ arg }) {
  const { s, reset } = useApp(), f = useForms();
  const tabs = Object.entries(TABS).filter(([, [e]]) => !e || f.can(e));
  const tab = tabs.some(([k]) => k === arg) ? arg : 'items', entity = TABS[tab][0];
  const [count, setCount] = useState(30);
  const sub = (x) => (entity === 'users' ? [c.ROLES[x.role], name(s.accounts, x.accountId), (x.projectIds || []).map((id) => name(s.projects, id)).filter(Boolean).join('، ')].filter(Boolean).join('، ') : entity === 'accounts' ? <>أول المدة <Num v={x.opening} /></> : `مستخدم في ${c.usage(s, entity, x.id)} سجل`);
  const row = (x) => <li key={x.id}><div><span><b>{x.name}</b><small>{sub(x)}</small></span><EntityMenu entity={entity} item={x} /></div></li>;
  const old = entity ? s[entity].filter((x) => x.archived) : [];
  return (
    <Page title="الإعدادات" action={entity && <button className="primary" onClick={() => f.editEntity(entity)}><Plus /> {entity === 'accounts' ? 'عهدة جديدة' : c.ENTITIES[entity].one + ' جديد'}</button>}>
      <Tabs label="قسم الإعدادات" value={tab} onChange={(v) => go('setup-' + v)} options={tabs.map(([k, [, t]]) => [k, t])} />
      {entity ? <><ul className="rows">{c.live(s[entity]).map(row)}</ul>{!!old.length && <Section title="الأرشيف"><ul className="rows">{old.map(row)}</ul></Section>}</>
        : s.audit.length ? <><Changes list={s.audit.slice(-count)} />{s.audit.length > count && <button className="quiet" onClick={() => setCount(count + 50)}>عرض الأقدم</button>}</> : <Empty>أي إضافة أو تعديل أو حذف هيتسجل هنا باسم اللي عمله.</Empty>}
      <Section title="البيانات التجريبية"><div className="found"><span className="muted">بيمسح كل اللي ضفته ويرجّع الأمثلة الأصلية.</span><button onClick={reset}><RotateCcw /> إرجاع البيانات</button></div></Section>
    </Page>
  );
}
