import { Router } from 'express';
import pool from '../db.js';
import {
  SESSION_COOKIE,
  sessionCookie,
  clearCookieOptions,
  signToken,
  verifyPassword,
  hashPassword,
} from '../lib/auth.js';
import { isEmail, isName, isPhone, isPassword, badRequest } from '../lib/validate.js';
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
      'SELECT id, name, email, role, phone, specialist_id, active, password_hash FROM users WHERE email = ? LIMIT 1',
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
      specialist_id: user.specialist_id,
    });
  } catch (err) {
    return next(err);
  }
});

/** Datos comunes de alta: mismos campos y mensajes para registro y setup. */
function accountDetails({ name, email, password, phone }, { requirePassword = true } = {}) {
  const details = [];
  if (!isName(name)) details.push({ field: 'name', message: 'Nombre de 3 a 120 caracteres' });
  if (!isEmail(email)) details.push({ field: 'email', message: 'Correo inválido' });
  if (requirePassword && !isPassword(password)) {
    details.push({ field: 'password', message: 'Contraseña de 8 a 72 caracteres' });
  }
  if (phone !== null && phone !== undefined && phone !== '' && !isPhone(phone)) {
    details.push({ field: 'phone', message: 'Teléfono inválido (mínimo 7 dígitos)' });
  }
  return details;
}

async function superAdmins() {
  const [[{ total }]] = await pool.query(
    "SELECT COUNT(*) AS total FROM users WHERE role = 'SUPERADMIN'",
  );
  return Number(total);
}

/**
 * GET /api/auth/setup — ¿hace falta crear el primer SuperAdmin?
 * Permite que una instalación nueva nunca quede bloqueada.
 */
router.get('/setup', async (_req, res, next) => {
  try {
    res.json({ needed: (await superAdmins()) === 0 });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/setup — crea el primer SuperAdmin.
 * Solo funciona mientras no exista ninguno; después se crean desde Catálogos.
 */
router.post('/setup', async (req, res, next) => {
  try {
    if ((await superAdmins()) > 0) {
      return res.status(409).json({ error: 'Ya existe un administrador. Inicia sesión.' });
    }

    const { name, email, password, phone = null } = req.body ?? {};
    const details = accountDetails({ name, email, password, phone });
    if (details.length) return badRequest(res, details);

    const emailNorm = String(email).toLowerCase().trim();
    const [exists] = await pool.query('SELECT id FROM users WHERE email = ? LIMIT 1', [emailNorm]);
    if (exists.length) {
      return res.status(409).json({ error: 'Ese correo ya está registrado' });
    }

    const [result] = await pool.query(
      'INSERT INTO users (name, email, password_hash, role, phone) VALUES (?, ?, ?, ?, ?)',
      [String(name).trim(), emailNorm, await hashPassword(password), 'SUPERADMIN', phone || null],
    );
    const [rows] = await pool.query(
      'SELECT id, name, email, role, phone, specialist_id FROM users WHERE id = ?',
      [result.insertId],
    );
    const user = rows[0];
    res.cookie(SESSION_COOKIE, signToken(user), sessionCookie(req));
    return res.status(201).json(user);
  } catch (err) {
    return next(err);
  }
});

/** POST /api/auth/register — alta pública de clientes. El rol nunca se elige. */
router.post('/register', async (req, res, next) => {
  try {
    const { name, email, password, phone = null } = req.body ?? {};
    const details = accountDetails({ name, email, password, phone });
    if (details.length) return badRequest(res, details);

    const emailNorm = String(email).toLowerCase().trim();
    const [exists] = await pool.query('SELECT id FROM users WHERE email = ? LIMIT 1', [emailNorm]);
    if (exists.length) {
      return res.status(409).json({ error: 'Ya existe una cuenta con ese correo' });
    }

    const [result] = await pool.query(
      'INSERT INTO users (name, email, password_hash, role, phone) VALUES (?, ?, ?, ?, ?)',
      [String(name).trim(), emailNorm, await hashPassword(password), 'CLIENTE', phone || null],
    );
    const [rows] = await pool.query(
      'SELECT id, name, email, role, phone, specialist_id FROM users WHERE id = ?',
      [result.insertId],
    );
    const user = rows[0];
    res.cookie(SESSION_COOKIE, signToken(user), sessionCookie(req));
    return res.status(201).json(user);
  } catch (err) {
    if (err?.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Ya existe una cuenta con ese correo' });
    }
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
  const { id, name, email, role, phone, specialist_id } = req.user;
  res.json({ id, name, email, role, phone, specialist_id });
});

export default router;
