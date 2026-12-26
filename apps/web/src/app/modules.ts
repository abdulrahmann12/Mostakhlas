import type { Permission } from '@mostakhlas/shared';
import { BriefcaseBusiness, HardHat, History, House, Layers, type LucideIcon, ReceiptText, ShieldCheck, Users } from 'lucide-react';
import type { Dictionary } from '../shared/i18n/ar.ts';

export interface AppModule { key: keyof Dictionary['modules']; group: keyof Dictionary['groups']; path: string; icon: LucideIcon; permission?: Permission }

/** The menu, in order. A person only sees what their role allows. */
export const MODULES: AppModule[] = [
  { key: 'home', group: 'main', path: '/', icon: House },
  { key: 'clients', group: 'records', path: '/clients', icon: BriefcaseBusiness, permission: 'clients.view' },
  { key: 'parties', group: 'records', path: '/parties', icon: HardHat, permission: 'parties.view' },
  { key: 'workItems', group: 'setup', path: '/work-items', icon: Layers, permission: 'workItems.view' },
  { key: 'categories', group: 'setup', path: '/categories', icon: ReceiptText, permission: 'categories.view' },
  { key: 'users', group: 'admin', path: '/users', icon: Users, permission: 'users.view' },
  { key: 'roles', group: 'admin', path: '/roles', icon: ShieldCheck, permission: 'roles.view' },
  { key: 'audit', group: 'admin', path: '/activity', icon: History, permission: 'audit.view' },
];
