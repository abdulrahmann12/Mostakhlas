import { app } from './app.ts';
import { config, missingSettings } from './core/config.ts';
import { pool } from './core/db.ts';
import { logError } from './core/log.ts';

const missing = missingSettings();
if (missing.length) { logError('Could not start', new Error(missing.join('. '))); process.exit(1); }
// After an error nobody caught, the state is unknown. The host starts a clean copy.
for (const event of ['uncaughtException', 'unhandledRejection'] as const) process.on(event, (error) => { logError(event, error); process.exit(1); });

const server = app.listen(config.port, (error) => {
  if (error) { logError('Could not start', error); process.exit(1); }
  console.log(`Mostakhlas is running on port ${config.port}`);
});
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => server.close(async () => { await pool.end(); process.exit(0); }));
