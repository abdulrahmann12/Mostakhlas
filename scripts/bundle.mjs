import path from 'node:path';
import { rolldown } from 'rolldown';
import { build } from 'vite';

const root = path.resolve(import.meta.dirname, '..');
/** The server and everything it uses, in one file. `settings` are fixed at this moment. */
export async function bundleServer(start, file, settings) {
  const server = await rolldown({
    input: path.join(root, 'apps/api/src', start), platform: 'node', external: ['pg-native'],
    transform: { define: Object.fromEntries(Object.entries(settings).map(([name, value]) => ['process.env.' + name, JSON.stringify(value)])) },
  });
  await server.write({ file, format: 'esm', codeSplitting: false });
}
export const buildWebsite = (folder) => build({ root: path.join(root, 'apps/web'), logLevel: 'warn', build: { outDir: folder, emptyOutDir: true } });
