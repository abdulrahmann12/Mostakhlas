import { changePasswordSchema, loginSchema, profileSchema } from '@mostakhlas/shared';
import { Router } from 'express';
import { db } from '../../core/db.ts';
import { actorOf, parse } from '../../core/http.ts';
import { changePassword, checkLogin, recordLogin, sessionInfo, updateProfile } from './auth.service.ts';
import { endSession, startSession, tokenOf } from './sessions.ts';

export const authRoutes = Router();

authRoutes.post('/login', async (req, res) => {
  const { email, password } = parse(loginSchema, req.body);
  const userId = await checkLogin(email, password, req.ip ?? '');
  await endSession(res, tokenOf(req.headers.cookie));
  await startSession(db, res, userId);
  await recordLogin(userId);
  res.json(await sessionInfo(userId));
});
authRoutes.post('/logout', async (req, res) => {
  await endSession(res, tokenOf(req.headers.cookie));
  res.status(204).end();
});
authRoutes.get('/me', async (req, res) => { res.json(await sessionInfo(actorOf(req).id)); });
authRoutes.put('/me', async (req, res) => {
  const { name, locale } = parse(profileSchema, req.body);
  await updateProfile(actorOf(req).id, name, locale);
  res.json(await sessionInfo(actorOf(req).id));
});
authRoutes.post('/password', async (req, res) => {
  const { id } = actorOf(req);
  const { current, next } = parse(changePasswordSchema, req.body);
  await changePassword(id, current, next); // signs out every device
  await startSession(db, res, id);
  res.json(await sessionInfo(id));
});
