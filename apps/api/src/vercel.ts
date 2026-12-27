// The start file on Vercel, which calls the app itself instead of letting it listen on a port.
import { attachDatabasePool } from '@vercel/functions';
import { app } from './app.ts';
import { missingSettings } from './core/config.ts';
import { pool } from './core/db.ts';

const missing = missingSettings();
if (missing.length) throw new Error(missing.join('. '));
attachDatabasePool(pool); // lets idle connections close before Vercel pauses the server

export default app;
