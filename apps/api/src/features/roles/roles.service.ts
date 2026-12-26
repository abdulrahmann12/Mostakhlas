import type { Permission, Role, roleSchema } from '@mostakhlas/shared';
import type { z } from 'zod';
import { audit, diff } from '../../core/audit.ts';
import { DUPLICATE, type Db, db, many, one, pgError, sql } from '../../core/db.ts';
import { AppError, forbidden, invalid, notFound } from '../../core/errors.ts';
import type { Actor } from '../../core/http.ts';
import { effectivePermissions } from '../auth/sessions.ts';

type RoleInput = z.output<typeof roleSchema>;
const COLUMNS = sql`r.id, r.version, r.key, r.name_ar AS "nameAr", r.name_en AS "nameEn", r.is_admin AS "isAdmin", r.permissions`;

/** Nobody can hand out, or change, more access than they have themselves. */
export function assertWithin(actor: Actor, isAdmin: boolean, permissions: Permission[]): void {
  if (!actor.isAdmin && (isAdmin || permissions.some((p) => !actor.permissions.includes(p)))) throw forbidden();
}
export async function listRoles(): Promise<Role[]> {
  const rows = await many<Role>(db, sql`SELECT ${COLUMNS}, (SELECT count(*)::int FROM users u WHERE u.role_id = r.id) AS "userCount" FROM roles r ORDER BY r.key IS NULL, r.id`);
  return rows.map((r) => ({ ...r, permissions: effectivePermissions(r.isAdmin, r.permissions) }));
}
export async function lockRole(on: Db, id: number): Promise<Role> {
  const role = await one<Role>(on, sql`SELECT ${COLUMNS} FROM roles r WHERE r.id = ${id} FOR UPDATE`);
  if (!role) throw notFound();
  return { ...role, permissions: effectivePermissions(role.isAdmin, role.permissions) };
}
const array = (list: string[]) => sql`${`{${list.join(',')}}`}::text[]`;
async function unique<T>(run: () => Promise<T>): Promise<T> {
  try { return await run(); } catch (error) {
    const e = pgError(error);
    if (e?.code === DUPLICATE) throw invalid({ [e.constraint === 'roles_name_en' ? 'nameEn' : 'nameAr']: 'duplicate' });
    throw error;
  }
}
export function createRole(actor: Actor, input: RoleInput): Promise<{ id: number }> {
  assertWithin(actor, false, input.permissions);
  return unique(() => db.transaction(async (tx) => {
    const row = await one<{ id: number }>(tx, sql`INSERT INTO roles (name_ar, name_en, permissions) VALUES (${input.nameAr}, ${input.nameEn}, ${array(input.permissions)}) RETURNING id`);
    await audit(tx, actor.id, 'create', 'roles', row!.id, input.nameAr);
    return row!;
  }));
}
export async function updateRole(actor: Actor, id: number, input: RoleInput, version: number): Promise<void> {
  await unique(() => db.transaction(async (tx) => {
    const before = await lockRole(tx, id);
    if (before.isAdmin) throw new AppError(409, 'role_system');
    assertWithin(actor, false, [...before.permissions, ...input.permissions]);
    if (before.version !== version) throw new AppError(409, 'stale');
    await tx.execute(sql`UPDATE roles SET name_ar = ${input.nameAr}, name_en = ${input.nameEn}, permissions = ${array(input.permissions)}, version = version + 1 WHERE id = ${id}`);
    await audit(tx, actor.id, 'update', 'roles', id, input.nameAr, diff({ ...before }, input));
  }));
}
export async function deleteRole(actor: Actor, id: number): Promise<void> {
  await db.transaction(async (tx) => {
    const role = await lockRole(tx, id);
    if (role.key) throw new AppError(409, 'role_system');
    assertWithin(actor, false, role.permissions);
    if (await one(tx, sql`SELECT id FROM users WHERE role_id = ${id} LIMIT 1`)) throw new AppError(409, 'role_in_use');
    await tx.execute(sql`DELETE FROM roles WHERE id = ${id}`);
    await audit(tx, actor.id, 'delete', 'roles', id, role.nameAr);
  });
}
