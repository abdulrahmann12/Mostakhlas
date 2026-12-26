import { LOCALES, type Session, profileSchema } from '@mostakhlas/shared';
import { useState } from 'react';
import { api } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { useSession, useSignedIn } from '../../shared/session.tsx';
import { ErrorNote, useToast } from '../../shared/ui/feedback.tsx';
import { ChoiceField, TextField } from '../../shared/ui/fields.tsx';
import { PageHead } from '../../shared/ui/page.tsx';
import { useForm } from '../../shared/useForm.ts';
import { PasswordForm } from './PasswordForm.tsx';

export function AccountPage() {
  const { t } = useI18n(), { user } = useSignedIn(), { setSession } = useSession(), toast = useToast(), [formKey, setFormKey] = useState(0);
  return (
    <>
      <PageHead title={t.auth.profile} about={user.email} />
      <div className="narrow">
        <section className="card pad stack"><h2>{t.auth.myDetails}</h2><ProfileForm key={user.locale} /></section>
        <section className="card pad stack"><h2>{t.auth.changePassword}</h2><PasswordForm key={formKey} onDone={(s) => { setSession(s); setFormKey(formKey + 1); toast(t.auth.passwordChanged); }} /></section>
      </div>
    </>
  );
}
function ProfileForm() {
  const { t } = useI18n(), { user } = useSignedIn(), { setSession } = useSession(), toast = useToast();
  const f = useForm(profileSchema, { name: user.name, locale: user.locale }, async (values) => { setSession(await api.put<Session>('/auth/me', values)); toast(t.common.saved); });
  return (
    <form className="fields" {...f.form}>
      <TextField {...f.field('name')} label={t.fields.name} autoComplete="name" />
      <ChoiceField {...f.field('locale')} label={t.fields.locale} options={LOCALES.map((value) => ({ value, label: t.locales[value] }))} />
      <ErrorNote code={f.error} />
      <div><button className="primary" disabled={f.busy || !f.dirty}>{t.common.save}</button></div>
    </form>
  );
}
