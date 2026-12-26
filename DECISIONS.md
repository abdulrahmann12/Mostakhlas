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

## Demo simplifications
- Users are switched from a menu. There is no login, and the API trusts the chosen user and sends the full data set. Hiding profit from engineers is on screen only. The real system must enforce both on the server.
- Data is one JSON file, not PostgreSQL. JavaScript, not TypeScript.
- Revenue is calculated live for the chosen date instead of being posted at period close.
- Alerts are calculated when a screen opens; there is no nightly run and thresholds are fixed. The "3 times the average" and bank transfer matching alerts are not included.

## Not in the demo
Login, manual journal entries, period and year close, cash flow statement, Excel/PDF export, printing, alert thresholds, legacy Excel import.

# Production system

- **Express, not NestJS.** The brief preferred NestJS. The same structure (a folder per feature, routes, service) needs much less code in Express, and one shared set of validation rules serves both the form and the API.
- **TypeScript runs directly on Node 24**, with no build step for the API. SQL is written by hand, in numbered migration files.
- **Sessions are stored in the database**, not in a token the browser holds, so stopping a user or changing a role takes effect on the next click.
- **The Owner role always has every permission** and cannot be changed. There is always at least one active owner. Nobody can give out, or edit, more access than they have.
- **Ready roles** can be edited but not deleted. Accountants start without access to users and roles.
- **Forgotten passwords** are reset by an administrator, because there is no email service yet.
- **Two people editing the same record:** the second save is refused with an explanation, never silently merged.
- **Same name, different spelling** (أحمد / احمد, ة / ه, ى / ي) counts as a duplicate, and search finds both.
