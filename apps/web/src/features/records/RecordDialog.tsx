import type { ErrorCode } from '@mostakhlas/shared';
import type { ComponentProps, ReactNode } from 'react';
import { useI18n } from '../../shared/i18n/index.tsx';
import { Dialog } from '../../shared/ui/Dialog.tsx';
import { ErrorNote } from '../../shared/ui/feedback.tsx';

interface FormState { form: ComponentProps<'form'>; busy: boolean; dirty: boolean; error: ErrorCode | null }

/** A form in a dialog, with Save and Cancel. */
export function RecordDialog({ title, state, onClose, children }: { title: string; state: FormState; onClose: () => void; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <Dialog title={title} dirty={state.dirty} onClose={onClose}>
      <form className="fields" {...state.form}>
        {children}
        <ErrorNote code={state.error} />
        <footer><button className="primary" disabled={state.busy}>{t.common.save}</button><button type="button" onClick={onClose}>{t.common.cancel}</button></footer>
      </form>
    </Dialog>
  );
}
