import { z } from 'zod';

/** Field errors are codes. The website turns them into Arabic or English. */
export type FieldError = 'required' | 'too_long' | 'invalid' | 'invalid_email' | 'invalid_phone' | 'password_short' | 'password_mismatch' | 'password_same' | 'password_wrong' | 'duplicate' | 'permission_unknown' | 'parent_invalid' | 'date_range' | 'amount_invalid' | 'project_closed' | 'locked';
export type ErrorCode = 'validation' | 'unauthenticated' | 'bad_credentials' | 'locked_out' | 'forbidden' | 'not_found' | 'conflict' | 'stale' | 'password_change_required' | 'role_in_use' | 'role_system' | 'last_admin' | 'own_account' | 'too_large' | 'bad_origin' | 'internal' | 'network' | 'balance_not_zero' | 'drafts_waiting' | 'account_system' | 'no_custody' | 'project_closed' | 'photo_invalid' | 'already_saved';

const code = (error: FieldError) => ({ error });
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const latinDigits = (v: string) => v.replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)));

export const requiredText = (max = 120) => z.string(code('required')).trim().min(1, code('required')).max(max, code('too_long'));
export const optionalText = (max = 500) => z.string(code('invalid')).trim().max(max, code('too_long')).nullish().transform((v) => v || null);
export const phone = z.string(code('invalid_phone')).trim().transform(latinDigits).refine((v) => !v || /^\+?[\d\s-]{7,20}$/.test(v), code('invalid_phone')).nullish().transform((v) => v || null);
export const email = z.string(code('required')).trim().toLowerCase().min(1, code('required')).max(200, code('too_long')).pipe(z.email(code('invalid_email')));
export const password = z.string(code('required')).min(10, code('password_short')).max(200, code('too_long'));
export const id = z.number(code('required')).int(code('invalid')).positive(code('invalid'));
export const optionalId = z.number(code('invalid')).int(code('invalid')).positive(code('invalid')).nullish().transform((v) => v ?? null);
export const choice = <const T extends readonly [string, ...string[]]>(values: T) => z.enum(values, code('required'));
/** Sent back with an edit, so two people cannot silently overwrite each other. */
export const version = z.number(code('invalid')).int(code('invalid'));

/** { field: code } for the first problem in each field. */
export function fieldErrors(error: z.ZodError): Record<string, FieldError> {
  const out: Record<string, FieldError> = {};
  for (const issue of error.issues) out[String(issue.path[0] ?? 'form')] ??= issue.message as FieldError;
  return out;
}

export const START_DATE = '2026-01-01';
export const date = z.iso.date(code('required')).refine((v) => v >= START_DATE && v <= '2099-12-31', code('date_range'));
/** Money is a whole number of piasters everywhere outside the database. */
const MAX_MONEY = 99_999_999_999_999;
// Not .int(): that would stop the other fields of the form from being checked.
const whole = z.number(code('required')).refine(Number.isInteger, code('amount_invalid'));
export const amount = whole.positive(code('amount_invalid')).max(MAX_MONEY, code('amount_invalid'));
export const amountOrZero = whole.min(0, code('amount_invalid')).max(MAX_MONEY, code('amount_invalid'));
export const signedAmount = whole.min(-MAX_MONEY, code('amount_invalid')).max(MAX_MONEY, code('amount_invalid'));
