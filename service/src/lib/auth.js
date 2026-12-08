import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

export const SESSION_COOKIE = 'turnos_session';
const SESSION_HOURS = 8;

function secret() {
  const value = process.env.JWT_SECRET;
  if (!value || value.length < 24) {
    throw new Error('JWT_SECRET no está configurado (mínimo 24 caracteres).');
  }
  return value;
}

/** Verifica al arrancar que exista un secreto usable. */
export function assertAuthConfigured() {
  secret();
}

export async function hashPassword(plain) {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(plain, hash) {
  if (!hash) return false;
  return bcrypt.compare(plain, hash);
}

export function signToken(user) {
  return jwt.sign(
    { sub: String(user.id), role: user.role, name: user.name },
    secret(),
    { expiresIn: `${SESSION_HOURS}h`, issuer: 'turnos' },
  );
}

/** Devuelve el payload o null. Nunca lanza: un token roto es "no autenticado". */
export function verifyToken(token) {
  if (!token) return null;
  try {
    return jwt.verify(token, secret(), { issuer: 'turnos' });
  } catch {
    return null;
  }
}

/**
 * Cookie de sesión httpOnly. `secure` se decide por la petición real:
 * detrás del proxy con X-Forwarded-Proto=https queda en true; en local, false.
 */
export function sessionCookie(req) {
  const forwarded = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: req.secure || forwarded === 'https',
    path: '/',
    maxAge: SESSION_HOURS * 60 * 60 * 1000,
  };
}

export function clearCookieOptions() {
  return { httpOnly: true, sameSite: 'lax', path: '/' };
}
