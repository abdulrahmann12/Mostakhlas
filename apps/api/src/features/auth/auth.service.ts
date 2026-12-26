import type { Locale, Session } from '@mostakhlas/shared';
import { audit, diff } from '../../core/audit.ts';
import { db, one, sql } from '../../core/db.ts';
import { AppError, invalid } from '../../core/errors.ts';
import { hashPassword, verifyPassword } from './passwords.ts';
import { effectivePermissions, endAllSessions } from './sessions.ts';

const MAX_PER_EMAIL = 5, MAX_PER_ADDRESS = 30;

/** Returns the user id, or refuses. Repeated failures lock that email from that address for 15 minutes. */
export async function checkLogin(email: string, password: string, ip: string): Promise<number> {
  const recent = sql`at > now() - interval '15 minutes'`;
  // Counted before the slow check, so many guesses sent at once cannot slip past the limit.
  const failures = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${'login ' + ip}))`);
    await tx.execute(sql`DELETE FROM login_failures WHERE at < now() - interval '1 day'`);
    const counts = await one<{ email: number; address: number }>(tx, sql`SELECT count(*) FILTER (WHERE email = ${email})::int AS email, count(*)::int AS address FROM login_failures WHERE ip = ${ip} AND ${recent}`);
    const locked = counts!.email >= MAX_PER_EMAIL || counts!.address >= MAX_PER_ADDRESS;
    if (!locked) await tx.execute(sql`INSERT INTO login_failures (email, ip) VALUES (${email}, ${ip})`);
    return { locked };
  });
  if (failures.locked) throw new AppError(429, 'locked_out');
  const user = await one<{ id: number; hash: string; active: boolean }>(db, sql`SELECT id, password_hash AS hash, is_active AS active FROM users WHERE email = ${email}`);
  const correct = await verifyPassword(password, user?.hash ?? null);
  if (!user || !correct || !user.active) throw new AppError(401, 'bad_credentials');
  await db.execute(sql`DELETE FROM login_failures WHERE email = ${email} AND ip = ${ip}`);
  return user.id;
}

export async function recordLogin(userId: number): Promise<void> {
  await db.execute(sql`UPDATE users SET last_login_at = now() WHERE id = ${userId}`);
  await audit(db, userId, 'login', 'auth', userId, null);
}

export async function sessionInfo(userId: number): Promise<Session> {
  const row = await one<{ id: number; name: string; email: string; locale: Locale; must: boolean; nameAr: string; nameEn: string; isAdmin: boolean; permissions: string[]; hasCustody: boolean }>(db, sql`
    SELECT EXISTS (SELECT 1 FROM cash_accounts c WHERE c.holder_user_id = u.id AND c.archived_at IS NULL) AS "hasCustody", u.id, u.name, u.email, u.locale, u.must_change_password AS must, r.name_ar AS "nameAr", r.name_en AS "nameEn", r.is_admin AS "isAdmin", r.permissions
    FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ${userId}`);
  if (!row) throw new AppError(401, 'unauthenticated');
  return { user: { id: row.id, name: row.name, email: row.email, locale: row.locale, mustChangePassword: row.must }, role: { nameAr: row.nameAr, nameEn: row.nameEn }, permissions: effectivePermissions(row.isAdmin, row.permissions), hasCustody: row.hasCustody };
}

export async function changePassword(userId: number, current: string, next: string): Promise<void> {
  const user = await one<{ hash: string }>(db, sql`SELECT password_hash AS hash FROM users WHERE id = ${userId}`);
  if (!(await verifyPassword(current, user?.hash ?? null))) throw invalid({ current: 'password_wrong' });
  const hash = await hashPassword(next);
  await db.transaction(async (tx) => {
    await tx.execute(sql`UPDATE users SET password_hash = ${hash}, must_change_password = false, version = version + 1 WHERE id = ${userId}`);
    await endAllSessions(tx, userId);
    await audit(tx, userId, 'change_password', 'users', userId, null);
  });
}

export async function updateProfile(userId: number, name: string, locale: Locale): Promise<void> {
  await db.transaction(async (tx) => {
    const before = await one<{ name: string; locale: Locale }>(tx, sql`SELECT name, locale FROM users WHERE id = ${userId} FOR UPDATE`);
    const changes = diff({ ...before }, { name, locale });
    if (!Object.keys(changes).length) return;
    await tx.execute(sql`UPDATE users SET name = ${name}, locale = ${locale}, version = version + 1 WHERE id = ${userId}`);
    // Switching language is not worth a line in the log. A new name is: the log shows names.
    if (changes.name) await audit(tx, userId, 'update', 'users', userId, name, changes);
  });
}
