# مستخلص (Mostakhlas): customer demo

A clickable MVP of a finance and project cost system for contracting companies. React front end, Node.js (Express) API, sample data.

```
npm install
npm start          # builds and opens on http://localhost:3000
npm run dev        # same, with live reload while editing
npm test           # accounting rules and every add/edit/delete action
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
