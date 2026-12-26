# مستخلص (Mostakhlas)

Finance and project costs for contracting companies. This repository holds two things: the **production system**, being built in `apps/` and `packages/` (see `PLAN.md`), and the **customer demo** below, which goes away when the system replaces it.

## Production system

Needs Node 24 and Docker.

```
npm install
cp .env.example .env
docker compose up -d --wait        # local PostgreSQL on port 5544
npm run migrate                    # creates or updates the tables
npm run create-admin -- you@company.com Your Name   # prints a one-time password
npm run api                        # terminal 1: API on port 4000, restarts on change
npm run web                        # terminal 2: website on http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run typecheck` | checks types in the API, website and shared code |
| `npm run test:api` | API tests. Each file creates and drops its own local database |
| `npm run test:web` | browser tests in Chrome. Run `npm run build:app` first |
| `npm run build:app` then `npm run start:app` | the real thing: one Node process serves the API and the website |

**Production settings** are environment variables with the names in `.env.example`, plus `NODE_ENV=production`, `APP_ORIGIN` (the public https address), `TRUST_PROXY=1` behind a proxy, and `PGSSL=require` when the database is reached over the internet. The site must be on https: the sign-in cookie is refused otherwise.

**Adding a simple list** (like clients): a migration, a schema in `packages/shared/src/schemas.ts`, its permissions in `permissions.ts`, a few lines in `apps/api/src/features/<name>/`, and a page in `apps/web/src/features/records/`.

---

# Customer demo

A clickable MVP of a finance and project cost system for contracting companies. React front end, Node.js (Express) API, sample data.

```
npm install
npm start          # builds and opens on http://localhost:3000
npm run dev        # same, with live reload while editing
npm run test:demo  # accounting rules and every add/edit/delete action
npm run build:link # dist-link/index.html: one file that runs without the server, for sharing
```

After changing code, stop and run `npm start` again: the API only loads new code on start.

- `shared/core.js`: accounting rules, read only (posting, VAT, revenue, balances, alerts)
- `shared/entities.js`: clients, projects, parties, items, categories, accounts and users described once. The API validates with it and the UI builds its forms from it, so a new field is added here
- `shared/actions.js`: every change to the data, with permissions
- `shared/seed.js`: sample data, all fictional
- `server/`: API. Data is saved in `server/db.json`
- `web/src/`: screens, one file per area
- `test/ui.mjs`: browser walk-through in Chrome (`node test/ui.mjs <url> <screenshot folder> <books|build|manage|mobile|newyear>`). It resets the data, so run it against a copy: `DB_FILE=/tmp/x.json PORT=3456 node server/index.js`
- If the saved data changes shape: raise `VERSION` in `shared/actions.js` and extend `migrate()`, so data people already saved still opens
- `vercel.json`: Vercel hosts the version that runs without the server. Each visitor gets their own sample data, saved in their browser. The Node API saves to a file, which Vercel does not keep, so hosting the real system needs a database first
- `DECISIONS.md`: assumptions and what the demo leaves out
