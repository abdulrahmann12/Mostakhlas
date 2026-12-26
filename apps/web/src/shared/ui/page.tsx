import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useI18n } from '../i18n/index.tsx';

export function PageHead({ title, about, back, children }: { title: string; about?: string; back?: { to: string; label: string }; children?: ReactNode }) {
  const { t, locale } = useI18n(), Back = locale === 'ar' ? ChevronRight : ChevronLeft;
  useEffect(() => { document.title = `${title} · ${t.brand}`; }, [title, t]);
  return <>{back && <Link className="back" to={back.to}><Back />{back.label}</Link>}<header className="page-head"><div><h1>{title}</h1>{about && <p className="muted">{about}</p>}</div>{children && <div className="row">{children}</div>}</header></>;
}

/** Search text, page and tabs live in the address, so Back and shared links work. */
export function useListState() {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get('page')) || 1);
  const set = (changes: Record<string, string>) => setParams((old) => {
    const next = new URLSearchParams(old);
    for (const [key, value] of Object.entries({ page: '', ...changes })) if (value) next.set(key, value); else next.delete(key);
    return next;
  }, { replace: true });
  return { q: params.get('q') ?? '', page, archived: params.get('archived') === 'true', type: params.get('type') ?? '', get: (key: string) => params.get(key) ?? '', set };
}
export type ListState = ReturnType<typeof useListState>;

export function SearchBox({ list, placeholder }: { list: ListState; placeholder?: string }) {
  const { t } = useI18n(), [text, setText] = useState(list.q), label = placeholder ?? t.common.search;
  useEffect(() => { setText(list.q); }, [list.q]);
  useEffect(() => {
    if (text.trim() === list.q) return;
    const timer = setTimeout(() => list.set({ q: text.trim() }), 250);
    return () => clearTimeout(timer);
  }, [text]);
  return (
    <div className="search" role="search">
      <Search /><input type="search" maxLength={100} aria-label={label} placeholder={label} value={text} onChange={(e) => setText(e.target.value)} />
      {text && <button type="button" className="icon" aria-label={t.common.clearSearch} onClick={() => { setText(''); list.set({ q: '' }); }}><X /></button>}
    </div>
  );
}
export function Tabs<V extends string>({ value, options, onChange, label, full }: { full?: boolean; value: V; options: { value: V; label: string }[]; onChange: (value: V) => void; label: string }) {
  return <div className={full ? "tabs full" : "tabs"} role="group" aria-label={label}>{options.map((o) => <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>)}</div>;
}
export function Pager({ list, total, pageSize }: { list: ListState; total: number; pageSize: number }) {
  const { t, locale } = useI18n(), pages = Math.max(1, Math.ceil(total / pageSize));
  const [Previous, Next] = locale === 'ar' ? [ChevronRight, ChevronLeft] : [ChevronLeft, ChevronRight];
  return (
    <footer className="pager">
      <span>{t.common.results(total)}</span>
      {pages > 1 && <div className="row"><button className="icon" aria-label={t.common.previous} disabled={list.page <= 1} onClick={() => list.set({ page: String(list.page - 1) })}><Previous /></button><span>{t.common.page(list.page, pages)}</span><button className="icon" aria-label={t.common.next} disabled={list.page >= pages} onClick={() => list.set({ page: String(list.page + 1) })}><Next /></button></div>}
    </footer>
  );
}
export interface Column<T> { key: string; label: string; cell: (row: T) => ReactNode; /** Numbers line up at the end of the column. */ number?: boolean }
/** A table on wide screens; the same rows read as cards on a phone. */
export function DataTable<T extends { id: number }>({ columns, rows, actions, dim, faded, over, totals }: { faded?: (row: T) => boolean; /** Marks a row that passed its limit. */ over?: (row: T) => boolean; /** The last row, by column key. */ totals?: Record<string, ReactNode>; columns: Column<T>[]; rows: T[]; actions?: (row: T) => ReactNode; dim?: boolean }) {
  const { t } = useI18n();
  return (
    <table className={dim ? 'dim' : undefined}>
      <thead><tr>{columns.map((c) => <th key={c.key} scope="col" className={c.number ? 'number' : undefined}>{c.label}</th>)}{actions && <th><span className="hidden">{t.common.actions}</span></th>}</tr></thead>
      <tbody>{rows.map((row) => <tr key={row.id} className={faded?.(row) ? 'faded' : over?.(row) ? 'over' : undefined}>{columns.map((c) => { const cell = c.cell(row); return <td key={c.key} data-label={c.label} className={[c.number && 'number', !cell && 'blank'].filter(Boolean).join(' ') || undefined}>{cell}</td>; })}{actions && <td className="row-actions">{actions(row)}</td>}</tr>)}</tbody>
      {totals && <tfoot><tr>{columns.map((c) => <td key={c.key} data-label={c.label} className={[c.number && 'number', totals[c.key] == null && 'blank'].filter(Boolean).join(' ') || undefined}>{totals[c.key]}</td>)}{actions && <td className="blank" />}</tr></tfoot>}
    </table>
  );
}
