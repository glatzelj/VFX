import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './config.js';

const COOKIE = 'vfx_admin';
const DAYS = 7;
const secretFile = path.join(DATA_DIR, 'session-secret');
if (!fs.existsSync(secretFile)) fs.writeFileSync(secretFile, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
const secret = fs.readFileSync(secretFile, 'utf8');

const password = () => process.env.ADMIN_PASSWORD || '';
export const MIN_PASSWORD = 12;
export const adminEnabled = () => password().length >= MIN_PASSWORD;
const digest = (s) => crypto.createHmac('sha256', secret).update(s).digest();
// The password is part of the signature, so changing it signs everyone out.
const sign = (expires) => digest(`${expires}:${password()}`).toString('hex');
const equal = (a, b) => crypto.timingSafeEqual(digest(String(a)), digest(String(b)));

const attempts = new Map();
const WINDOW = 15 * 60_000, LIMIT = 8;
function throttled(ip) {
  const now = Date.now();
  for (const [k, v] of attempts) if (now - v.since > WINDOW) attempts.delete(k);
  return (attempts.get(ip)?.count || 0) >= LIMIT;
}

/** Returns an error message, or null after setting the session cookie. */
export function login(req, res) {
  if (throttled(req.ip)) return 'Too many attempts. Wait 15 minutes, then try again.';
  if (!equal(req.body?.password ?? '', password())) {
    const a = attempts.get(req.ip) || { count: 0, since: Date.now() };
    a.count++;
    attempts.set(req.ip, a);
    return 'That password is not right. Check it and try again.';
  }
  attempts.delete(req.ip);
  const expires = Date.now() + DAYS * 86_400_000;
  res.cookie(COOKIE, `${expires}.${sign(expires)}`, { httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: DAYS * 86_400_000, path: '/admin' });
  return null;
}
export const logout = (res) => res.clearCookie(COOKIE, { path: '/admin' });

export function isAdmin(req) {
  if (!adminEnabled()) return false;
  const value = (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) || '';
  const [expires, mac] = decodeURIComponent(value).split('.');
  return Number(expires) > Date.now() && Boolean(mac) && equal(mac, sign(expires));
}

/** Reject form posts that come from another website. */
export function sameOrigin(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  const site = req.get('sec-fetch-site');
  let ok = site === 'same-origin';
  if (!site) { try { ok = new URL(req.get('origin')).host === req.get('host'); } catch { ok = false; } }
  return ok ? next() : res.status(403).send('This form was sent from another site, so it was blocked. Go back, reload the page and try again.');
}
