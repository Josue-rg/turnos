import { Router } from 'express';
import pool from '../db.js';
import {
  SESSION_COOKIE,
  sessionCookie,
  clearCookieOptions,
  signToken,
  verifyPassword,
} from '../lib/auth.js';
import { isEmail, badRequest } from '../lib/validate.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

/* Límite simple en memoria: 5 fallos por IP+correo en 15 minutos.
   Suficiente para frenar fuerza bruta sin agregar infraestructura. */
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const attempts = new Map();

const attemptKey = (req, email) => `${req.ip}:${String(email).toLowerCase()}`;

function blocked(key) {
  const entry = attempts.get(key);
  if (!entry) return false;
  if (Date.now() - entry.first > WINDOW_MS) {
    attempts.delete(key);
    return false;
  }
  return entry.count >= MAX_ATTEMPTS;
}

function registerFailure(key) {
  const entry = attempts.get(key);
  if (!entry || Date.now() - entry.first > WINDOW_MS) {
    attempts.set(key, { count: 1, first: Date.now() });
    return;
  }
  entry.count += 1;
}

/** POST /api/auth/login */
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body ?? {};

    const details = [];
    if (!isEmail(email)) details.push({ field: 'email', message: 'Correo inválido' });
    if (typeof password !== 'string' || password.length === 0) {
      details.push({ field: 'password', message: 'La contraseña es obligatoria' });
    }
    if (details.length) return badRequest(res, details);

    const key = attemptKey(req, email);
    if (blocked(key)) {
      return res
        .status(429)
        .json({ error: 'Demasiados intentos. Intenta de nuevo en 15 minutos.' });
    }

    const [rows] = await pool.query(
      'SELECT id, name, email, role, phone, active, password_hash FROM users WHERE email = ? LIMIT 1',
      [String(email).toLowerCase().trim()],
    );
    const user = rows[0];

    const ok = user ? await verifyPassword(password, user.password_hash) : false;
    if (!ok || !user.active) {
      registerFailure(key);
      return res.status(401).json({ error: 'Credenciales incorrectas' });
    }

    attempts.delete(key);
    res.cookie(SESSION_COOKIE, signToken(user), sessionCookie(req));

    return res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone,
    });
  } catch (err) {
    return next(err);
  }
});

/** POST /api/auth/logout */
router.post('/logout', (_req, res) => {
  res.clearCookie(SESSION_COOKIE, clearCookieOptions());
  res.json({ ok: true });
});

/** GET /api/auth/me */
router.get('/me', requireAuth, (req, res) => {
  const { id, name, email, role, phone } = req.user;
  res.json({ id, name, email, role, phone });
});

export default router;
