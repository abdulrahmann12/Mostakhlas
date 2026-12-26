import { type ErrorCode, type FieldError, fieldErrors } from '@mostakhlas/shared';
import { type FormEvent, useRef, useState } from 'react';
import type { z } from 'zod';
import { ApiError, errorCode } from './api.ts';

/** Checks the same schema as the server, and shows the server's own field errors in the same place. */
export function useForm<S extends z.ZodType<Record<string, unknown>, Record<string, unknown>>>(schema: S, initial: z.input<S>, submit: (values: z.output<S>) => Promise<unknown>) {
  type Values = z.input<S>;
  const [start] = useState(initial);
  const [values, setValues] = useState<Values>(initial);
  const [fields, setFields] = useState<Record<string, FieldError>>({});
  const [error, setError] = useState<ErrorCode | null>(null);
  const [busy, setBusy] = useState(false);
  const element = useRef<HTMLFormElement>(null);

  const check = (next: Values) => { const r = schema.safeParse(next); return r.success ? {} : fieldErrors(r.error); };
  const showErrors = (next: Record<string, FieldError>) => {
    setFields(next);
    requestAnimationFrame(() => element.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus());
  };
  /** A field that already shows an error is checked again while typing. */
  const set = <K extends keyof Values & string>(name: K, value: Values[K]) => {
    const next = { ...values, [name]: value };
    setValues(next);
    if (fields[name]) { const { [name]: _old, ...rest } = fields, now = check(next)[name]; setFields(now ? { ...rest, [name]: now } : rest); }
  };
  const blur = (name: string) => {
    const now = check(values)[name];
    if (now && now !== 'required') setFields({ ...fields, [name]: now });
  };
  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const result = schema.safeParse(values);
    setError(null);
    if (!result.success) return showErrors(fieldErrors(result.error));
    setBusy(true);
    try { await submit(result.data); } catch (e) {
      if (!(e instanceof ApiError)) console.error(e);
      const wrong = e instanceof ApiError ? e.fields : {};
      if (Object.keys(wrong).length) showErrors(wrong); else setError(errorCode(e));
    } finally { setBusy(false); }
  };
  /** Everything a field component needs. */
  const field = <K extends keyof Values & string>(name: K) => ({ name, value: values[name], error: fields[name], onChange: (value: Values[K]) => set(name, value), onBlur: () => blur(name) });
  return { values, set, field, error, fields, busy, dirty: JSON.stringify(values) !== JSON.stringify(start), form: { ref: element, onSubmit, noValidate: true } };
}
