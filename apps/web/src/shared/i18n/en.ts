import type { Dictionary } from './ar.ts';

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const en: Dictionary = {
  brand: 'Mostakhlas',
  language: 'العربية',
  common: {
    add: 'Add', save: 'Save', cancel: 'Cancel', delete: 'Delete', edit: 'Edit', restore: 'Restore', close: 'Close', back: 'Back', search: 'Search', all: 'All', none: 'None', retry: 'Try again',
    active: 'Active', archived: 'Archive', optional: 'optional', choose: 'Choose', copy: 'Copy', copied: 'Copied', actions: 'Actions', loading: 'Loading',
    results: (n) => (n ? count(n, 'result', 'results') : 'No results'),
    page: (page, pages) => `Page ${page} of ${pages}`, previous: 'Previous', next: 'Next',
    saved: 'Saved', deleted: 'Deleted', movedToArchive: 'It is used elsewhere, so it was moved to the archive', restored: 'Restored',
    noMatches: 'Nothing matches this search', clearSearch: 'Clear search', emptyArchive: 'The archive is empty',
    unsaved: 'You have changes that are not saved. Close anyway?', discard: 'Close without saving', keepEditing: 'Keep editing',
    deleteTitle: (name) => `Delete “${name}”?`, deleteNote: 'If it is used elsewhere it moves to the archive instead, and you can restore it.',
    never: 'Never', notFound: 'This page does not exist', goHome: 'Go to home', openMenu: 'Open menu',
  },
  groups: { main: '', records: 'Records', setup: 'Setup', admin: 'Administration' },
  modules: { home: 'Home', clients: 'Clients', parties: 'Contractors and suppliers', workItems: 'Work items', categories: 'Expense categories', users: 'Users', roles: 'Roles and permissions', audit: 'Activity log' },
  about: {
    clients: 'The people who own the projects and contracts', parties: 'Everyone you work with on the job', workItems: 'How the cost of a project is broken down', categories: 'Costs that do not belong to a project',
    users: 'Who can sign in to the system', roles: 'What each role can see and do', audit: 'Who did what, and when',
  },
  addNew: { clients: 'New client', parties: 'Add new', workItems: 'New work item', categories: 'New category', users: 'New user', roles: 'New role' },
  editTitle: { clients: 'Edit client', parties: 'Edit details', workItems: 'Edit work item', categories: 'Edit category' },
  empty: { clients: 'No clients yet. Add the first one to start a project.', parties: 'No contractors or suppliers yet.', workItems: 'No work items yet.', categories: 'No expense categories yet.' },
  fields: {
    name: 'Name', nameAr: 'Arabic name', nameEn: 'English name', phone: 'Phone', notes: 'Notes', type: 'Type', parentId: 'Main item', email: 'Email', password: 'Password', roleId: 'Role', role: 'Role',
    locale: 'System language', isActive: 'Status', lastLogin: 'Last sign in', current: 'Current password', next: 'New password', confirm: 'Repeat the new password', permissions: 'Permissions',
  },
  partyTypes: { CONTRACTOR: 'Contractor', SUPPLIER: 'Supplier', EMPLOYEE: 'Employee' },
  locales: { ar: 'Arabic', en: 'English' },
  auth: {
    welcome: 'Sign in', intro: 'Enter your email and password', signIn: 'Sign in', signOut: 'Sign out', show: 'Show password', hide: 'Hide password', forgot: 'Forgot your password? Ask your administrator for a new one.',
    choosePassword: 'Choose a new password', chooseIntro: 'The password you were given is temporary. Choose one that only you know.', passwordHint: 'At least 10 characters', changePassword: 'Change password', passwordChanged: 'Password changed. Your other devices were signed out.',
    profile: 'My account', myDetails: 'My details',
  },
  home: { morning: (n) => `Good morning, ${n}`, evening: (n) => `Good evening, ${n}`, latest: 'Latest activity', seeAll: 'See all', records: 'Records', nothing: 'No activity yet.' },
  users: {
    edit: 'Edit user', stopped: 'Stopped', stoppedTab: 'Stopped', waiting: 'Waiting for first sign in', created: 'User added', newPassword: 'New password', resetTitle: (n) => `New password for ${n}?`,
    resetNote: 'The old password stops working and they are signed out everywhere.', reset: 'Create password', temporary: 'Send this password to the user. It is not shown again, and they must change it when they sign in.', done: 'Done', canSignIn: 'Can sign in to the system',
    emptyStopped: 'No stopped users',
  },
  roles: {
    people: (n) => (n ? count(n, 'user', 'users') : 'No users'), everything: 'All permissions', system: 'Built in', edit: 'Edit role', module: 'Section',
    adminNote: 'This role always has every permission and cannot be changed.', cannotEdit: 'You can only change roles that have no more access than you do.', allOf: (m) => `Everything in ${m}`, count: (n) => count(n, 'permission', 'permissions'),
    actions: { view: 'View', create: 'Add', edit: 'Edit', delete: 'Delete' },
  },
  activity: {
    system: 'System', from: 'From', to: 'To', empty: 'empty', yes: 'Yes', no: 'No', details: 'Details', added: 'Added', removed: 'Removed', search: 'Search by person or record',
    verbs: { create: 'added', update: 'edited', delete: 'deleted', archive: 'archived', restore: 'restored', login: 'signed in', reset_password: 'created a new password for', change_password: 'changed their password' },
    entities: { clients: 'client', parties: 'record', workItems: 'work item', categories: 'expense category', users: 'user', roles: 'role' },
  },
  fieldErrors: {
    required: 'This field is required', too_long: 'This text is too long', invalid: 'This value is not valid', invalid_email: 'Enter a valid email, like name@company.com', invalid_phone: 'Enter a valid phone number', password_short: 'Use at least 10 characters', password_mismatch: 'The two passwords are different',
    password_same: 'Choose a password different from the old one', password_wrong: 'The current password is wrong', duplicate: 'This already exists', permission_unknown: 'Unknown permission', parent_invalid: 'This cannot be the main item',
  },
  errors: {
    validation: 'Check the marked fields', unauthenticated: 'Sign in again to continue', bad_credentials: 'Wrong email or password', locked_out: 'Too many wrong attempts. Wait 15 minutes and try again.', forbidden: 'You do not have permission to do this', not_found: 'This record no longer exists',
    conflict: 'Another record has the same details', stale: 'Someone else changed this after you opened it. Close it and open it again.', password_change_required: 'Change your password first', role_in_use: 'This role still has users. Move them to another role first.', role_system: 'This role is built in and cannot be removed or changed',
    last_admin: 'At least one user must keep every permission', own_account: 'You cannot do this to your own account', too_large: 'This is larger than allowed', bad_origin: 'The request came from an unknown site', internal: 'Something went wrong on our side. Try again in a moment.', network: 'Cannot reach the server. Check your internet and try again.',
  },
};
