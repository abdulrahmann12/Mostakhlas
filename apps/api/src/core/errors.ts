import type { ErrorCode, FieldError } from '@mostakhlas/shared';

/** An expected problem, sent to the browser as a code. Anything else is logged and hidden. */
export class AppError extends Error {
  status: number;
  code: ErrorCode;
  fields?: Record<string, FieldError>;
  constructor(status: number, code: ErrorCode, fields?: Record<string, FieldError>) {
    super(code);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}
export const invalid = (fields: Record<string, FieldError>) => new AppError(422, 'validation', fields);
export const notFound = () => new AppError(404, 'not_found');
export const forbidden = () => new AppError(403, 'forbidden');
