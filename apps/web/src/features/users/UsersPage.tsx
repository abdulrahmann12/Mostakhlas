import type { Page, User } from '@mostakhlas/shared';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { api, queryString } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { useSession, useSignedIn } from '../../shared/session.tsx';
import { ConfirmDialog } from '../../shared/ui/Dialog.tsx';
import { Empty, LoadError, Skeleton, useToast } from '../../shared/ui/feedback.tsx';
import { DataTable, PageHead, Pager, SearchBox, Tabs, useListState } from '../../shared/ui/page.tsx';
import { PasswordDialog } from './PasswordDialog.tsx';
import { UserForm } from './UserForm.tsx';

const PAGE_SIZE = 25;

export function UsersPage() {
  const { t, pick, dateTime } = useI18n(), { can } = useSession(), me = useSignedIn().user, client = useQueryClient(), toast = useToast(), list = useListState();
  const [editing, setEditing] = useState<User | 'new' | null>(null), [resetting, setResetting] = useState<User | null>(null), [password, setPassword] = useState<string | null>(null);
  const path = '/users' + queryString({ q: list.q, page: list.page, pageSize: PAGE_SIZE, archived: list.archived });
  const { data, error, refetch, isPlaceholderData } = useQuery({ queryKey: ['users', path], queryFn: () => api.get<Page<User>>(path), placeholderData: keepPreviousData });
  const refresh = () => client.invalidateQueries();

  const reset = async (user: User) => {
    const { temporaryPassword } = await api.post<{ temporaryPassword: string }>(`/users/${user.id}/reset-password`);
    setResetting(null); setPassword(temporaryPassword); void refresh();
  };
  return (
    <>
      <PageHead title={t.modules.users} about={t.about.users}>{can('users.create') && <button className="primary" onClick={() => setEditing('new')}><Plus />{t.addNew.users}</button>}</PageHead>
      <section className="card">
        <div className="toolbar"><SearchBox list={list} /><Tabs label={t.fields.isActive} value={list.archived ? 'true' : ''} options={[{ value: '', label: t.common.active }, { value: 'true', label: t.users.stoppedTab }]} onChange={(archived) => list.set({ archived })} /></div>
        {error && !data ? <LoadError error={error} retry={() => void refetch()} /> : !data ? <Skeleton /> : !data.items.length ? <Empty text={list.q ? t.common.noMatches : t.users.emptyStopped} /> : (
          <>
            <DataTable rows={data.items} dim={isPlaceholderData} columns={[
              { key: 'name', label: t.fields.name, cell: (u) => <strong>{u.name}</strong> },
              { key: 'email', label: t.fields.email, cell: (u) => <bdi>{u.email}</bdi> },
              { key: 'role', label: t.fields.role, cell: (u) => <span className="badge">{pick(u.roleNameAr, u.roleNameEn)}</span> },
              { key: 'login', label: t.fields.lastLogin, cell: (u) => (u.mustChangePassword ? t.users.waiting : u.lastLoginAt ? dateTime(u.lastLoginAt) : t.common.never) },
            ]} actions={can('users.edit') ? (u) => (
              <>
                {u.id !== me.id && u.isActive && <button className="icon" title={t.users.newPassword} aria-label={`${t.users.newPassword}: ${u.name}`} onClick={() => setResetting(u)}><KeyRound /></button>}
                <button className="icon" title={t.common.edit} aria-label={`${t.common.edit}: ${u.name}`} onClick={() => setEditing(u)}><Pencil /></button>
              </>
            ) : undefined} />
            <Pager list={list} total={data.total} pageSize={PAGE_SIZE} />
          </>
        )}
      </section>
      {editing && <UserForm user={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onDone={(temporary) => { setEditing(null); void refresh(); if (temporary) setPassword(temporary); else toast(t.common.saved); }} />}
      {resetting && <ConfirmDialog title={t.users.resetTitle(resetting.name)} note={t.users.resetNote} action={t.users.reset} onClose={() => setResetting(null)} onConfirm={() => reset(resetting)} />}
      {password && <PasswordDialog password={password} onClose={() => setPassword(null)} />}
    </>
  );
}
