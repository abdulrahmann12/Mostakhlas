import { type Session, loginSchema } from '@mostakhlas/shared';
import { api } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { useSession } from '../../shared/session.tsx';
import { ErrorNote } from '../../shared/ui/feedback.tsx';
import { PasswordField, TextField } from '../../shared/ui/fields.tsx';
import { useForm } from '../../shared/useForm.ts';
import { Gate } from './Gate.tsx';

export function LoginPage() {
  const { t } = useI18n(), { setSession } = useSession();
  const f = useForm(loginSchema, { email: '', password: '' }, async (values) => setSession(await api.post<Session>('/auth/login', values)));
  return (
    <Gate title={t.auth.welcome} intro={t.auth.intro}>
      <form className="fields" {...f.form}>
        <TextField {...f.field('email')} label={t.fields.email} type="email" dir="ltr" autoComplete="username" autoFocus />
        <PasswordField {...f.field('password')} label={t.fields.password} autoComplete="current-password" />
        <ErrorNote code={f.error} />
        <button className="primary" disabled={f.busy}>{t.auth.signIn}</button>
        <p className="hint">{t.auth.forgot}</p>
      </form>
    </Gate>
  );
}
