const env = process.env;
/** Filled in when the site is packaged for Vercel (scripts/vercel.mjs). There, some settings have only one right value. */
const vercel = process.env.HOSTED_ON === 'vercel'; // written in full, so packaging finds it

/** Database settings come from the standard PG* variables, read by the pg library itself. */
export const config = {
  vercel,
  production: vercel || env.NODE_ENV === 'production',
  port: Number(env.PORT) || 3000,
  databaseSsl: (vercel && env.PGHOST !== 'localhost') || env.PGSSL === 'require' ? { rejectUnauthorized: true } : false,
  /** Public address of the site. Requests that change data are refused from any other site. Vercel gives the real address with each request, so it can be left out there. */
  appOrigin: env.APP_ORIGIN || null,
  trustProxy: vercel ? 1 : Number(env.TRUST_PROXY) || 0,
  sessionDays: 7,
  logFolder: env.LOG_FOLDER || 'logs',
} as const;

/** What a live site cannot run safely without. */
export function missingSettings(): string[] {
  if (!config.production) return [];
  return [...['PGHOST', 'PGDATABASE', 'PGUSER', 'PGPASSWORD'].filter((name) => !env[name]).map((name) => `${name} is not set`), ...((vercel && !config.appOrigin) || /^https:\/\/[^/]+$/.test(config.appOrigin ?? '') ? [] : ['APP_ORIGIN must be the public address, like https://example.com, without a slash at the end'])];
}
