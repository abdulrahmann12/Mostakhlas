import type { FieldError } from '@mostakhlas/shared';
import { Eye, EyeOff } from 'lucide-react';
import { type InputHTMLAttributes, type ReactNode, useId, useState } from 'react';
import { useI18n } from '../i18n/index.tsx';

export interface Bound<V> { name: string; value: V; error?: FieldError; onChange(value: V): void; onBlur(): void }
export interface Common { label: string; hint?: string; optional?: boolean }

export const useFieldId = useId;
export function Field({ id, label, hint, optional, error, children }: Common & { id: string; error?: FieldError; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="field">
      <label htmlFor={id}>{label}{optional && <small> ({t.common.optional})</small>}</label>
      {children}
      {error ? <p className="field-error" id={id + '-note'}>{t.fieldErrors[error] ?? t.fieldErrors.invalid}</p> : hint && <p className="hint" id={id + '-note'}>{hint}</p>}
    </div>
  );
}
export const describe = (id: string, error?: FieldError, hint?: string) => ({ id, 'aria-invalid': !!error, 'aria-describedby': error || hint ? id + '-note' : undefined });

type TextProps = Bound<string | null | undefined> & Common & Pick<InputHTMLAttributes<HTMLInputElement>, 'type' | 'autoComplete' | 'autoFocus' | 'dir' | 'inputMode' | 'min' | 'max'>;
export function TextField({ value, error, onChange, onBlur, name, label, hint, optional, ...input }: TextProps) {
  const id = useId();
  return <Field {...{ id, label, hint, optional, error }}><input {...input} {...describe(id, error, hint)} name={name} value={value ?? ''} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} /></Field>;
}
export function PasswordField({ value, error, onChange, onBlur, name, label, hint, ...input }: TextProps) {
  const id = useId(), { t } = useI18n(), [shown, setShown] = useState(false), Icon = shown ? EyeOff : Eye;
  return (
    <Field {...{ id, label, hint, error }}>
      <div className="with-button">
        <input {...input} {...describe(id, error, hint)} type={shown ? 'text' : 'password'} dir="ltr" name={name} value={value ?? ''} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} />
        <button type="button" className="icon" aria-label={shown ? t.auth.hide : t.auth.show} onClick={() => setShown(!shown)}><Icon /></button>
      </div>
    </Field>
  );
}
export function TextArea({ value, error, onChange, onBlur, name, label, hint, optional }: Bound<string | null | undefined> & Common) {
  const id = useId();
  return <Field {...{ id, label, hint, optional, error }}><textarea {...describe(id, error, hint)} rows={3} name={name} value={value ?? ''} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} /></Field>;
}
export interface Option<V> { value: V; label: string }
export function SelectField<V extends string | number>({ value, error, onChange, onBlur, name, label, hint, optional, options, emptyLabel }: Bound<V | null | undefined> & Common & { options: Option<V>[]; emptyLabel?: string }) {
  const id = useId(), { t } = useI18n();
  return (
    <Field {...{ id, label, hint, optional, error }}>
      <select {...describe(id, error, hint)} name={name} value={value ?? ''} onBlur={onBlur} onChange={(e) => onChange(options.find((o) => String(o.value) === e.target.value)?.value ?? null)}>
        {(emptyLabel || value == null) && <option value="" disabled={!emptyLabel}>{emptyLabel ?? t.common.choose}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Field>
  );
}
export function ChoiceField<V extends string>({ value, error, onChange, name, label, options }: Bound<V> & Common & { options: Option<V>[] }) {
  const { t } = useI18n();
  return (
    <fieldset className="field">
      <legend>{label}</legend>
      <div className="segments">{options.map((o) => <label key={o.value}><input type="radio" name={name} checked={o.value === value} aria-invalid={!!error} onChange={() => onChange(o.value)} /><span>{o.label}</span></label>)}</div>
      {error && <p className="field-error">{t.fieldErrors[error]}</p>}
    </fieldset>
  );
}
export function SwitchField({ value, onChange, label, name, disabled }: Bound<boolean> & Common & { disabled?: boolean }) {
  return <label className="switch"><input type="checkbox" role="switch" name={name} checked={value} disabled={disabled} onChange={(e) => onChange(e.target.checked)} /><span>{label}</span></label>;
}
