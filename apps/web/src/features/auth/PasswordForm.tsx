import { type Session, changePasswordSchema } from '@mostakhlas/shared';
import { api } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { ErrorNote } from '../../shared/ui/feedback.tsx';
import { PasswordField } from '../../shared/ui/fields.tsx';
import { useForm } from '../../shared/useForm.ts';

export function PasswordForm({ onDone }: { onDone: (session: Session) => void }) {
  const { t } = useI18n();
  const f = useForm(changePasswordSchema, { current: '', next: '', confirm: '' }, async (values) => onDone(await api.post<Session>('/auth/password', values)));
  return (
    <form className="fields" {...f.form}>
      <PasswordField {...f.field('current')} label={t.fields.current} autoComplete="current-password" />
      <PasswordField {...f.field('next')} label={t.fields.next} hint={t.auth.passwordHint} autoComplete="new-password" />
      <PasswordField {...f.field('confirm')} label={t.fields.confirm} autoComplete="new-password" />
      <ErrorNote code={f.error} />
      <div><button className="primary" disabled={f.busy}>{t.auth.changePassword}</button></div>
    </form>
  );
}
