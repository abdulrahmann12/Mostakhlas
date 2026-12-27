// What Vercel runs to build the site. It writes .vercel/output, the folder Vercel publishes as it is.
import fs from 'node:fs';
import path from 'node:path';
import { HTTPS_ONLY, SECURITY_HEADERS } from '../apps/api/src/core/security-headers.ts';
import { buildWebsite, bundleServer } from './bundle.mjs';
import { checkLiveDatabase } from './live-database.mjs';

const out = path.resolve(import.meta.dirname, '../.vercel/output'), server = path.join(out, 'functions/api.func');
const json = (file, data) => fs.writeFileSync(file, JSON.stringify(data, null, 2));
if (process.env.VERCEL) await checkLiveDatabase(); // a failed build leaves the site that is online as it is
fs.rmSync(out, { recursive: true, force: true });
await buildWebsite(path.join(out, 'static'));
await bundleServer('vercel.ts', path.join(server, 'index.mjs'), { HOSTED_ON: 'vercel', WEBSITE_FOLDER: './none' });
json(path.join(server, '.vc-config.json'), {
  runtime: 'nodejs24.x', handler: 'index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false, supportsResponseStreaming: true, maxDuration: 60,
  regions: ['fra1'], // Frankfurt: close to the database
});
json(path.join(out, 'config.json'), {
  version: 3,
  routes: [
    { src: '/.*', headers: { ...SECURITY_HEADERS, ...HTTPS_ONLY }, continue: true },
    { src: '/api(?:/.*)?', dest: '/api' },
    { src: '/assets/.*', headers: { 'Cache-Control': 'public, max-age=31536000, immutable' }, continue: true },
    { handle: 'filesystem' },
    { src: '/assets/.*', status: 404, headers: { 'Cache-Control': 'no-store' } },
    { src: '/.*', dest: '/index.html', headers: { 'Cache-Control': 'no-cache' } },
  ],
});
console.log('Ready for Vercel');
