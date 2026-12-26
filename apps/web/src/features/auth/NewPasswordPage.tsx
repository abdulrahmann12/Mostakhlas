import { useI18n } from '../../shared/i18n/index.tsx';
import { useSession } from '../../shared/session.tsx';
import { Gate } from './Gate.tsx';
import { PasswordForm } from './PasswordForm.tsx';

/** Shown until a temporary password is replaced. */
export function NewPasswordPage() {
  const { t } = useI18n(), { setSession } = useSession();
  return <Gate title={t.auth.choosePassword} intro={t.auth.chooseIntro}><PasswordForm onDone={setSession} /></Gate>;
}
