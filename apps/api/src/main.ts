import { app } from './app.ts';
import { config } from './core/config.ts';
import { pool } from './core/db.ts';

const server = app.listen(config.port, (error) => {
  if (error) { console.error(`Could not start: ${error.message}`); process.exit(1); }
  console.log(`Mostakhlas is running on port ${config.port}`);
});
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => server.close(async () => { await pool.end(); process.exit(0); }));
