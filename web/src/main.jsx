import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeftRight, Building2, ChartNoAxesColumn, House, Menu as MenuIcon, Plus, Search, Settings as Gear, Users, Wallet, X } from 'lucide-react';
import '@fontsource/ibm-plex-sans-arabic/arabic-400.css';
import '@fontsource/ibm-plex-sans-arabic/arabic-600.css';
import '@fontsource/ibm-plex-sans-arabic/latin-400.css';
import '@fontsource/ibm-plex-sans-arabic/latin-600.css';
import './style.css';
import api from './api.js';
import * as c from '../../shared/index.js';
import { Boundary, Confirm, Ctx, Num, Sheet, fmtDay, go, name, norm, txTitle, useApp, where } from './ui.jsx';
import TxForm from './TxForm.jsx';
import { Home } from './home.jsx';
import { Ledger, TxSheet } from './ledger.jsx';
import { Engineer, Project, Projects } from './projects.jsx';
import { Party, People, Statement } from './people.jsx';
import { Custody, MyCustody } from './custody.jsx';
import { Reports } from './reports.jsx';
import { Settings } from './settings.jsx';

const NAV = [['home', 'الرئيسية', House], ['ledger', 'الحركات', ArrowLeftRight], ['projects', 'المشروعات', Building2], ['people', 'الأطراف', Users], ['custody', 'العهد', Wallet], ['reports', 'التقارير', ChartNoAxesColumn], ['setup', 'الإعدادات', Gear]];
const PAGES = { home: Home, ledger: Ledger, projects: Projects, project: Project, people: People, party: Party, statement: Statement, custody: Custody, reports: Reports, setup: Settings }; // claude.ai reserves #settings
const PARENT = { project: 'projects', party: 'people', statement: 'people' };
const TABBED = ['ledger', 'reports', 'people', 'setup'];

const readRoute = () => { const [page, ...rest] = location.hash.slice(1).split('-'); return { page: Object.hasOwn(PAGES, page) ? page : 'home', arg: rest.join('-') }; };
const savedUser = () => { try { return localStorage.getItem('demo-user') || 'u1'; } catch { return 'u1'; } };

function App() {
  const [s, setS] = useState(null), [fail, setFail] = useState('');
  const [userId, setUserId] = useState(savedUser), [route, setRoute] = useState(readRoute);
  const [layers, setLayers] = useState([]), [toast, setToast] = useState('');
  const timer = useRef(), seq = useRef(0), keys = useRef(() => {});

  useEffect(() => { api.load().then(setS, (e) => setFail(e.message)); }, []);
  useEffect(() => { const f = () => { setRoute(readRoute()); window.scrollTo(0, 0); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  useEffect(() => { const f = (e) => keys.current(e); addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  const say = useCallback((m) => { setToast(m); clearTimeout(timer.current); timer.current = setTimeout(() => setToast(''), 3500); }, []);
  const show = useCallback((render) => { const id = ++seq.current; setLayers((l) => [...l, { id, render }]); }, []);
  if (!s) return <p className="empty loading">{fail || 'لحظة واحدة'}</p>;

  const users = c.live(s.users), user = users.find((u) => u.id === userId) || users[0];
  const office = c.OFFICE.includes(user.role);
  const newTx = (preset) => show((close) => <TxForm preset={preset} onClose={close} />);
  const search = () => show((close) => <Palette onClose={close} />);
  const ctx = {
    s, user, say, show, newTx, openTx: (id) => show((close) => <TxSheet id={id} onClose={close} />),
    run: async (action, payload) => { const next = await api.run(action, payload, user.id); setS(next); return next; },
    reset: () => show((close) => <Confirm title="إرجاع البيانات التجريبية؟" body="كل اللي ضفته أو عدلته هيتمسح." danger action="إرجاع البيانات" onClose={close} run={async () => { setS(await api.reset()); switchUser('u1'); say('البيانات رجعت زي الأول'); }} />),
  };
  function switchUser(id) { setUserId(id); try { localStorage.setItem('demo-user', id); } catch { /* ignore */ } go('home'); }
  keys.current = (e) => {
    if (!office || layers.length) return;
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') { e.preventDefault(); search(); }
    else if (e.code === 'KeyN' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest('input, select, textarea')) { e.preventDefault(); newTx(); }
  };

  let Screen = PAGES[route.page];
  if (user.role === 'CUSTODY') Screen = MyCustody;
  if (user.role === 'ENGINEER') Screen = route.page === 'project' && user.projectIds?.includes(route.arg) ? Project : Engineer;
  const current = PARENT[route.page] || route.page;
  const link = ([id, t, Icon]) => <a key={id} href={'#' + id} aria-current={current === id ? 'page' : undefined}><Icon />{t}</a>;
  const roles = (id) => <select id={id} aria-label="عرض النظام كـ" value={user.id} onChange={(e) => switchUser(e.target.value)}>{users.map((u) => <option key={u.id} value={u.id}>{c.ROLES[u.role]} ({u.name})</option>)}</select>;
  const key = user.id + route.page + (TABBED.includes(route.page) ? '' : route.arg);
  return (
    <Ctx.Provider value={ctx}>
      <div className="app">
        <aside>
          <b className="brand">مستخلص</b>
          {office && <><button className="primary new" onClick={() => newTx()}><Plus /> حركة جديدة</button><button className="find" aria-label="بحث" onClick={search}><Search /><span>بحث</span><kbd dir="ltr">Ctrl K</kbd></button><nav aria-label="القائمة">{NAV.map(link)}</nav></>}
          <div className="account"><label htmlFor="role">عرض النظام كـ</label>{roles('role')}</div>
        </aside>
        <main><Boundary key={key}><Screen arg={route.arg} /></Boundary><p className="sample">نسخة تجريبية، كل الأسماء والأرقام أمثلة.</p></main>
      </div>
      {office && <nav className="dock" aria-label="القائمة السريعة">{NAV.slice(0, 2).map(link)}<button className="primary" aria-label="حركة جديدة" onClick={() => newTx()}><Plus /></button>{link(NAV[2])}<button aria-current={NAV.slice(3).some(([id]) => id === current) ? 'page' : undefined} onClick={() => show((close) => <More onClose={close} />)}><MenuIcon />المزيد</button></nav>}
      {layers.map((l) => <Boundary key={l.id}>{l.render(() => setLayers((x) => x.filter((y) => y.id !== l.id)))}</Boundary>)}
      <div className="toast" role="status">{toast && <span>{toast}</span>}</div>
    </Ctx.Provider>
  );
}

function More({ onClose }) {
  return <Sheet title="المزيد" onClose={onClose}><div className="sheet-body"><ul className="rows more">{NAV.slice(3).map(([id, t, Icon]) => <li key={id}><button className="row" onClick={() => { onClose(); go(id); }}><span className="lead"><Icon /><b>{t}</b></span></button></li>)}</ul></div></Sheet>;
}

/** Search everything: projects, people, contracts, transactions and pages. */
function Palette({ onClose }) {
  const { s, openTx, newTx } = useApp();
  const ref = useRef(null), list = useRef(null);
  const [q, setQ] = useState(''), [at, setAt] = useState(0);
  useEffect(() => { ref.current.showModal(); }, []);
  const all = useMemo(() => [
    ['حركة جديدة', 'إجراء', () => newTx()], ...NAV.map(([id, t]) => [t, 'صفحة', () => go(id)]),
    ...s.projects.map((p) => [p.name, 'مشروع، ' + name(s.clients, p.clientId), () => go('project-' + p.id)]),
    ...s.clients.map((x) => [x.name, 'عميل', () => go('party-' + x.id)]),
    ...s.parties.map((x) => [x.name, c.PARTY_TYPES[x.type], () => go('party-' + x.id)]),
    ...s.contracts.map((k) => ['مستخلص ' + name(s.parties, k.partyId), name(s.projects, k.projectId), () => go('statement-' + k.id)]),
    ...s.transactions.filter((t) => !t.replacedBy && t.status !== 'WITHDRAWN').reverse().map((t) => [txTitle(t), [where(s, t), fmtDay(t.date), t.documentNo].filter(Boolean).join('، '), () => openTx(t.id), t.amount]),
  ], [s]);
  const words = norm(q.trim()).replace(/,/g, '').split(/\s+/);
  const hits = q.trim() ? all.filter((x) => { const hay = norm(`${x[0]} ${x[1]} ${x[3] ? x[3] / 100 : ''}`); return words.every((w) => hay.includes(w)); }).slice(0, 30) : all.slice(0, 1 + NAV.length + 4);
  const pick = (h) => { ref.current.close(); h?.[2](); };
  const move = (d) => { const n = (at + d + hits.length) % hits.length; setAt(n); list.current.children[n]?.scrollIntoView({ block: 'nearest' }); };
  return (
    <dialog ref={ref} className="palette" aria-label="بحث" onClose={onClose} onMouseDown={(e) => { if (e.target === ref.current) ref.current.close(); }}>
      <div className="palette-in"><Search aria-hidden="true" /><input id="palette" autoFocus autoComplete="off" role="combobox" aria-expanded="true" aria-controls="palette-list" aria-activedescendant={'pal-' + at} placeholder="مشروع، مقاول، بيان، مبلغ، رقم مستند" value={q} onChange={(e) => { setQ(e.target.value); setAt(0); }}
        onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); if (hits.length) move(1); } else if (e.key === 'ArrowUp') { e.preventDefault(); if (hits.length) move(-1); } else if (e.key === 'Enter') { e.preventDefault(); if (hits[at]) pick(hits[at]); } }} /><button className="icon" aria-label="إغلاق" onClick={() => ref.current.close()}><X /></button></div>
      <ul ref={list} id="palette-list" role="listbox">{hits.map((h, i) => <li key={i} id={'pal-' + i} role="option" aria-selected={i === at} className={i === at ? 'at' : ''} onMouseEnter={() => setAt(i)} onClick={() => pick(h)}><span><b>{h[0]}</b><small>{h[1]}</small></span>{h[3] && <Num v={h[3]} />}</li>)}{!hits.length && <li className="none">مفيش نتائج</li>}</ul>
    </dialog>
  );
}
createRoot(document.getElementById('root')).render(<App />);
