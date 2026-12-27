import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { browserErrorSchema } from '@mostakhlas/shared';
import express from 'express';
import { config } from './core/config.ts';
import { db, sql } from './core/db.ts';
import { notFound } from './core/errors.ts';
import { actorOf, onError, parse, sameOrigin } from './core/http.ts';
import { logError } from './core/log.ts';
import { accountingRoutes } from './features/accounting/accounting.routes.ts';
import { activityRoutes } from './features/activity/activity.routes.ts';
import { alertsRoutes } from './features/alerts/alerts.routes.ts';
import { authRoutes } from './features/auth/auth.routes.ts';
import { loadActor } from './features/auth/sessions.ts';
import { cashAccountsRoutes } from './features/cash-accounts/cash-accounts.routes.ts';
import { categoriesRoutes } from './features/categories/categories.routes.ts';
import { clientsRoutes } from './features/clients/clients.routes.ts';
import { contractsRoutes } from './features/contracts/contracts.routes.ts';
import { openingsRoutes } from './features/openings/openings.routes.ts';
import { partiesRoutes } from './features/parties/parties.routes.ts';
import { projectsRoutes } from './features/projects/projects.routes.ts';
import { reportsRoutes } from './features/reports/reports.routes.ts';
import { rolesRoutes } from './features/roles/roles.routes.ts';
import { transactionsRoutes } from './features/transactions/transactions.routes.ts';
import { usersRoutes } from './features/users/users.routes.ts';
import { workItemsRoutes } from './features/work-items/work-items.routes.ts';

// The packaged site keeps the website beside the server file. scripts/release.mjs fills in the name.
const website = fileURLToPath(new URL(process.env.WEBSITE_FOLDER ?? '../../web/dist', import.meta.url));

export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', config.trustProxy);
app.use((_req, res, next) => {
  res.set({
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Robots-Tag': 'noindex',
    ...(config.production && { 'Strict-Transport-Security': 'max-age=31536000' }),
  });
  next();
});

const api = express.Router();
api.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
api.get('/health', async (_req, res) => { await db.execute(sql`SELECT 1`); res.json({ ok: true }); });
api.use(sameOrigin, express.json({ limit: '200kb' }), loadActor);
api.use('/auth', authRoutes);
api.use('/users', usersRoutes);
api.use('/roles', rolesRoutes);
api.use('/activity', activityRoutes);
api.use('/clients', clientsRoutes);
api.use('/parties', partiesRoutes);
api.use('/work-items', workItemsRoutes);
api.use('/categories', categoriesRoutes);
api.use('/projects', projectsRoutes);
api.use('/contracts', contractsRoutes);
api.use('/alerts', alertsRoutes);
api.use('/reports', reportsRoutes);
api.use('/cash-accounts', cashAccountsRoutes);
api.use('/transactions', transactionsRoutes);
api.use('/openings', openingsRoutes);
api.use('/accounting', accountingRoutes);
/** Errors that happened in the browser, so they are not lost when the person closes the page. */
api.post('/browser-errors', (req, res) => {
  const { message, stack, page } = parse(browserErrorSchema, req.body);
  logError(`BROWSER ${page} user ${actorOf(req).id}`, Object.assign(new Error(message), { stack }));
  res.status(204).end();
});
api.use(() => { throw notFound(); });
app.use('/api', api);

if (fs.existsSync(website)) {
  app.use('/assets', express.static(path.join(website, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
  app.use(express.static(website, { index: false }));
  app.get('/{*page}', (_req, res) => { res.set('Cache-Control', 'no-cache').sendFile(path.join(website, 'index.html')); });
}
app.use(onError);
