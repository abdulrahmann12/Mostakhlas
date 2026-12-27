import { type Permission, fieldErrors, id as idSchema } from '@mostakhlas/shared';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { z } from 'zod';
import { config } from './config.ts';
import { DUPLICATE, PERIOD_CLOSED, pgError } from './db.ts';
import { AppError, forbidden, invalid, notFound } from './errors.ts';
import { recordError } from './error-log.ts';

export interface Actor { id: number; name: string; isAdmin: boolean; permissions: Permission[]; mustChangePassword: boolean }
declare global {
  namespace Express { interface Request { actor?: Actor } }
}

export function parse<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input ?? {});
  if (!result.success) throw invalid(fieldErrors(result.error));
  return result.data;
}
export function idParam(req: Request): number {
  const result = idSchema.max(2_147_483_647).safeParse(Number(req.params.id));
  if (!result.success) throw notFound();
  return result.data;
}
export function actorOf(req: Request): Actor {
  if (!req.actor) throw new AppError(401, 'unauthenticated');
  return req.actor;
}

/** Refuses the request unless the signed-in user has the permission. */
export const need = (permission: Permission): RequestHandler => (req, _res, next) => {
  const actor = actorOf(req);
  if (actor.mustChangePassword) throw new AppError(403, 'password_change_required');
  if (!actor.permissions.includes(permission)) throw forbidden();
  next();
};

/** Refuses the request unless the person has at least one of the permissions. */
export const needAny = (...permissions: Permission[]): RequestHandler => (req, res, next) => need(permissions.find((p) => actorOf(req).permissions.includes(p)) ?? permissions[0]!)(req, res, next);

/** Browsers send Origin with every request that changes data. Another site's origin is refused. */
export const sameOrigin: RequestHandler = (req, _res, next) => {
  const origin = req.get('origin');
  if (req.method !== 'GET' && req.method !== 'HEAD' && origin) {
    const expected = config.appOrigin ?? `${req.protocol}://${req.get('host')}`;
    if (origin !== expected) throw new AppError(403, 'bad_origin');
  }
  next();
};

export async function onError(error: unknown, req: Request, res: Response, _next: NextFunction): Promise<void> {
  const send = (e: AppError) => res.status(e.status).json({ code: e.code, fields: e.fields });
  if (error instanceof AppError) return void send(error);
  const type = (error as { type?: string }).type;
  if (type === 'entity.too.large') return void send(new AppError(413, 'too_large'));
  if (type?.startsWith('entity.') || type === 'encoding.unsupported') return void send(new AppError(400, 'validation'));
  if (pgError(error)?.code === DUPLICATE) return void send(new AppError(409, 'conflict'));
  if (pgError(error)?.code === PERIOD_CLOSED) return void send(new AppError(409, 'period_closed'));
  const status = (error as { status?: number }).status;
  if (status && status >= 400 && status < 500) return void send(new AppError(status, status === 404 ? 'not_found' : 'validation'));
  await recordError(`${req.method} ${req.originalUrl.split('?')[0]} user ${req.actor?.id ?? 'none'}`, error);
  send(new AppError(500, 'internal'));
}
