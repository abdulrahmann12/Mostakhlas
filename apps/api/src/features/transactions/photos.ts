import type { Request, RequestHandler } from 'express';
import express, { Router } from 'express';
import { type Db, db, one, sql } from '../../core/db.ts';
import { AppError, forbidden, notFound } from '../../core/errors.ts';
import { actorOf, idParam, needAny } from '../../core/http.ts';
import { transactionDetail } from './transactions.service.ts';

const MAX_PHOTOS = 6;
/** Vercel accepts up to 4.5 MB. The form makes photos much smaller than this. */
export const readPhoto: RequestHandler = express.raw({ type: 'image/*', limit: '4mb' });

/** Reads the first bytes, because the browser's own description of a file cannot be trusted. */
function imageType(data: Buffer): string | null {
  if (data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}
async function save(on: Db, req: Request): Promise<number> {
  const id = idParam(req), actor = actorOf(req), t = await transactionDetail(actor, id);
  if (!t.can.edit && t.createdBy !== actor.id) throw forbidden();
  const type = Buffer.isBuffer(req.body) ? imageType(req.body) : null;
  if (!type || t.photoIds.length >= MAX_PHOTOS) throw new AppError(422, 'photo_invalid');
  return (await one<{ id: number }>(on, sql`INSERT INTO photos (transaction_id, mime, data, created_by) VALUES (${id}, ${type}, ${req.body}, ${actor.id}) RETURNING id`))!.id;
}

export const photosRoutes = Router();
photosRoutes.post('/:id/photos', needAny('transactions.create', 'transactions.edit', 'ownCustody.create'), readPhoto, async (req, res) => { res.status(201).json({ id: await save(db, req) }); });
photosRoutes.get('/:id/photos/:photoId', needAny('transactions.view', 'ownCustody.view'), async (req, res) => {
  const t = await transactionDetail(actorOf(req), idParam(req)), photoId = Number(req.params.photoId);
  if (!t.photoIds.includes(photoId)) throw notFound();
  const photo = await one<{ mime: string; data: Buffer }>(db, sql`SELECT mime, data FROM photos WHERE id = ${photoId}`);
  res.set({ 'Content-Type': photo!.mime, 'Content-Disposition': 'inline' }).send(photo!.data);
});
