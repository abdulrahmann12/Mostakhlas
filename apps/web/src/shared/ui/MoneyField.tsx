import { useEffect, useState } from 'react';
import { latinDigits } from '../text.ts';
import { type Bound, type Common, Field, describe, useFieldId } from './fields.tsx';

/** Only what a money amount can contain, so a wrong one cannot be typed. */
const clean = (text: string, signed: boolean) => {
  const digits = latinDigits(text).replace(/٫/g, '.').replace(/[^\d.]/g, ''), [whole = '', ...rest] = digits.split('.');
  return (signed && text.trim().startsWith('-') ? '-' : '') + whole.slice(0, 12) + (rest.length ? '.' + rest.join('').slice(0, 2) : '');
};
const parse = (text: string) => (/\d/.test(text) ? Math.round(Number(text) * 100) : null);

/** Shows pounds, gives piasters. */
export function MoneyField({ value, error, onChange, onBlur, name, label, hint, optional, signed = false, large, autoFocus, unit }: Bound<number | null> & Common & { signed?: boolean; large?: boolean; autoFocus?: boolean; unit?: string }) {
  const id = useFieldId(), [text, setText] = useState(value === null ? '' : String(value / 100));
  useEffect(() => { if (parse(text) !== value) setText(value === null ? '' : String(value / 100)); }, [value]);
  return (
    <Field {...{ id, label, hint, optional, error }}>
      <div className={large ? 'money-input large' : 'money-input'}>
        <input {...describe(id, error, hint)} name={name} inputMode={signed ? 'text' : 'decimal'} dir="ltr" autoComplete="off" autoFocus={autoFocus} value={text} onBlur={onBlur} onChange={(e) => { const next = clean(e.target.value, signed); setText(next); onChange(parse(next)); }} />
        {unit && <span>{unit}</span>}
      </div>
    </Field>
  );
}
