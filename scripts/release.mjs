// Makes the folder to upload: the server in one file, the website, and the IIS settings. No node_modules, no passwords.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { rolldown } from 'rolldown';
import { build } from 'vite';

const root = path.resolve(import.meta.dirname, '..'), out = path.resolve(process.argv[2] ?? path.join(root, 'release'));
if (fs.existsSync(out) && fs.readdirSync(out).length && !fs.existsSync(path.join(out, 'server.mjs'))) throw new Error(out + ' has other files in it');
fs.rmSync(out, { recursive: true, force: true });
await build({ root: path.join(root, 'apps/web'), logLevel: 'warn', build: { outDir: path.join(out, 'website'), emptyOutDir: true } });
const server = await rolldown({
  input: path.join(root, 'apps/api/src/main.ts'), platform: 'node', external: ['pg-native'],
  transform: { define: { 'process.env.WEBSITE_FOLDER': JSON.stringify('./website') } },
});
await server.write({ file: path.join(out, 'server.mjs'), format: 'esm', codeSplitting: false });
fs.copyFileSync(path.join(import.meta.dirname, 'web.config'), path.join(out, 'web.config'));

const files = fs.readdirSync(out, { recursive: true }).map(String), secret = files.find((f) => path.basename(f).startsWith('.env'));
if (secret) throw new Error('A settings file got into the package: ' + secret);
console.log(`Ready: ${out} (${files.length} files)`);
if (!process.argv[2] && process.platform === 'win32') {
  fs.rmSync(out + '.zip', { force: true });
  execFileSync(path.join(process.env.SystemRoot, 'System32/tar.exe'), ['-a', '-c', '-f', out + '.zip', '-C', out, 'server.mjs', 'web.config', 'website']);
  console.log(`Upload this one: ${out}.zip`);
}
