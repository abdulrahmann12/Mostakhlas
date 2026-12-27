import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.ts';

const file = path.join(config.logFolder, 'errors.log'), LIMIT = 2_000_000;

/** What went wrong and where in the code. The values in a failed query stay out: they can be customer data. */
export function describe(error: unknown): string {
  let deepest = error;
  while (deepest instanceof Error && deepest.cause) deepest = deepest.cause;
  const code = (deepest as { code?: unknown } | null)?.code, places = error instanceof Error ? (error.stack ?? '').split('\n').filter((line) => /^\s+at /.test(line)).slice(0, 12) : [];
  return [`${deepest instanceof Error ? deepest.message : String(deepest)}${typeof code === 'string' ? ` [${code}]` : ''}`, ...places].join('\n');
}
/** Hosting panels often hide or drop the console, so errors are also kept in a file. One older file is kept, so it never fills the disk. */
export function logError(where: string, error: unknown): void {
  const text = `${new Date().toISOString()} ${where}\n${describe(error)}\n\n`;
  console.error(text.trimEnd());
  if (!config.production || config.vercel) return; // Vercel has no disk to keep
  try {
    fs.mkdirSync(config.logFolder, { recursive: true });
    if ((fs.statSync(file, { throwIfNoEntry: false })?.size ?? 0) > LIMIT) fs.renameSync(file, path.join(config.logFolder, 'errors.old.log'));
    fs.appendFileSync(file, text);
  } catch (e) { console.error('Could not write the error file:', (e as Error).message); }
}
