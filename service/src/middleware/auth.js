import pool from '../db.js';
import { SESSION_COOKIE, verifyToken } from '../lib/auth.js';

/**
 * Exige sesión válida. Relee el usuario de la base en cada petición para que
 * desactivar una cuenta (o cambiarle el rol) surta efecto de inmediato,
 * sin esperar a que expire el token.
 */
export async function requireAuth(req, res, next) {
  try {
    const token = req.cookies?.[SESSION_COOKIE];
    const payload = verifyToken(token);
    if (!payload) {
      return res.status(401).json({ error: 'Sesión inválida o expirada' });
    }

    const [rows] = await pool.query(
      'SELECT id, name, email, role, phone, specialist_id, active FROM users WHERE id = ? LIMIT 1',
      [payload.sub],
    );
    const user = rows[0];
    if (!user || !user.active) {
      return res.status(401).json({ error: 'Usuario inactivo o inexistente' });
    }

    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
}

/** Restringe por rol. Se usa siempre después de requireAuth. */
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'No autenticado' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'No tienes permisos para esta acción' });
    }
    return next();
  };
}

export const isStaff = (user) => user && (user.role === 'SUPERADMIN' || user.role === 'RECEPCIONISTA');
