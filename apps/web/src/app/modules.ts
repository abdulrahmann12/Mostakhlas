import type { Permission } from '@mostakhlas/shared';
import { ArrowLeftRight, Bell, BookOpen, CalendarCheck, BriefcaseBusiness, ChartNoAxesColumn, Building2, FileSignature, Flag, HardHat, History, House, Layers, type LucideIcon, ReceiptText, ShieldCheck, Users, Wallet, WalletMinimal } from 'lucide-react';
import type { Dictionary } from '../shared/i18n/ar.ts';

export interface AppModule { key: keyof Dictionary['modules']; group: keyof Dictionary['groups']; path: string; icon: LucideIcon; permission?: Permission }

/** The menu, in order. A person only sees what their role allows. */
export const MODULES: AppModule[] = [
  { key: 'home', group: 'main', path: '/', icon: House },
  { key: 'ownProjects', group: 'main', path: '/my-projects', icon: Building2, permission: 'ownProjects.view' },
  { key: 'alerts', group: 'main', path: '/alerts', icon: Bell, permission: 'alerts.view' },
  { key: 'reports', group: 'main', path: '/reports', icon: ChartNoAxesColumn, permission: 'reports.view' },
  { key: 'transactions', group: 'money', path: '/transactions', icon: ArrowLeftRight, permission: 'transactions.view' },
  { key: 'cashAccounts', group: 'money', path: '/custody', icon: Wallet, permission: 'cashAccounts.view' },
  { key: 'ownCustody', group: 'money', path: '/my-custody', icon: WalletMinimal, permission: 'ownCustody.view' },
  { key: 'journal', group: 'books', path: '/journal', icon: BookOpen, permission: 'journal.view' },
  { key: 'periods', group: 'books', path: '/periods', icon: CalendarCheck, permission: 'periods.view' },
  { key: 'projects', group: 'records', path: '/projects', icon: Building2, permission: 'projects.view' },
  { key: 'contracts', group: 'records', path: '/contracts', icon: FileSignature, permission: 'contracts.view' },
  { key: 'clients', group: 'records', path: '/clients', icon: BriefcaseBusiness, permission: 'clients.view' },
  { key: 'parties', group: 'records', path: '/parties', icon: HardHat, permission: 'parties.view' },
  { key: 'workItems', group: 'setup', path: '/work-items', icon: Layers, permission: 'workItems.view' },
  { key: 'categories', group: 'setup', path: '/categories', icon: ReceiptText, permission: 'categories.view' },
  { key: 'openings', group: 'setup', path: '/openings', icon: Flag, permission: 'openings.view' },
  { key: 'users', group: 'admin', path: '/users', icon: Users, permission: 'users.view' },
  { key: 'roles', group: 'admin', path: '/roles', icon: ShieldCheck, permission: 'roles.view' },
  { key: 'audit', group: 'admin', path: '/activity', icon: History, permission: 'audit.view' },
];
