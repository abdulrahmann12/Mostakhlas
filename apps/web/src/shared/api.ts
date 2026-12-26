import type { ErrorCode, FieldError } from '@mostakhlas/shared';

export class ApiError extends Error {
  code: ErrorCode;
  fields: Record<string, FieldError>;
  constructor(code: ErrorCode, fields: Record<string, FieldError> = {}) { super(code); this.code = code; this.fields = fields; }
}
export const errorCode = (error: unknown): ErrorCode => (error instanceof ApiError ? error.code : 'internal');

type Listener = (code: ErrorCode, reading: boolean) => void;
let listener: Listener = () => {};
/** Called for every refused request, wherever it was made. */
export const onRefused = (next: Listener) => { listener = next; };

async function send<T>(method: string, path: string, body?: unknown): Promise<T> {
  const json = body !== undefined && !(body instanceof Blob);
  let res: Response;
  try {
    res = await fetch('/api' + path, { method, headers: json ? { 'Content-Type': 'application/json' } : undefined, body: json ? JSON.stringify(body) : (body as Blob | undefined) });
  } catch { throw new ApiError('network'); }
  const data = res.status === 204 ? undefined : await res.json().catch(() => null);
  if (!res.ok) {
    const error = new ApiError(data?.code ?? 'internal', data?.fields);
    listener(error.code, method === 'GET');
    throw error;
  }
  return data as T;
}
export const api = {
  get: <T,>(path: string) => send<T>('GET', path),
  /** A Blob is sent as it is, anything else as JSON. */
  post: <T,>(path: string, body: unknown = {}) => send<T>('POST', path, body),
  put: <T,>(path: string, body: unknown) => send<T>('PUT', path, body),
  delete: <T,>(path: string) => send<T>('DELETE', path),
};
export function queryString(values: Record<string, string | number | boolean | undefined>): string {
  const entries = Object.entries(values).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)]);
  return entries.length ? '?' + new URLSearchParams(entries) : '';
}
