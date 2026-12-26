import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSeed } from '../shared/seed.js';
import { RuleError, apply, migrate } from '../shared/index.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DB = process.env.DB_FILE || path.join(root, 'server', 'db.json');
const PORT = Number(process.env.PORT) || 3000;

let state = fs.existsSync(DB) ? migrate(JSON.parse(fs.readFileSync(DB, 'utf8'))) : createSeed();
const save = (next) => {
  fs.writeFileSync(DB + '.tmp', JSON.stringify(next));
  fs.renameSync(DB + '.tmp', DB);
  state = next;
};

const app = express();
app.use(express.json({ limit: '3mb' }));

app.get('/api/state', (_req, res) => res.json(state));
// Demo only: the current user is chosen on screen and sent as a header. The real system will use a login.
app.post('/api/actions/:name', (req, res) => {
  save(apply(state, req.params.name, req.body, req.get('x-user')));
  res.json(state);
});
app.post('/api/reset', (_req, res) => { save(createSeed()); res.json(state); });
app.use('/api', (_req, res) => res.status(404).json({ error: 'غير موجود' }));

if (process.argv.includes('--dev')) {
  const { createServer } = await import('vite');
  const vite = await createServer({ root: path.join(root, 'web'), server: { middlewareMode: true } });
  app.use(vite.middlewares);
} else {
  app.use(express.static(process.env.DIST_DIR || path.join(root, 'dist')));
}

app.use((err, _req, res, _next) => {
  if (err instanceof RuleError) return res.status(422).json({ error: err.message, fields: err.fields });
  console.error(err);
  res.status(err.status || 500).json({ error: 'حصلت مشكلة، حاول تاني' });
});

app.listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${PORT}`));
