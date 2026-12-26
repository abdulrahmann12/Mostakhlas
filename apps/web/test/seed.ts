// A small company to test the money screens with. All names are made up.
import { randomUUID } from 'node:crypto';
import { addUser, pool, signIn } from '../../api/test/setup.ts';

await addUser('owner@x.test', 'ADMIN'); await addUser('acc@x.test', 'ACCOUNTANT'); await addUser('eng@x.test', 'ENGINEER'); const holder = await addUser('holder@x.test', 'CUSTODY');
await pool.query("UPDATE users SET name = CASE email WHEN 'owner@x.test' THEN 'مالك تجريبي' WHEN 'acc@x.test' THEN 'محاسب تجريبي' WHEN 'eng@x.test' THEN 'مهندس تجريبي' ELSE 'مهندس موقع' END");
export const api = await signIn('owner@x.test');
export const add = async (path: string, body: object) => { const r = await api.post(path, body); if (r.status !== 201) throw new Error(path + JSON.stringify(r.body)); return r.body.id as number; };
export const client = await add('/clients', { name: 'شركة النور' }), supplier = await add('/parties', { name: 'مورد الأسمنت', type: 'SUPPLIER' });
export const contractor = await add('/parties', { name: 'مقاول المحارة', type: 'CONTRACTOR' });
export const project = await add('/projects', { name: 'فيلا التجمع', clientId: client, contractType: 'FIXED', supervisionFee: 0, supervisionRate: 0, vatEnabled: true });
export const custody = await add('/cash-accounts', { name: 'عهدة الموقع', holderUserId: holder });
export const transaction = (type: string, amount: number, more = {}) => add('/transactions', { type, amount, date: '2026-12-01', requestKey: randomUUID(), ...more });
await transaction('CLIENT_RECEIPT', 114_000_00, { projectId: project }); await transaction('BANK_TO_CASH', 50_000_00); await transaction('CUSTODY_ISSUE', 5_000_00, { custodyId: custody });
