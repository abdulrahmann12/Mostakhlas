import { z } from 'zod';
import { choice, email, id, optionalId, optionalText, password, phone, requiredText } from './fields.ts';
import { ALL_PERMISSIONS, type Permission, withView } from './permissions.ts';

export const LOCALES = ['ar', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const PARTY_TYPES = ['CONTRACTOR', 'SUPPLIER', 'EMPLOYEE'] as const;
export type PartyType = (typeof PARTY_TYPES)[number];

export const loginSchema = z.object({ email, password: requiredText(200) });
export const changePasswordSchema = z.object({ current: requiredText(200), next: password, confirm: requiredText(200) })
  .refine((v) => v.next === v.confirm, { path: ['confirm'], error: 'password_mismatch' })
  .refine((v) => v.next !== v.current, { path: ['next'], error: 'password_same' });
export const profileSchema = z.object({ name: requiredText(), locale: choice(LOCALES) });

export const userSchema = z.object({ name: requiredText(), email, roleId: id, locale: choice(LOCALES), isActive: z.boolean({ error: 'invalid' }) });
export const roleSchema = z.object({
  nameAr: requiredText(60), nameEn: requiredText(60),
  permissions: z.array(z.enum(ALL_PERMISSIONS as [Permission, ...Permission[]], { error: 'permission_unknown' }), { error: 'required' }).min(1, { error: 'required' }).transform(withView),
});

export const clientSchema = z.object({ name: requiredText(), phone, notes: optionalText() });
export const partySchema = z.object({ name: requiredText(), type: choice(PARTY_TYPES), phone, notes: optionalText() });
export const workItemSchema = z.object({ name: requiredText(60), nameEn: optionalText(60), parentId: optionalId });
export const categorySchema = workItemSchema;

export const listQuerySchema = z.object({
  q: z.string().trim().max(100).default(''),
  archived: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  type: z.enum(PARTY_TYPES).optional(),
});

/* What the API returns */
export interface Page<T> { items: T[]; total: number }
export interface Stored { id: number; version: number; archivedAt: string | null }
export interface Client extends Stored { name: string; phone: string | null; notes: string | null }
export interface Party extends Client { type: PartyType }
export interface TreeItem extends Stored { name: string; nameEn: string | null; parentId: number | null }
export interface Role { id: number; version: number; key: string | null; nameAr: string; nameEn: string; isAdmin: boolean; permissions: Permission[]; userCount: number }
export interface User { id: number; version: number; name: string; email: string; roleId: number; locale: Locale; isActive: boolean; mustChangePassword: boolean; lastLoginAt: string | null; roleNameAr: string; roleNameEn: string }
export interface Session { user: { id: number; name: string; email: string; locale: Locale; mustChangePassword: boolean }; role: { nameAr: string; nameEn: string }; permissions: Permission[]; /** Holds a custody of their own. */ hasCustody: boolean }
export interface AuditEntry { id: number; at: string; userName: string | null; action: 'create' | 'update' | 'delete' | 'archive' | 'restore' | 'login' | 'reset_password' | 'change_password' | 'approve' | 'reject' | 'cancel' | 'withdraw' | 'dismiss' | 'close' | 'reopen'; entity: string; entityId: number | null; label: string | null; changes: Record<string, [unknown, unknown]> | null }

/** An error in the browser, sent to the server's error file. */
export const browserErrorSchema = z.object({ message: z.string().max(500), stack: z.string().max(4000), page: z.string().max(200) });
