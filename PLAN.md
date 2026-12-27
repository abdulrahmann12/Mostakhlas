# Mostakhlas: production plan

From customer demo to a production system: PostgreSQL, login, roles, Arabic and English, and reports people build themselves.

## Milestones

Each one ends with something that runs, with tests against a real PostgreSQL.

| # | Milestone | Modules | Done when |
|---|---|---|---|
| 1 | **Foundation** (built, on the local database) | Login, users, roles and permissions, first admin, activity log, clients, parties, work items, expense categories, Arabic/English | An admin can create a role, give it to a user, and that user sees and does only what the role allows |
| 2 | **Money** (built, on the local database) | Chart of accounts, bank, cash, custody, transactions, drafts and approval, automatic journal entries, edit and cancel by reversal, invoice photos, opening balances, basic project data | Every movement is entered once and all account balances match the journal |
| 3 | **Projects** (built, on the local database) | Projects, contract types, BOQ versions, budgets, progress, contractor contracts and statements, project/client/contractor/supplier cards, alerts | The project card matches the journal, and engineers see only their projects, without profit |
| 4 | **Reports centre** (built, on the local database) | Ready-made reports, report builder, saved, shared and recent reports, Excel and PDF | A user builds, saves and exports a report without help |
| 5 | **Accounting close** (built, on the local database) | Revenue recognition, manual entries, period and year close, income statement, balance sheet, cash flow, VAT, trial balance | A quarter closes and nothing can be posted into it |
| 6 | **Go live** (package ready, tables created on the real database; hosting and backups wait for the panel) | Real database, hosting, backups, error monitoring, removing the demo code | The system runs on the real database and a restore from backup has been tried |
| 7 | **Old data** | Import of the 2026 Excel files with a review screen | Month-end balances match the old sheets |

## Modules and features

| Module | Features |
|---|---|
| Login | Sign in, sign out, forced password change on first login, lockout after repeated failures, changing the password signs out other devices |
| Users | Add, edit, stop, reset password, choose role and language |
| Roles | Ready roles (owner, accountant, custody holder, engineer) plus custom ones, a permission table per module |
| Activity log | Who changed what and when, before and after values, search |
| Clients and parties | Add, edit, delete or archive, search, account card |
| Work items and expense categories | Tree, Arabic and English names |
| Accounts and custody | Bank, cash box, one account per custody holder, statement with running balance |
| Transactions | Ten types, only the fields each type needs, effect shown before saving, drafts, bulk approval, photos |
| Projects | Fixed or percentage contracts, VAT, BOQ and addenda, expected cost per item, progress |
| Contractors | Contracts, statements (مستخلصات), payments, amount due, overpayment |
| Alerts | Duplicates, negative balances, over budget, old custody, with adjustable limits |
| Reports | See below |
| Accounting | Journal, manual entries, opening balances, closing, financial statements |
| Settings | Company name and logo, alert limits, default language |

## Reports centre

**Home:** ready-made reports, saved, recent, and "New report".

**Ready-made:** project profit, expected against actual, client balances, contractor dues, supplier dues, spending by work item, admin expenses by month, money in and out by month, cash and custody position, cash and bank statement, VAT. The project card is the project page itself.

**Financial statements (fixed layouts, with Excel and print):** income statement, balance sheet, cash flow, trial balance.

**Builder:** choose the data (transactions, projects, contractors, clients, custody), the columns, filters, grouping, totals, sorting, period ("this month", "last quarter", or dates) and an optional chart. Preview, save, copy, share with a role, export.

**Safety:** the server only accepts known columns, and each data set needs its own permission. A shared report never shows someone data their role does not allow.

**Excel** is a real file, right to left in Arabic. **PDF** uses a print page and the browser's "Save as PDF", because it draws Arabic correctly.

**Later:** reports sent on a schedule. They need an email service and a background job.

## Architecture

```
apps/api/src
  core/                 config, database, errors, sessions, audit, shared list/edit logic
  features/<feature>/   routes, service, and SQL for one feature
apps/api/migrations     numbered SQL files
apps/web/src
  app/                  start-up, routes, page layout
  shared/               ui components, api client, translations, hooks
  features/<feature>/   pages and forms for one feature
packages/shared/src     validation rules, permissions and accounting rules used by both sides
scripts                 makes the package to upload
```

- **One set of validation rules.** The same schema checks the form and the API.
- **The server decides.** Every endpoint checks a permission. The screen only hides what would be refused.
- **Money** is `numeric(14,2)` in the database and whole piasters in code, never a floating number.
- **The database protects itself:** unbalanced entries, closed periods and duplicate document numbers are refused there too.
- **One Node process** serves the API and the website, configured by environment variables.
