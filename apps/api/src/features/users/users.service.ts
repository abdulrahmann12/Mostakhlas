import type { Page, Role, User, listQuerySchema, userSchema } from '@mostakhlas/shared';
import type { z } from 'zod';
import { audit, diff } from '../../core/audit.ts';
import { DUPLICATE, type Db, db, many, one, pgError, sql } from '../../core/db.ts';
import { AppError, invalid, notFound } from '../../core/errors.ts';
import type { Actor } from '../../core/http.ts';
import { hashPassword, temporaryPassword } from '../auth/passwords.ts';
import { endAllSessions } from '../auth/sessions.ts';
import { assertWithin, listRoles, lockRole } from '../roles/roles.service.ts';

type UserInput = z.output<typeof userSchema>;
export type RoleOption = Pick<Role, 'id' | 'nameAr' | 'nameEn'>;

/** Roles this person may give to someone else. */
export async function assignableRoles(actor: Actor): Promise<RoleOption[]> {
  const roles = await listRoles();
  return roles.filter((r) => actor.isAdmin || (!r.isAdmin && r.permissions.every((p) => actor.permissions.includes(p)))).map(({ id, nameAr, nameEn }) => ({ id, nameAr, nameEn }));
}

export async function listUsers(query: z.output<typeof listQuerySchema>): Promise<Page<User>> {
  const where = sql`u.is_active = ${!query.archived} AND position(plain_text(${query.q}) in plain_text(u.name || ' ' || u.email)) > 0`;
  const items = await many<User>(db, sql`
    SELECT u.id, u.version, u.name, u.email, u.role_id AS "roleId", u.locale, u.is_active AS "isActive", u.must_change_password AS "mustChangePassword", u.last_login_at AS "lastLoginAt", r.name_ar AS "roleNameAr", r.name_en AS "roleNameEn"
    FROM users u JOIN roles r ON r.id = u.role_id WHERE ${where} ORDER BY u.name, u.id LIMIT ${query.pageSize} OFFSET ${(query.page - 1) * query.pageSize}`);
  const count = await one<{ total: number }>(db, sql`SELECT count(*)::int AS total FROM users u WHERE ${where}`);
  return { items, total: count!.total };
}
async function roleFor(tx: Db, actor: Actor, roleId: number) {
  const role = await lockRole(tx, roleId).catch(() => { throw invalid({ roleId: 'invalid' }); });
  assertWithin(actor, role.isAdmin, role.permissions);
  return role;
}
/** Taken first by every change to a user: one at a time, so two admins cannot each remove the other as the last one. */
const lockAdminRole = (tx: Db) => tx.execute(sql`SELECT id FROM roles WHERE is_admin FOR UPDATE`);
async function lockUser(tx: Db, actor: Actor, id: number) {
  const user = await one<UserInput & { version: number }>(tx, sql`SELECT name, email, role_id AS "roleId", locale, is_active AS "isActive", version FROM users WHERE id = ${id} FOR UPDATE`);
  if (!user) throw notFound();
  return { ...user, role: await roleFor(tx, actor, user.roleId) };
}
/** The log keeps the role's name, which still means something years later. */
const logged = ({ name, email, locale, isActive }: UserInput, role: Role) => ({ name, email, locale, isActive, role: role.nameAr });
async function unique<T>(run: () => Promise<T>): Promise<T> {
  try { return await run(); } catch (error) { if (pgError(error)?.code === DUPLICATE) throw invalid({ email: 'duplicate' }); throw error; }
}

/** Returns a temporary password to hand to the new user. It is never stored or shown again. */
export async function createUser(actor: Actor, input: UserInput): Promise<{ id: number; temporaryPassword: string }> {
  const password = temporaryPassword(), hash = await hashPassword(password);
  return unique(() => db.transaction(async (tx) => {
    await roleFor(tx, actor, input.roleId);
    const row = await one<{ id: number }>(tx, sql`INSERT INTO users (name, email, password_hash, role_id, locale, is_active) VALUES (${input.name}, ${input.email}, ${hash}, ${input.roleId}, ${input.locale}, ${input.isActive}) RETURNING id`);
    await audit(tx, actor.id, 'create', 'users', row!.id, input.name);
    return { id: row!.id, temporaryPassword: password };
  }));
}
export async function updateUser(actor: Actor, id: number, input: UserInput, version: number): Promise<void> {
  await unique(() => db.transaction(async (tx) => {
    await lockAdminRole(tx);
    const { role, ...before } = await lockUser(tx, actor, id);
    if (before.version !== version) throw new AppError(409, 'stale');
    const next = await roleFor(tx, actor, input.roleId);
    if (id === actor.id && (!input.isActive || input.roleId !== before.roleId)) throw new AppError(409, 'own_account');
    if (role.isAdmin && before.isActive && (!next.isAdmin || !input.isActive)) {
      const other = await one(tx, sql`SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id WHERE r.is_admin AND u.is_active AND u.id <> ${id} LIMIT 1`);
      if (!other) throw new AppError(409, 'last_admin');
    }
    await tx.execute(sql`UPDATE users SET name = ${input.name}, email = ${input.email}, role_id = ${input.roleId}, locale = ${input.locale}, is_active = ${input.isActive}, version = version + 1 WHERE id = ${id}`);
    if (!input.isActive) await endAllSessions(tx, id);
    await audit(tx, actor.id, 'update', 'users', id, input.name, diff(logged(before, role), logged(input, next)));
  }));
}
export async function resetPassword(actor: Actor, id: number): Promise<{ temporaryPassword: string }> {
  if (id === actor.id) throw new AppError(409, 'own_account');
  const password = temporaryPassword(), hash = await hashPassword(password);
  await db.transaction(async (tx) => {
    await lockAdminRole(tx);
    const user = await lockUser(tx, actor, id);
    await tx.execute(sql`UPDATE users SET password_hash = ${hash}, must_change_password = true, version = version + 1 WHERE id = ${id}`);
    await endAllSessions(tx, id);
    await audit(tx, actor.id, 'reset_password', 'users', id, user.name);
  });
  return { temporaryPassword: password };
}
