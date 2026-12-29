import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { db } from './db.mjs';

const SESSION_MS = 8 * 60 * 60 * 1000;

export const sha256 = (value) => createHash('sha256').update(value).digest('hex');
export const secureCompare = (left, right) => {
  const a = Buffer.from(String(left || ''));
  const b = Buffer.from(String(right || ''));
  return a.length === b.length && timingSafeEqual(a, b);
};
export const makePassword = (password) => {
  const salt = randomBytes(16).toString('hex');
  return { salt, hash: scryptSync(password, salt, 64).toString('hex') };
};
export const checkPassword = (password, salt, hash) => secureCompare(scryptSync(password, salt, 64).toString('hex'), hash);

export function createSession(adminId) {
  const token = randomBytes(32).toString('base64url');
  const csrf = randomBytes(24).toString('base64url');
  const expiresAt = Date.now() + SESSION_MS;
  db.prepare('INSERT INTO sessions(token_hash, admin_id, csrf_token, expires_at) VALUES (?, ?, ?, ?)').run(sha256(token), adminId, csrf, expiresAt);
  return { token, csrf, expiresAt };
}

export function getSession(token) {
  if (!token) return null;
  const row = db.prepare(`SELECT sessions.admin_id, sessions.csrf_token, sessions.expires_at, admins.email
    FROM sessions JOIN admins ON admins.id = sessions.admin_id
    WHERE sessions.token_hash = ? AND sessions.expires_at > ?`).get(sha256(token), Date.now());
  if (!row) return null;
  return { ...row, tokenHash: sha256(token) };
}

export function revokeSession(token) {
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
}

export function purgeExpiredSessions() {
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
}

