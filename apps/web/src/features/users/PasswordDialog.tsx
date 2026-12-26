import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../../shared/i18n/index.tsx';
import { Dialog } from '../../shared/ui/Dialog.tsx';

export function PasswordDialog({ password, onClose }: { password: string; onClose: () => void }) {
  const { t } = useI18n(), [copied, setCopied] = useState(false), Icon = copied ? Check : Copy;
  return (
    <Dialog title={t.users.newPassword} onClose={onClose}>
      <p className="muted">{t.users.temporary}</p>
      <div className="secret"><code>{password}</code><button type="button" onClick={() => navigator.clipboard.writeText(password).then(() => setCopied(true), () => {})}><Icon />{copied ? t.common.copied : t.common.copy}</button></div>
      <footer><button type="button" className="primary" onClick={onClose}>{t.users.done}</button></footer>
    </Dialog>
  );
}
