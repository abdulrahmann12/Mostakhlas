import { type ErrorCode, type FieldError, fieldErrors } from '@mostakhlas/shared';
import { type FormEvent, useRef, useState } from 'react';
import type { z } from 'zod';
import { ApiError, errorCode } from './api.ts';

/** The values may be incomplete while someone is typing: an empty number is null.
 *  Checks the same schema as the server, and shows the server's own field errors in the same place. */
export function useForm<S extends z.ZodType, Values extends Record<string, unknown>>(schema: S, initial: Values, submit: (values: z.output<S>) => Promise<unknown>) {
  const [start, setStart] = useState(initial);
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
  /** Changes some fields. The ones that already show an error are checked again. */
  const patch = (changes: Partial<Values>) => {
    const next = { ...values, ...changes }, now = check(next);
    setValues(next);
    setFields(Object.fromEntries(Object.entries(fields).flatMap(([name, old]) => (name.split('.')[0]! in changes ? (now[name] ? [[name, now[name]]] : []) : [[name, old]]))));
  };
  const set = <K extends keyof Values & string>(name: K, value: Values[K]) => patch({ [name]: value } as unknown as Partial<Values>);
  /** Starts again from new values, with nothing marked as changed. */
  const reset = (next: Values) => { setStart(next); setValues(next); setFields({}); setError(null); };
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
  return { values, set, patch, reset, field, error, fields, busy, dirty: JSON.stringify(values) !== JSON.stringify(start), form: { ref: element, onSubmit, noValidate: true } };
}
