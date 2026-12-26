import { Component, createContext, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, MoreHorizontal, Plus, X } from 'lucide-react';
import { TYPES, find } from '../../shared/index.js';

export const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

const pad = (n) => String(n).padStart(2, '0');
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const money = (p) => (p / 100).toLocaleString('en-US', { minimumFractionDigits: p % 100 ? 2 : 0, maximumFractionDigits: 2 });
const D = (o) => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { timeZone: 'UTC', ...o });
const day = D({ day: 'numeric', month: 'short' }), full = D({ day: 'numeric', month: 'long', year: 'numeric' }), mon = D({ month: 'long' }), monY = D({ month: 'long', year: 'numeric' });
export const fmtDay = (d) => day.format(new Date(d));
export const fmtDate = (d) => full.format(new Date(d));
export const fmtMonth = (m) => mon.format(new Date(m + '-01'));
export const fmtMonthYear = (m) => monY.format(new Date(m + '-01'));
export const monthEnd = (m) => { const [y, n] = m.split('-').map(Number); return `${m}-${pad(new Date(Date.UTC(y, n, 0)).getUTCDate())}`; };

export const sum = (l, f) => l.reduce((a, x) => a + f(x), 0);
export const name = (list, id) => find(list, id)?.name || '';
export const where = (s, t) => [name(s.projects, t.projectId), name(s.workItems, t.workItemId) || name(s.categories, t.categoryId), name(s.parties, t.partyId)].filter(Boolean).join('، ');
export const txTitle = (t) => t.description || TYPES[t.type].label;
const DIGITS = '٠١٢٣٤٥٦٧٨٩';
/** Makes search forgiving: أ and ا, ة and ه, ى and ي, and both kinds of digits match. */
export const norm = (t) => t.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[٠-٩]/g, (d) => DIGITS.indexOf(d)).toLowerCase();
/** Text from a money box to piasters. Accepts Arabic digits. */
export const typed = (v, signed) => v.replace(/[٠-٩]/g, (d) => DIGITS.indexOf(d)).replace('٫', '.').replace(/٬/g, '').replace(signed ? /[^\d.,-]/g : /[^\d.,]/g, '');
export const toPiasters = (v) => Math.round(Number(String(v).replace(/,/g, '')) * 100) || 0;

export const go = (hash) => { location.hash = hash; };
export const Num = ({ v, className = '', blank }) => (blank && !v ? null : <bdi dir="ltr" className={'num ' + className}>{money(v)}</bdi>);
export const Pct = ({ v }) => (!Number.isFinite(v) ? <span className="muted">غير محدد</span> : <bdi dir="ltr" className="num">{Math.round(v)}%</bdi>);

export function Bar({ value, max, label }) {
  const pct = max ? (value / max) * 100 : value ? 101 : 0;
  return <span className={'bar' + (pct > 100 ? ' over' : '')} role="img" aria-label={label || `${Math.round(pct)}%`}><i style={{ width: Math.min(100, pct) + '%' }} /></span>;
}

export const Page = ({ title, back, children, action, note }) => (
  <>
    <header className="page-head">
      <div>
        {back && <a className="back" href={'#' + back[0]}>{back[1]}</a>}
        <h1>{title}</h1>
        {note && <p className="muted">{note}</p>}
      </div>
      {action}
    </header>
    {children}
  </>
);
export const Section = ({ title, aside, children }) => <section><div className="sec-head"><h2>{title}</h2>{aside}</div>{children}</section>;
export const Figures = ({ items }) => (
  <dl className="figures">{items.filter(Boolean).map(([label, value, tone, hint]) => (
    <div key={label}><dt>{label}</dt><dd className={tone || ''}>{typeof value === 'number' ? <Num v={value} /> : value}</dd>{hint && <small>{hint}</small>}</div>
  ))}</dl>
);
export const Tabs = ({ value, onChange, options, label }) => (
  <div className="tabs" role="group" aria-label={label}>{options.map(([id, text]) => (
    <button type="button" key={id} aria-pressed={value === id} onClick={() => onChange(id)}>{text}</button>
  ))}</div>
);
export const Empty = ({ children, action }) => <div className="empty"><p>{children}</p>{action}</div>;

/** Side panel. With `dirty`, closing asks first so typed data is not lost. */
export function Sheet({ title, onClose, dirty, children }) {
  const ref = useRef(null);
  const [ask, setAsk] = useState(false);
  useEffect(() => { ref.current.showModal(); }, []);
  const leave = () => (dirty ? setAsk(true) : ref.current.close());
  return (
    <dialog ref={ref} className="side" aria-label={title} onClose={onClose} onCancel={(e) => { if (e.target === ref.current && dirty) { e.preventDefault(); setAsk(true); } }} onMouseDown={(e) => { if (e.target === ref.current) leave(); }}>
      <div className="sheet">
        <header><h2>{title}</h2><button type="button" className="icon" aria-label="إغلاق" onClick={leave}><X /></button></header>
        {ask && <div className="leave" role="alert"><span>فيه بيانات لسه ما اتحفظتش</span><button type="button" onClick={() => setAsk(false)}>كمّل</button><button type="button" className="danger" onClick={() => ref.current.close()}>تجاهل البيانات</button></div>}
        {children}
      </div>
    </dialog>
  );
}
export function Confirm({ title, body, action = 'تأكيد', danger, run, onClose }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  useEffect(() => { ref.current.showModal(); }, []);
  return (
    <dialog ref={ref} className="confirm" aria-label={title} onClose={onClose} onMouseDown={(e) => { if (e.target === ref.current) ref.current.close(); }}>
      <div><h2>{title}</h2><p>{body}</p>{err && <p className="form-error" role="alert">{err}</p>}
        <footer><button className={danger ? 'danger' : 'primary'} disabled={busy} onClick={async () => { setBusy(true); try { await run(); ref.current?.close(); } catch (e) { setErr(e.message); setBusy(false); } }}>{action}</button><button onClick={() => ref.current.close()}>رجوع</button></footer></div>
    </dialog>
  );
}
/** Row actions. The list opens in the top layer, so scrolling tables never clip it. */
export function Menu({ items, label = 'إجراءات' }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const pop = useRef(null), btn = useRef(null);
  const list = items.filter(Boolean);
  if (!list.length) return null;
  const place = (e) => {
    if (e.newState !== 'open') return;
    const b = btn.current.getBoundingClientRect(), p = pop.current, w = p.offsetWidth, h = p.offsetHeight;
    p.style.left = Math.max(8, Math.min(b.left, innerWidth - w - 8)) + 'px';
    p.style.top = (b.bottom + h + 8 > innerHeight ? Math.max(8, b.top - h - 4) : b.bottom + 4) + 'px';
  };
  return (
    <span className="menu" onClick={(e) => e.stopPropagation()}>
      <button ref={btn} type="button" className="icon" aria-label={label} popoverTarget={id}><MoreHorizontal /></button>
      <span ref={pop} id={id} popover="auto" className="pop" onToggle={place}>
        {list.map(([text, fn, Icon, danger]) => <button key={text} type="button" className={danger ? 'neg' : ''} onClick={() => { pop.current.hidePopover(); fn(); }}>{Icon && <Icon />}{text}</button>)}
      </span>
    </span>
  );
}
/** Searchable dropdown. With onCreate, a name that does not exist can be added on the spot. */
export function Combo({ id, value, onChange, options, placeholder = 'اختار أو ابحث', onCreate, disabled }) {
  const [open, setOpen] = useState(false), [q, setQ] = useState(''), [at, setAt] = useState(0), [busy, setBusy] = useState(false);
  const list = useRef(null);
  const chosen = options.find((o) => o[0] === value);
  const hits = useMemo(() => options.filter((o) => norm(o[1] + ' ' + (o[2] || '')).includes(norm(q.trim()))), [options, q]);
  const canAdd = onCreate && q.trim() && !options.some((o) => o[1] === q.trim());
  const count = hits.length + (canAdd ? 1 : 0);
  const show = () => { if (disabled || open) return; setOpen(true); setQ(''); setAt(Math.max(0, options.findIndex((o) => o[0] === value))); };
  const choose = async (i) => {
    if (i < hits.length) { onChange(hits[i][0]); setOpen(false); return; }
    if (!canAdd || busy) return;
    setBusy(true);
    try { onChange(await onCreate(q.trim())); setOpen(false); } catch { /* the caller shows the message */ }
    setBusy(false);
  };
  useEffect(() => { if (open) list.current?.children[at]?.scrollIntoView({ block: 'nearest' }); }, [open, at]);
  useEffect(() => { if (open) list.current?.scrollIntoView({ block: 'nearest' }); }, [open]);
  const key = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!open) show(); else if (count) setAt((at + (e.key === 'ArrowDown' ? 1 : count - 1)) % count); }
    else if (e.key === 'Enter' && open) { e.preventDefault(); if (count) choose(Math.min(at, count - 1)); }
    else if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); setOpen(false); }
  };
  return (
    <div className="combo">
      <input id={id} role="combobox" aria-expanded={open} aria-controls={id + '-list'} aria-activedescendant={open && count ? id + '-' + at : undefined} autoComplete="off" disabled={disabled}
        value={open ? q : chosen?.[1] || ''} placeholder={open && chosen ? chosen[1] : placeholder} onFocus={show} onClick={show} onBlur={() => setOpen(false)} onKeyDown={key} onChange={(e) => { setOpen(true); setQ(e.target.value); setAt(0); }} />
      <ChevronDown aria-hidden="true" />
      {open && <ul ref={list} id={id + '-list'} role="listbox" onMouseDown={(e) => e.preventDefault()}>
        {hits.map((o, i) => <li key={o[0]} id={id + '-' + i} role="option" aria-selected={o[0] === value} className={i === at ? 'at' : ''} onMouseEnter={() => setAt(i)} onClick={() => choose(i)}><span>{o[1]}</span>{o[2] && <small>{o[2]}</small>}</li>)}
        {canAdd && <li id={id + '-' + hits.length} role="option" aria-selected="false" className={'add' + (at === hits.length ? ' at' : '')} onMouseEnter={() => setAt(hits.length)} onClick={() => choose(hits.length)}><Plus /> إضافة «{q.trim()}»</li>}
        {!count && <li className="none">{onCreate ? 'اكتب اسم جديد لإضافته' : 'مفيش نتائج'}</li>}
      </ul>}
    </div>
  );
}
export class Boundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <div className="empty"><p>الصفحة دي حصل فيها مشكلة.</p><button onClick={() => { location.hash = 'home'; location.reload(); }}>الرجوع للرئيسية</button></div> : this.props.children; }
}
export const Field = ({ id, label, error, children, hint }) => (
  <div className={'field' + (error ? ' bad' : '')}>
    <label htmlFor={id}>{label}</label>{children}
    {error ? <small role="alert">{error}</small> : hint ? <small>{hint}</small> : null}
  </div>
);
export const Select = ({ id, value, onChange, options, placeholder = 'اختار' }) => (
  <select id={id} value={value || ''} onChange={(e) => onChange(e.target.value)}>
    <option value="" disabled>{placeholder}</option>
    {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
  </select>
);
