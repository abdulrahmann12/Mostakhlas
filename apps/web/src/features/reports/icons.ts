import type { DatasetKey, ReadyKey } from '@mostakhlas/shared';
import { ArrowLeftRight, Building2, CalendarDays, FileSignature, HandCoins, Landmark, type LucideIcon, Percent, ReceiptText, Scale, ScrollText, TrendingUp, Truck, Users, Wallet } from 'lucide-react';

export const DATASET_ICONS: Record<DatasetKey, LucideIcon> = { movements: ArrowLeftRight, ledger: ScrollText, cash: Wallet, projects: Building2, costs: Scale, contracts: FileSignature, suppliers: Truck };
export const READY_ICONS: Record<ReadyKey, LucideIcon> = { profit: TrendingUp, budget: Scale, clients: Users, contractors: HandCoins, suppliers: Truck, spending: Building2, admin: ReceiptText, monthly: CalendarDays, custody: Wallet, statement: Landmark, vat: Percent };
