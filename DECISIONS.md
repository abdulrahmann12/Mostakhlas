# Decisions and assumptions

## Assumed, to confirm with the customer
1. **Contract value excludes VAT.** On VAT projects "client paid" and "remaining" use the amount without VAT.
2. **Percentage projects have no contract value.** The card shows the client's balance: payments minus (cost + supervision %).
3. **A contractor statement uses the latest payout %** on the whole executed quantity.
4. **A supplier payment is recorded against one project**, so the project card can show what is still owed.
5. **Negative cash or custody warns but does not block.**
6. **A contractor payment needs an existing agreement** (contractor + project + work item). Day labour is a normal project expense.
7. **Engineers see project cost and budget**, but not contract value, client payments or profit.
8. **Cancelling posts the reversal on the cancel date.** The original entry stays visible.
9. **Delete never damages the books.** A record nobody used is deleted. A used one is archived: hidden from new entries, kept in old ones, and it can be restored. A used project is closed instead.
10. **Editing a posted transaction.** Changing only the description or document number updates it. Any other change reverses the original on its own date and posts a linked replacement. Both are kept, the ledger shows the new one, and an alert is raised.
11. **Contract type, supervision rate and VAT lock** once a project has posted transactions, because changing them would rewrite old accounts.
12. **A BOQ amendment is entered as the difference** (plus or minus), not the new total. One original per project.
13. **Contracts:** contractor, project and work item lock once there are statements or payments. A contract with payments cannot be deleted.
14. **Closed projects are read only** until reopened, including cancelling. A project with drafts waiting cannot be closed.
15. **Permissions:** only the owner manages users, custody accounts and opening balances. The accountant manages everything else. Custody holders edit or delete only their own drafts. Engineers edit only progress they entered.

# Production system

- **Express, not NestJS.** The brief preferred NestJS. The same structure (a folder per feature, routes, service) needs much less code in Express, and one shared set of validation rules serves both the form and the API.
- **TypeScript runs directly on Node 24**, with no build step for the API. SQL is written by hand, in numbered migration files.
- **Sessions are stored in the database**, not in a token the browser holds, so stopping a user or changing a role takes effect on the next click.
- **The Owner role always has every permission** and cannot be changed. There is always at least one active owner. Nobody can give out, or edit, more access than they have.
- **Ready roles** can be edited but not deleted. Accountants start without access to users and roles.
- **Forgotten passwords** are reset by an administrator, because there is no email service yet.
- **Two people editing the same record:** the second save is refused with an explanation, never silently merged.
- **Same name, different spelling** (أحمد / احمد, ة / ه, ى / ي) counts as a duplicate, and search finds both.

## Money
- **The journal is the only place balances live.** Account balances and opening balances are added up from it, never stored twice, so they cannot disagree.
- **A custody holder's entry is a draft until approved.** Office staff post directly. Pending drafts are already taken off the balance the holder sees. If the holder changes a draft after the approver opened it, the approval is refused, so nobody approves an amount they did not see.
- **Clients pay through the bank only**, as the brief says: the form does not offer another account.
- **A contractor payment names the contractor, project and work item.** The agreement with quantities and rates comes with the projects milestone and links to these same three.
- **An opening debt to a supplier can be paid without a project.** Every other supplier payment is for one project (assumption 4 above).
- **Opening balances are dated 31 December 2025.** Changing one posts only the difference, against capital.
- **Closing a project** is what "delete" does when it has transactions. A project with drafts waiting cannot be closed. Contract type, supervision rate and VAT lock after the first posted transaction.
- **A custody closes only at zero balance**, and its holder cannot change once it has transactions: open a new one for the new person.
- **Future dates and negative balances warn**, they do not block.
- **The same form sent twice** (double click, weak connection) is saved once. If something was changed before sending again, the system says the first one is already saved instead of hiding the change.
- **Invoice photos are kept in the database** for now, up to 6 for each transaction, made smaller on the phone first. Moving them to file storage later changes one file (`photos.ts`).

## Projects and contracts
- **Every number on a card is added up from the journal**, the same place the accounts come from. Only the plan is stored: BOQ, expected cost, progress, contracts and statements.
- **A statement does not touch the accounts.** It says what the contractor has earned. Cost is recorded when they are paid, as in the brief, and "due now" is earned minus paid.
- **A contractor payment needs a contract** for the same contractor, project and work item (assumption 6). A payment above what is due warns, it does not block. A contract with payments, even drafts or cancelled ones, cannot be deleted or moved to another contractor, project or item.
- **One statement per contract per day, and one progress entry per project per day.** Neither can be in the future. BOQ dates can be before 2026.
- **Engineers get their own permission** ("My projects"). They see only projects they were added to, with cost, expected cost and progress. The server never sends them contract value, client payments, profit or contractor contracts.
- **Every change to expected cost is kept** with the numbers before and after, who changed it, and the reason if one was given.
- **Alerts are worked out when they are opened**, so there is no nightly job and an alert goes away when its cause does. A dismissed alert needs a reason, and comes back if the problem gets worse. The brief's bank-to-cash matching alert is not needed: a transfer is one entry with both sides.
- **Open question: projects that started before 2026.** The client's opening balance is shown on its own line and is not part of "client paid" or profit. But progress and contract value cover the whole project, while payments and cost start in 2026. So on fixed contracts "profit so far" and "left on the contract" are too high for these projects. On percentage contracts the opening balance is also left out of the client's balance and of the "client money finished" alert. Both wait for the customer to say how to treat the earlier work.

## Reports
- **Every report is the same thing underneath:** data, columns, grouping, filters, sort and period. The ready-made ones are built the same way, so all of them can be changed and saved as your own.
- **A report shows only what the person may see.** Sharing a report shares its settings, not its numbers: each person runs it with their own permissions. Only the person who made it can change or delete it.
- **Numbers come from the journal**, so a report agrees with the project cards and the account balances.
- **A cancelled entry** is left out when it was made and cancelled in the same period. Otherwise it counts in its own month and comes back as a minus in the month it was cancelled, so an old month never changes.
- **Contractors, suppliers and expected cost are read on a date**, the end of the period. Expected cost is always the current one, and the report says so.
- **A cell with "–" is not known or does not apply.** It is not counted as zero, and percentages are never added up.
- **Too much data gives a clear message**, never a table that is silently cut.
- **Excel is made in the browser**, with real numbers and dates. PDF is made with the browser's print window.
- **Scheduled reports** are left out until there is an email service.
- **Income statement, balance sheet, cash flow and trial balance** have fixed layouts and are not customised, because accountants expect them in one form.

## Accounting close

- **Quarters close in order**, only after they end, and only when no custody expense waits for approval. Closing posts the revenue of each project as the difference from what was posted before: fixed contracts by progress, percentage contracts by cost plus supervision. The fourth quarter also moves the profit of the year to retained earnings.
- **A closed quarter is locked by the database itself**, for every kind of entry, not only by the screens. BOQ changes, progress and opening balances that would change its numbers are refused too. To correct an old transaction, cancel it (dated today) and enter it again.
- **Only the owner reopens**, only the last closed quarter, and with a reason that is kept in the activity log. Closing it again posts only the difference.
- **Statements never hide open revenue.** Revenue that is worked out but not posted yet is included and named above the numbers. Projects without a BOQ are named too, because their revenue is not known.
- **Manual entries** are for what transactions do not cover: assets, depreciation, paying VAT, loans, capital, other income. They cannot touch clients, suppliers, project cost, project revenue or custody, so the project and client cards always agree with the books. They are cancelled by a reversal, never edited.
- **To confirm with the customer:** the progress of a fixed project that started before 2026 includes work done before 2026, so its first closing posts that work as income of 2026. The closing page names these projects and asks for a check. If the customer wants only the work of 2026 to count, an opening amount for revenue earned before 2026 has to be built. It does not exist yet, and a client opening balance does not do it.
- **To confirm with the customer:** writing off a client's or supplier's debt has no screen yet, because manual entries cannot use those accounts.

## Going live

- **The site is one packaged server file and the website**, because the hosting has no command line and one fixed Node version. Nothing is installed on the server.
- **The database is updated from a computer**, on purpose and by hand, never by the site when it starts.
- **The site refuses to start** without its database settings and an https address.
- **Errors go to a file on the server**, not to an outside service. The file never holds the values of a failed query, because they can be customer data.
- **The demo was removed from this branch.** The one on Vercel stays online, because `vercel.json` stops new builds there.
- **The first admin comes from a migration**, only when there are no users. The file holds a hash of a random one-time password.
