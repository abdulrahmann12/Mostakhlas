const env = process.env;

/** Database settings come from the standard PG* variables, read by the pg library itself. */
export const config = {
  production: env.NODE_ENV === 'production',
  port: Number(env.PORT) || 3000,
  databaseSsl: env.PGSSL === 'require' ? { rejectUnauthorized: true } : false,
  /** Public address of the site. Requests that change data are refused from any other site. */
  appOrigin: env.APP_ORIGIN || null,
  trustProxy: Number(env.TRUST_PROXY) || 0,
  sessionDays: 7,
} as const;
