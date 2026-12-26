import { createHash, randomBytes } from 'node:crypto';
import { ALL_PERMISSIONS, type Permission, isPermission } from '@mostakhlas/shared';
import type { CookieOptions, RequestHandler, Response } from 'express';
import { config } from '../../core/config.ts';
import { type Db, db, one, sql } from '../../core/db.ts';

const COOKIE = config.production ? '__Host-session' : 'session';
const options: CookieOptions = { httpOnly: true, sameSite: 'lax', secure: config.production, path: '/' };
const hash = (token: string) => createHash('sha256').update(token).digest();
export const tokenOf = (cookies: string | undefined) => cookies?.split(/;\s*/).find((c) => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1) || null;

export async function startSession(on: Db, res: Response, userId: number): Promise<void> {
  const token = randomBytes(32).toString('base64url');
  await on.execute(sql`DELETE FROM sessions WHERE expires_at < now()`);
  await on.execute(sql`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (${hash(token)}, ${userId}, now() + ${config.sessionDays} * interval '1 day')`);
  res.cookie(COOKIE, token, { ...options, maxAge: config.sessionDays * 864e5 });
}
export async function endSession(res: Response, token: string | null): Promise<void> {
  if (token) await db.execute(sql`DELETE FROM sessions WHERE token_hash = ${hash(token)}`);
  res.clearCookie(COOKIE, options);
}
export const endAllSessions = (on: Db, userId: number) => on.execute(sql`DELETE FROM sessions WHERE user_id = ${userId}`);

export const effectivePermissions = (isAdmin: boolean, stored: string[]): Permission[] => (isAdmin ? ALL_PERMISSIONS : stored.filter(isPermission));

/** Finds the signed-in user on every request, so a stopped user or a changed role takes effect at once. */
export const loadActor: RequestHandler = async (req, _res, next) => {
  const token = tokenOf(req.headers.cookie);
  if (token) {
    const row = await one<{ id: number; name: string; isAdmin: boolean; permissions: string[]; mustChangePassword: boolean }>(db, sql`
      SELECT u.id, u.name, r.is_admin AS "isAdmin", r.permissions, u.must_change_password AS "mustChangePassword"
      FROM sessions s JOIN users u ON u.id = s.user_id JOIN roles r ON r.id = u.role_id
      WHERE s.token_hash = ${hash(token)} AND s.expires_at > now() AND u.is_active`);
    if (row) req.actor = { ...row, permissions: effectivePermissions(row.isAdmin, row.permissions) };
  }
  next();
};
