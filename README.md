# مستخلص (Mostakhlas)

Finance and project costs for contracting companies: money, projects, contractors, accounts and reports, in Arabic and English. React website, Node.js server, PostgreSQL.

`PLAN.md` has the modules and milestones. `DECISIONS.md` has the business rules and what is still open.

## Run it on your computer

Needs Node 24 and Docker.

```
npm install
cp .env.example .env
docker compose up -d --wait        # local PostgreSQL on port 5544
npm run migrate                    # creates or updates the tables
npm run create-admin -- you@company.com Your Name   # your own admin. Prints a one-time password
npm start                          # http://localhost:4000
```

Next time: `docker compose up -d --wait`, then `npm start`.

| Command | What it does |
|---|---|
| `npm run api` and `npm run web` | for development: the server and the website (http://localhost:5173), both follow your changes |
| `npm run typecheck` | checks types in the server, website and shared code |
| `npm run test:api` | server tests. Each file creates and drops its own local database |
| `npm run test:web` | browser tests in Chrome. Run `npm run build:app` first |
| `npm run release` | makes `release.zip`, the package to upload |

## Put it online with Vercel

Vercel builds and publishes every push to `main` (`vercel.json`, `scripts/vercel.mjs`). The website is served by Vercel, and the server runs as one function in Frankfurt.

1. **Database:** turn on remote access in the database panel, and leave it on. Vercel comes in over the internet, always encrypted. Then, from your computer: `npm run live:migrate`.
2. **Settings in Vercel**, under Settings, Environment Variables, for **Production** only: `PGHOST` (the **public** host name), `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`. Mark the password as sensitive.
3. **Push to `main`.** The build stops, and the site that is online stays, when a setting is missing, the database cannot be reached, or `live:migrate` was forgotten.
4. **Check:** `/api/health` answers `{"ok":true}`. Sign in, add a client, edit it, delete it.

Vercel only builds commits whose author email belongs to the GitHub account.

## Or put it on Windows hosting

These steps are for hosting with IIS and Node.js, where there is no command line on the server. The package is one server file, the website and `web.config`. It has no passwords in it.

**1. Database, from your computer.** Turn on remote access in the hosting panel. Put the settings in `.env.production` (never committed), with the **public** host name and `PGSSL=require`.

```
npm run live:check                 # reads only: is it reachable, and what is in it?
npm run live:migrate               # creates or updates the tables, and the first admin (0008_first_admin.sql)
npm run live:create-admin -- owner@company.com Owner Name
```

Turn remote access off again when you are done.

**2. Settings, in the hosting panel** under Scripting, Environment variables:

| Name | Value |
|---|---|
| `PGHOST` | the **internal** database host name |
| `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD` | from the database page |
| `PGSSL` | `require` |
| `APP_ORIGIN` | the public address, like `https://example.com`, with no slash at the end |
| `TRUST_PROXY` | `1` |

**3. Upload.** `npm run release`, then upload what is inside `release.zip` to `wwwroot`, so `web.config` is directly in it.

**4. HTTPS.** Turn on the certificate and "Force redirect to HTTPS". Sign-in does not work without https.

**5. Check.** `/api/health` answers `{"ok":true}`. Sign in, add a client, edit it, delete it.

**To update later:** make a backup, `npm run live:migrate`, `npm run release`, stop the site, upload, start it.

### Backups

Use the Backups page of the database in the hosting panel, and keep a copy somewhere else. To make sure a backup really works, restore it into an empty local database and look at it:

```
createdb -h localhost restored
pg_restore --no-owner --no-acl -h localhost -d restored file.dump
```

Do not run `pg_dump` against a database behind a shared connection pool: it changes settings that the next user of the connection gets.

### When something goes wrong

`npm run live:errors` shows the newest errors from the server and from people's browsers, with the time, page and user number, and never the values people typed. If the site does not start at all, look at the function logs in Vercel, or at `logs/errors.log` beside the server file on Windows hosting.

## Adding a simple list

Like clients: a migration, a schema in `packages/shared/src/schemas.ts`, its permissions in `permissions.ts`, a few lines in `apps/api/src/features/<name>/`, and a page in `apps/web/src/features/records/`.
