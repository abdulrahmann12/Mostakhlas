import { useEffect, useState } from 'react';
import { latinDigits } from '../text.ts';
import { type Bound, type Common, Field, describe, useFieldId } from './fields.tsx';

/** Only what a number can contain, so a wrong one cannot be typed. */
const clean = (text: string, signed: boolean, decimals: number) => {
  const digits = latinDigits(text).replace(/٫/g, '.').replace(/[^\d.]/g, ''), [whole = '', ...rest] = digits.split('.');
  return (signed && text.trim().startsWith('-') ? '-' : '') + whole.slice(0, 12) + (rest.length && decimals ? '.' + rest.join('').slice(0, decimals) : '');
};

type NumberProps = Bound<number | null> & Common & { signed?: boolean; large?: boolean; autoFocus?: boolean; unit?: string; decimals?: number; /** Whole units in one shown unit: 100 for money. */ scale?: number };
/** A number typed with Arabic or English digits. */
export function NumberField({ value, error, onChange, onBlur, name, label, hint, optional, signed = false, large, autoFocus, unit, decimals = 2, scale = 1 }: NumberProps) {
  const id = useFieldId(), show = (v: number | null) => (v === null ? '' : String(v / scale)), [text, setText] = useState(show(value));
  const parse = (typed: string) => (/\d/.test(typed) ? (scale === 1 ? Number(typed) : Math.round(Number(typed) * scale)) : null);
  useEffect(() => { if (parse(text) !== value) setText(show(value)); }, [value]);
  return (
    <Field {...{ id, label, hint, optional, error }}>
      <div className={large ? 'money-input large' : 'money-input'}>
        <input {...describe(id, error, hint)} name={name} inputMode={signed ? 'text' : 'decimal'} dir="ltr" autoComplete="off" autoFocus={autoFocus} value={text} onBlur={onBlur} onChange={(e) => { const next = clean(e.target.value, signed, decimals); setText(next); onChange(parse(next)); }} />
        {unit && <span>{unit}</span>}
      </div>
    </Field>
  );
}
/** Shows pounds, gives piasters. */
export const MoneyField = (props: Omit<NumberProps, 'scale' | 'decimals'>) => <NumberField {...props} scale={100} />;
