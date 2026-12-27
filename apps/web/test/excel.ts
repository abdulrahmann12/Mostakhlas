// Saves the Excel file a page makes, and reads what is inside it.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after } from 'node:test';
import { inflateRawSync } from 'node:zlib';
import type { open } from './browser.ts';

const downloads = fs.mkdtempSync(path.join(os.tmpdir(), 'reports-')); after(() => fs.rmSync(downloads, { recursive: true, force: true }));

/** The files inside an .xlsx, which is a zip. */
function unzip(data: Buffer): Record<string, string> {
  const files: Record<string, string> = {};
  let at = data.readUInt32LE(data.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1')) + 16);
  while (data.readUInt32LE(at) === 0x02014b50) {
    const size = data.readUInt32LE(at + 20), name = data.readUInt16LE(at + 28), local = data.readUInt32LE(at + 42), start = local + 30 + data.readUInt16LE(local + 26) + data.readUInt16LE(local + 28), body = data.subarray(start, start + size);
    files[data.toString('utf8', at + 46, at + 46 + name)] = (data.readUInt16LE(at + 10) ? inflateRawSync(body) : body).toString('utf8');
    at += 46 + name + data.readUInt16LE(at + 30) + data.readUInt16LE(at + 32);
  }
  return files;
}
export async function excel(ui: Awaited<ReturnType<typeof open>>) {
  const before = new Set(fs.readdirSync(downloads)), cdp = await ui.page.createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads, browserContextId: ui.page.browserContext().id });
  await ui.click('Excel');
  for (let i = 0; i < 100; i++) { const file = fs.readdirSync(downloads).find((f) => !before.has(f) && f.endsWith('.xlsx')); if (file) return { file, files: unzip(fs.readFileSync(path.join(downloads, file))) }; await new Promise((r) => setTimeout(r, 50)); }
  return assert.fail('no Excel file came');
}
export const numbers = (sheet: string) => [...sheet.matchAll(/<c [^>]*?(?:t="n")?[^>]*?><v>(-?[\d.]+)<\/v>/g)].map((m) => Number(m[1]));
