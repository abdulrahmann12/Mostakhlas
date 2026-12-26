import { LOCALES, type User, userSchema } from '@mostakhlas/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { useSignedIn } from '../../shared/session.tsx';
import { ChoiceField, SelectField, SwitchField, TextField } from '../../shared/ui/fields.tsx';
import { useForm } from '../../shared/useForm.ts';
import { RecordDialog } from '../records/RecordDialog.tsx';

interface RoleOption { id: number; nameAr: string; nameEn: string }

/** onDone receives the temporary password of a new user. */
export function UserForm({ user, onDone, onClose }: { user: User | null; onDone: (temporaryPassword?: string) => void; onClose: () => void }) {
  const { t, pick, locale } = useI18n(), own = useSignedIn().user.id === user?.id;
  const roles = useQuery({ queryKey: ['role-options'], queryFn: () => api.get<RoleOption[]>('/users/role-options') }).data ?? [];
  const start = { name: user?.name ?? '', email: user?.email ?? '', roleId: user?.roleId as number, locale: user?.locale ?? locale, isActive: user?.isActive ?? true };
  const f = useForm(userSchema, start, async (values) => {
    if (user) { await api.put(`/users/${user.id}`, { ...values, version: user.version }); onDone(); } else onDone((await api.post<{ temporaryPassword: string }>('/users', values)).temporaryPassword);
  });
  const roleId = f.field('roleId');
  return (
    <RecordDialog title={user ? t.users.edit : t.addNew.users} state={f} onClose={onClose}>
      <TextField {...f.field('name')} label={t.fields.name} autoFocus />
      <TextField {...f.field('email')} label={t.fields.email} type="email" dir="ltr" />
      {!own && <SelectField {...roleId} onChange={(value) => { if (value) roleId.onChange(value); }} label={t.fields.roleId} options={roles.map((r) => ({ value: r.id, label: pick(r.nameAr, r.nameEn) }))} />}
      <ChoiceField {...f.field('locale')} label={t.fields.locale} options={LOCALES.map((value) => ({ value, label: t.locales[value] }))} />
      {user && !own && <SwitchField {...f.field('isActive')} label={t.users.canSignIn} />}
    </RecordDialog>
  );
}
