/** Every permission in the system, by module. A new feature adds its module here. */
export const PERMISSION_MODULES = {
  transactions: ['view', 'create', 'edit', 'delete', 'approve'],
  /** For a custody holder: only their own balance, and entries that wait for approval. */
  ownCustody: ['view', 'create'],
  cashAccounts: ['view', 'create', 'edit', 'delete'],
  openings: ['view', 'edit'],
  projects: ['view', 'create', 'edit', 'delete'],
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
