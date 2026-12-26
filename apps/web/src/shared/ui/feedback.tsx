import type { ErrorCode } from '@mostakhlas/shared';
import { CircleAlert, CircleCheck, type LucideIcon } from 'lucide-react';
import { type ReactNode, createContext, use, useCallback, useRef, useState } from 'react';
import { errorCode } from '../api.ts';
import { useI18n } from '../i18n/index.tsx';

export function ErrorNote({ code }: { code: ErrorCode | null }) {
  const { t } = useI18n();
  return code && <p className="error-note" role="alert"><CircleAlert />{t.errors[code] ?? t.errors.internal}</p>;
}
export function LoadError({ error, retry }: { error: unknown; retry: () => void }) {
  const { t } = useI18n();
  return <div className="empty"><p>{t.errors[errorCode(error)]}</p><button onClick={retry}>{t.common.retry}</button></div>;
}
export function Empty({ icon: Icon, text, children }: { icon?: LucideIcon; text: string; children?: ReactNode }) {
  return <div className="empty">{Icon && <span className="tile"><Icon /></span>}<p>{text}</p>{children}</div>;
}
export function Skeleton({ rows = 6 }: { rows?: number }) {
  const { t } = useI18n();
  return <div className="skeleton" role="status" aria-label={t.common.loading}>{Array.from({ length: rows }, (_, i) => <i key={i} />)}</div>;
}

const ToastContext = createContext<(text: string) => void>(() => {});
export const useToast = () => use(ToastContext);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [text, setText] = useState(''), timer = useRef(0);
  const show = useCallback((next: string) => { setText(next); clearTimeout(timer.current); timer.current = window.setTimeout(() => setText(''), 4500); }, []);
  return <ToastContext value={show}>{children}<div className="toast" role="status">{text && <p><CircleCheck />{text}</p>}</div></ToastContext>;
}
