import type { ErrorCode } from '@mostakhlas/shared';
import { X } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { errorCode } from '../api.ts';
import { useI18n } from '../i18n/index.tsx';
import { ErrorNote } from './feedback.tsx';

interface DialogProps { title: string; onClose: () => void; children: ReactNode; /** Ask before closing, because something was typed. */ dirty?: boolean; /** Room for a table of lines. */ wide?: boolean }

export function Dialog({ title, onClose, dirty = false, wide, children }: DialogProps) {
  const { t } = useI18n(), ref = useRef<HTMLDialogElement>(null), id = useId(), [asking, setAsking] = useState(false);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  const leave = () => (dirty ? setAsking(true) : onClose());
  return (
    <dialog ref={ref} className={wide ? 'wide' : undefined} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); leave(); }} onMouseDown={(e) => { if (e.target === ref.current) leave(); }}>
      <div className="dialog-body">
        <header><h2 id={id}>{title}</h2><button type="button" className="icon" aria-label={t.common.close} onClick={leave}><X /></button></header>
        {asking && (
          <div className="ask" role="alert">
            <p>{t.common.unsaved}</p>
            <div className="row"><button type="button" onClick={() => setAsking(false)}>{t.common.keepEditing}</button><button type="button" className="danger-text" onClick={onClose}>{t.common.discard}</button></div>
          </div>
        )}
        {children}
      </div>
    </dialog>
  );
}

export function ConfirmDialog({ title, note, action, danger, onConfirm, onClose }: { title: string; note: string; action: string; danger?: boolean; onConfirm: () => Promise<unknown>; onClose: () => void }) {
  const { t } = useI18n(), [busy, setBusy] = useState(false), [error, setError] = useState<ErrorCode | null>(null);
  const run = async () => { setBusy(true); setError(null); try { await onConfirm(); } catch (e) { setError(errorCode(e)); setBusy(false); } };
  return (
    <Dialog title={title} onClose={onClose}>
      <p className="muted">{note}</p>
      <ErrorNote code={error} />
      <footer><button type="button" className={danger ? 'danger' : 'primary'} disabled={busy} onClick={run}>{action}</button><button type="button" onClick={onClose}>{t.common.cancel}</button></footer>
    </Dialog>
  );
}
