import { type ScryptOptions, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';

const COST: ScryptOptions = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const derive = (password: string, salt: Buffer) => new Promise<Buffer>((resolve, reject) =>
  scrypt(password.normalize('NFKC'), salt, 32, COST, (error, key) => (error ? reject(error) : resolve(key))));

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `scrypt1$${salt.toString('base64')}$${(await derive(password, salt)).toString('base64')}`;
}
/** With no stored hash it does the same work, so response time does not reveal which emails exist. */
export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  const [, salt = '', key = ''] = stored?.split('$') ?? [];
  const actual = await derive(password, salt ? Buffer.from(salt, 'base64') : randomBytes(16));
  const expected = Buffer.from(key, 'base64');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
/** Easy to read aloud: no 0/o or 1/l. */
export const temporaryPassword = () => Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('')).join('-');
