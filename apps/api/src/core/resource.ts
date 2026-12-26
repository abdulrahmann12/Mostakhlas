import { type Page, type PermissionModule, type Permission, type Stored, listQuerySchema, version as versionSchema } from '@mostakhlas/shared';
import { type SQL } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import { audit, diff } from './audit.ts';
import { DUPLICATE, type Db, STILL_USED, db, many, one, pgError, sql } from './db.ts';
import { AppError, invalid, notFound } from './errors.ts';
import { actorOf, idParam, need, parse } from './http.ts';
import { toMoney, toPiasters } from './money.ts';

type Values = Record<string, unknown>;
type ListQuery = z.output<typeof listQuerySchema>;
type Column = string | { column: string; as: 'money' | 'number' };
const nameOf = (c: Column) => (typeof c === 'string' ? c : c.column);
const read = (c: Column): SQL => (typeof c === 'string' ? sql`${sql.identifier(c)}` : c.as === 'money' ? toPiasters(sql`${sql.identifier(c.column)}`) : sql`${sql.identifier(c.column)}::float8`);
const write = (c: Column, value: unknown): SQL => (typeof c !== 'string' && c.as === 'money' ? toMoney(value as number) : sql`${value ?? null}`);

export interface Resource<S extends z.ZodObject> {
  /** Used for permissions and the activity log. */
  module: PermissionModule;
  table: string;
  schema: S;
  /** Field name in the API to column name. Only these columns are ever read or written. */
  columns: Record<keyof z.output<S> & string, Column>;
  /** Read-only values to show with each record. */
  extra?: SQL;
  search: string[];
  filter?: (query: ListQuery) => SQL | undefined;
  /** Extra rules that need the database. "before" is null for a new record. */
  check?: (on: Db, values: z.output<S>, before: (Stored & Values) | null) => Promise<void>;
  /** Refuses a delete by throwing. */
  guard?: (on: Db, row: Stored & Values) => Promise<void>;
  /** What the activity log keeps: names instead of ids. */
  logged?: (on: Db, values: Values) => Promise<Values>;
}

/** List, add, edit, delete, archive and restore for simple records. */
export function resourceRouter<S extends z.ZodObject>(r: Resource<S>): Router {
  const table = sql.identifier(r.table);
  const fields = Object.entries<Column>(r.columns);
  const selected = sql.join([sql`id`, sql`version`, sql`archived_at AS "archivedAt"`, ...fields.map(([key, column]) => sql`${read(column)} AS ${sql.identifier(key)}`), ...(r.extra ? [r.extra] : [])], sql`, `);
  /** Turns a duplicate into a message on its field. Unique indexes are named table_column. */
  const unique = async <T>(run: () => Promise<T>): Promise<T> => {
    try { return await run(); } catch (error) {
      const e = pgError(error);
      if (e?.code !== DUPLICATE) throw error;
      throw invalid({ [fields.find(([, c]) => e.constraint === `${r.table}_${nameOf(c)}`)?.[0] ?? 'name']: 'duplicate' });
    }
  };
  const can = (action: string) => need(`${r.module}.${action}` as Permission);
  const lock = async (on: Db, id: number) => (await one<Stored & Values>(on, sql`SELECT ${selected} FROM ${table} WHERE id = ${id} FOR UPDATE`)) ?? Promise.reject(notFound());
  const label = (row: Values) => String(row.name);

  const router = Router();

  router.get('/', can('view'), async (req, res) => {
    const query = parse(listQuerySchema, req.query);
    const where = [query.archived ? sql`archived_at IS NOT NULL` : sql`archived_at IS NULL`];
    if (query.q) where.push(sql`(${sql.join(r.search.map((c) => sql`position(plain_text(${query.q}) in plain_text(coalesce(${sql.identifier(c)}, ''))) > 0`), sql` OR `)})`);
    const extra = r.filter?.(query);
    if (extra) where.push(extra);
    const condition = sql.join(where, sql` AND `);
    const [items, count] = await Promise.all([
      many<Stored>(db, sql`SELECT ${selected} FROM ${table} WHERE ${condition} ORDER BY name, id LIMIT ${query.pageSize} OFFSET ${(query.page - 1) * query.pageSize}`),
      one<{ total: number }>(db, sql`SELECT count(*)::int AS total FROM ${table} WHERE ${condition}`),
    ]);
    res.json({ items, total: count?.total ?? 0 } satisfies Page<Stored>);
  });

  router.post('/', can('create'), async (req, res) => {
    const values = parse(r.schema, req.body) as z.output<S> & Values;
    const row = await unique(() => db.transaction(async (tx) => {
      await r.check?.(tx, values, null);
      const created = await one<Stored & Values>(tx, sql`INSERT INTO ${table} (${sql.join(fields.map(([, c]) => sql.identifier(nameOf(c))), sql`, `)}) VALUES (${sql.join(fields.map(([k, c]) => write(c, values[k])), sql`, `)}) RETURNING ${selected}`);
      await audit(tx, actorOf(req).id, 'create', r.module, created!.id, label(values));
      return created;
    }));
    res.status(201).json(row);
  });

  router.put('/:id', can('edit'), async (req, res) => {
    const id = idParam(req);
    const values = parse(r.schema, req.body) as z.output<S> & Values;
    const { version } = parse(z.object({ version: versionSchema }), req.body);
    const row = await unique(() => db.transaction(async (tx) => {
      const before = await lock(tx, id);
      if (before.version !== version) throw new AppError(409, 'stale');
      await r.check?.(tx, values, before);
      if (!Object.keys(diff(before, values)).length) return before;
      const after = await one<Stored>(tx, sql`UPDATE ${table} SET version = version + 1, ${sql.join(fields.map(([k, c]) => sql`${sql.identifier(nameOf(c))} = ${write(c, values[k])}`), sql`, `)} WHERE id = ${id} RETURNING ${selected}`);
      const log = r.logged ?? (async (_on: Db, v: Values) => v);
      await audit(tx, actorOf(req).id, 'update', r.module, id, label(values), diff(await log(tx, before), await log(tx, values)));
      return after;
    }));
    res.json(row);
  });

  // A record nobody uses is deleted. A used one is archived, so old entries keep its name.
  router.delete('/:id', can('delete'), async (req, res) => {
    const id = idParam(req);
    const result = await db.transaction(async (tx) => {
      const row = await lock(tx, id);
      await r.guard?.(tx, row);
      let done: 'deleted' | 'archived' = 'deleted';
      try { await tx.transaction((inner) => inner.execute(sql`DELETE FROM ${table} WHERE id = ${id}`)); } catch (error) {
        if (pgError(error)?.code !== STILL_USED) throw error;
        await tx.execute(sql`UPDATE ${table} SET archived_at = coalesce(archived_at, now()), version = version + 1 WHERE id = ${id}`);
        done = 'archived';
      }
      await audit(tx, actorOf(req).id, done === 'deleted' ? 'delete' : 'archive', r.module, id, label(row));
      return done;
    });
    res.json({ result });
  });

  router.post('/:id/restore', can('delete'), async (req, res) => {
    const id = idParam(req);
    await unique(() => db.transaction(async (tx) => {
      const row = await lock(tx, id);
      await tx.execute(sql`UPDATE ${table} SET archived_at = NULL, version = version + 1 WHERE id = ${id}`);
      await audit(tx, actorOf(req).id, 'restore', r.module, id, label(row));
    }));
    res.status(204).end();
  });

  return router;
}

/** Rules for lists with one level of parents, like work items. */
export const tree = (table: string) => {
  const t = sql.identifier(table);
  return {
    /** A new parent must be active, at the top level, and not the record itself. An unchanged one may since have been archived. */
    async check(on: Db, values: { parentId: number | null }, before: (Stored & Values) | null) {
      if (values.parentId === null || values.parentId === before?.parentId) return;
      const parent = await one(on, sql`SELECT id FROM ${t} WHERE id = ${values.parentId} AND id IS DISTINCT FROM ${before?.id ?? null}::int AND parent_id IS NULL AND archived_at IS NULL FOR SHARE`);
      const children = before && (await one(on, sql`SELECT id FROM ${t} WHERE parent_id = ${before.id} LIMIT 1`));
      if (!parent || children) throw invalid({ parentId: 'parent_invalid' });
    },
    async logged(on: Db, values: Values): Promise<Values> {
      const parent = values.parentId ? await one<{ name: string }>(on, sql`SELECT name FROM ${t} WHERE id = ${values.parentId}`) : null;
      return { ...values, parentId: parent?.name ?? null };
    },
  };
};
