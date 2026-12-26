import { type Role, roleSchema } from '@mostakhlas/shared';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { useSession } from '../../shared/session.tsx';
import { ConfirmDialog } from '../../shared/ui/Dialog.tsx';
import { Empty, ErrorNote, LoadError, Skeleton, useToast } from '../../shared/ui/feedback.tsx';
import { TextField } from '../../shared/ui/fields.tsx';
import { PageHead } from '../../shared/ui/page.tsx';
import { useForm } from '../../shared/useForm.ts';
import { PermissionMatrix } from './PermissionMatrix.tsx';
import { useCanChange, useRoles } from './useRoles.ts';

export function RolePage() {
  const { t } = useI18n(), { id } = useParams(), { data, error, refetch } = useRoles();
  if (!id) return <RoleEditor role={null} />;
  if (!data) return error ? <LoadError error={error} retry={() => void refetch()} /> : <Skeleton />;
  const role = data.find((r) => String(r.id) === id);
  return role ? <RoleEditor key={role.id} role={role} /> : <Empty text={t.errors.not_found} />;
}

function RoleEditor({ role: opened }: { role: Role | null }) {
  // The role as it was when opened. A newer version must not slip in under old values.
  const [role] = useState(opened);
  const { t, pick, locale } = useI18n(), { can } = useSession(), canChange = useCanChange(), client = useQueryClient(), navigate = useNavigate(), toast = useToast(), [deleting, setDeleting] = useState(false);
  const editable = role ? can('roles.edit') && canChange(role) : true, Back = locale === 'ar' ? ArrowRight : ArrowLeft;
  const leave = async (message: string) => { await client.invalidateQueries(); toast(message); await navigate('/roles'); };
  const f = useForm(roleSchema, { nameAr: role?.nameAr ?? '', nameEn: role?.nameEn ?? '', permissions: role?.permissions ?? [] }, async (values) => {
    await (role ? api.put(`/roles/${role.id}`, { ...values, version: role.version }) : api.post('/roles', values));
    await leave(t.common.saved);
  });
  const note = role?.isAdmin ? t.roles.adminNote : role && can('roles.edit') && !editable ? t.roles.cannotEdit : undefined;
  return (
    <>
      <Link className="back" to="/roles"><Back />{t.modules.roles}</Link>
      <PageHead title={role ? pick(role.nameAr, role.nameEn) : t.addNew.roles} about={note}>
        {role && !role.key && can('roles.delete') && canChange(role) && <button className="danger-text" onClick={() => setDeleting(true)}><Trash2 />{t.common.delete}</button>}
      </PageHead>
      <form className="role-form" {...f.form}>
        {editable && <section className="card pad role-names"><TextField {...f.field('nameAr')} label={t.fields.nameAr} dir="rtl" /><TextField {...f.field('nameEn')} label={t.fields.nameEn} dir="ltr" /></section>}
        <PermissionMatrix value={f.values.permissions} grantable={can} onChange={editable ? (value) => f.set('permissions', value) : undefined} />
        {f.fields.permissions && <p className="field-error" role="alert">{t.fieldErrors[f.fields.permissions]}</p>}
        <ErrorNote code={f.error} />
        {editable && <div className="row"><button className="primary" disabled={f.busy || (!!role && !f.dirty)}>{t.common.save}</button><Link className="button" to="/roles">{t.common.cancel}</Link></div>}
      </form>
      {deleting && role && <ConfirmDialog danger title={t.common.deleteTitle(pick(role.nameAr, role.nameEn))} note={t.roles.people(role.userCount)} action={t.common.delete} onClose={() => setDeleting(false)} onConfirm={async () => { await api.delete(`/roles/${role.id}`); await leave(t.common.deleted); }} />}
    </>
  );
}
