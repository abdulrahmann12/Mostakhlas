/** Every permission in the system, by module. A new feature adds its module here. */
export const PERMISSION_MODULES = {
  transactions: ['view', 'create', 'edit', 'delete', 'approve'],
  /** For a custody holder: only their own balance, and entries that wait for approval. */
  ownCustody: ['view', 'create'],
  cashAccounts: ['view', 'create', 'edit', 'delete'],
  openings: ['view', 'edit'],
  /** Every project, with contract value, client payments and profit. */
  projects: ['view', 'create', 'edit', 'delete'],
  /** For an engineer: only assigned projects, with cost but no profit. "create" records progress. */
  ownProjects: ['view', 'create'],
  contracts: ['view', 'create', 'edit', 'delete'],
  /** "edit" dismisses alerts and changes the limits. */
  alerts: ['view', 'edit'],
  /** "create" saves reports and shares them. The data in a report needs its own permission as well. */
  reports: ['view', 'create'],
  /** Income statement, balance sheet, cash flow and trial balance. */
  statements: ['view'],
  /** "create" adds manual entries and accounts, "delete" cancels a manual entry. */
  journal: ['view', 'create', 'delete'],
  /** "approve" closes a quarter, "edit" opens it again. */
  periods: ['view', 'approve', 'edit'],
  users: ['view', 'create', 'edit'],
  roles: ['view', 'create', 'edit', 'delete'],
  audit: ['view'],
  clients: ['view', 'create', 'edit', 'delete'],
  parties: ['view', 'create', 'edit', 'delete'],
  workItems: ['view', 'create', 'edit', 'delete'],
  categories: ['view', 'create', 'edit', 'delete'],
} as const;

export type PermissionModule = keyof typeof PERMISSION_MODULES;
export type Permission = { [M in PermissionModule]: `${M}.${(typeof PERMISSION_MODULES)[M][number]}` }[PermissionModule];

export const ALL_PERMISSIONS = Object.entries(PERMISSION_MODULES).flatMap(([module, actions]) => actions.map((a) => `${module}.${a}`)) as Permission[];
export const isPermission = (value: string): value is Permission => (ALL_PERMISSIONS as string[]).includes(value);

/** Any action in a module needs "view" as well: you cannot edit what you cannot see. */
export const withView = (permissions: Permission[]): Permission[] =>
  ALL_PERMISSIONS.filter((p) => permissions.includes(p) || (p.endsWith('.view') && permissions.some((x) => x.startsWith(p.slice(0, -4)))));
