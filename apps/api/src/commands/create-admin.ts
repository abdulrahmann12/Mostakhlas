// Usage: npm run create-admin -- <email> <name>
import { email as emailSchema, requiredText } from '@mostakhlas/shared';
import { DUPLICATE, db, one, pgError, pool, sql } from '../core/db.ts';
import { hashPassword, temporaryPassword } from '../features/auth/passwords.ts';

const [rawEmail, ...rawName] = process.argv.slice(2);
const email = emailSchema.safeParse(rawEmail), name = requiredText().safeParse(rawName.join(' '));
try {
  if (!email.success || !name.success) throw new Error('Usage: npm run create-admin -- <email> <name>');
  const password = temporaryPassword();
  await one(db, sql`INSERT INTO users (name, email, password_hash, role_id) SELECT ${name.data}, ${email.data}, ${await hashPassword(password)}, id FROM roles WHERE key = 'ADMIN' RETURNING id`);
  console.log(`Admin created\n  Email:    ${email.data}\n  Password: ${password}\nThe password works once: the system asks for a new one at first sign in.`);
} catch (error) {
  console.error(pgError(error)?.code === DUPLICATE ? 'There is already a user with this email.' : (error as Error).message);
  process.exitCode = 1;
} finally { await pool.end(); }
