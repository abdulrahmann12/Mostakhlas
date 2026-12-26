import type { Page, Permission, Stored } from '@mostakhlas/shared';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { type LucideIcon, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { api, errorCode, queryString } from '../../shared/api.ts';
import type { Dictionary } from '../../shared/i18n/ar.ts';
import { Link } from 'react-router';
import { useI18n } from '../../shared/i18n/index.tsx';
import { useSession } from '../../shared/session.tsx';
import { ConfirmDialog } from '../../shared/ui/Dialog.tsx';
import { Empty, LoadError, Skeleton, useToast } from '../../shared/ui/feedback.tsx';
import { type Column, DataTable, type ListState, PageHead, Pager, SearchBox, Tabs, useListState } from '../../shared/ui/page.tsx';

export type RecordModule = 'projects' | 'clients' | 'parties' | 'workItems' | 'categories';
interface Props<T> {
  module: RecordModule;
  endpoint: string;
  icon: LucideIcon;
  nameOf: (row: T) => string;
  /** Where the name leads. Without it, the name opens the form. */
  href?: (row: T) => string | null;
  columns: Column<T>[];
  /** Other words where archiving means something else, like closing a project. */
  words?: Partial<Pick<Dictionary['common'], 'archived' | 'restore' | 'restored' | 'deleteNote' | 'movedToArchive' | 'emptyArchive'>>;
  filters?: (list: ListState) => ReactNode;
  form: (props: { row: T | null; onDone: () => void; onClose: () => void }) => ReactNode;
}
const PAGE_SIZE = 25;

/** The list page shared by all simple records: search, add, edit, delete, archive and restore. */
export function RecordsPage<T extends Stored>({ module, endpoint, icon, nameOf, href, columns, filters, form, words }: Props<T>) {
  const { t: all } = useI18n(), t = { ...all, common: { ...all.common, ...words } }, { can } = useSession(), client = useQueryClient(), toast = useToast(), list = useListState();
  const [editing, setEditing] = useState<T | 'new' | null>(null), [deleting, setDeleting] = useState<T | null>(null);
  const allowed = (action: string) => can(`${module}.${action}` as Permission);
  const path = endpoint + queryString({ q: list.q, page: list.page, pageSize: PAGE_SIZE, archived: list.archived, type: list.type });
  const { data, error, refetch, isPlaceholderData } = useQuery({ queryKey: [endpoint, path], queryFn: () => api.get<Page<T>>(path), placeholderData: keepPreviousData });
  const refresh = () => client.invalidateQueries();

  const restore = async (row: T) => {
    try { await api.post(`${endpoint}/${row.id}/restore`); await refresh(); toast(t.common.restored); } catch (e) { toast(errorCode(e) === 'validation' ? t.errors.conflict : t.errors[errorCode(e)]); }
  };
  const remove = async (row: T) => {
    const { result } = await api.delete<{ result: 'deleted' | 'archived' }>(`${endpoint}/${row.id}`);
    setDeleting(null); await refresh(); toast(result === 'deleted' ? t.common.deleted : t.common.movedToArchive);
  };
  const add = allowed('create') && <button className="primary" onClick={() => setEditing('new')}><Plus />{t.addNew[module]}</button>;
  const name: Column<T> = { key: 'name', label: t.fields.name, cell: (row) => (href?.(row) ? <Link className="link" to={href(row)!}>{nameOf(row)}</Link> : allowed('edit') && !row.archivedAt ? <button className="name-button" onClick={() => setEditing(row)}>{nameOf(row)}</button> : <strong>{nameOf(row)}</strong>) };
  const actions = (row: T) => (row.archivedAt
    ? <button onClick={() => restore(row)}><RotateCcw />{t.common.restore}</button>
    : <>{allowed('edit') && <button className="icon" title={t.common.edit} aria-label={`${t.common.edit}: ${nameOf(row)}`} onClick={() => setEditing(row)}><Pencil /></button>}{allowed('delete') && <button className="icon" title={t.common.delete} aria-label={`${t.common.delete}: ${nameOf(row)}`} onClick={() => setDeleting(row)}><Trash2 /></button>}</>);

  return (
    <>
      <PageHead title={t.modules[module]} about={t.about[module]}>{add}</PageHead>
      <section className="card">
        <div className="toolbar">
          <SearchBox list={list} />
          {filters?.(list)}
          {allowed('delete') && <Tabs label={t.fields.isActive} value={list.archived ? 'true' : ''} options={[{ value: '', label: t.common.active }, { value: 'true', label: t.common.archived }]} onChange={(archived) => list.set({ archived })} />}
        </div>
        {error && !data ? <LoadError error={error} retry={() => void refetch()} /> : !data ? <Skeleton /> : data.items.length ? (
          <><DataTable columns={[name, ...columns]} rows={data.items} dim={isPlaceholderData} actions={allowed('edit') || allowed('delete') ? actions : undefined} /><Pager list={list} total={data.total} pageSize={PAGE_SIZE} /></>
        ) : list.q || list.type || list.page > 1 ? <Empty text={t.common.noMatches}><button onClick={() => list.set({ q: '', type: '' })}>{t.common.clearSearch}</button></Empty>
          : list.archived ? <Empty text={t.common.emptyArchive} /> : <Empty icon={icon} text={t.empty[module]}>{add}</Empty>}
      </section>
      {editing && form({ row: editing === 'new' ? null : editing, onClose: () => setEditing(null), onDone: () => { setEditing(null); void refresh(); toast(t.common.saved); } })}
      {deleting && <ConfirmDialog danger title={t.common.deleteTitle(nameOf(deleting))} note={t.common.deleteNote} action={t.common.delete} onClose={() => setDeleting(null)} onConfirm={() => remove(deleting)} />}
    </>
  );
}
