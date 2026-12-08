/**
 * Validaciones de entrada, sin dependencias.
 * Cada función devuelve true/false para poder acumular errores por campo
 * y responder 400 con detalle, en vez de un error genérico.
 */

export const ROLES = ['SUPERADMIN', 'RECEPCIONISTA', 'ESPECIALISTA', 'CLIENTE'];
export const STATUSES = ['PENDIENTE', 'CONFIRMADA', 'CANCELADA', 'ATENDIDA'];
export const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];

const trim = (v) => (typeof v === 'string' ? v.trim() : '');

export function isEmail(value) {
  const v = trim(value);
  return v.length >= 5 && v.length <= 160 && /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/.test(v);
}

export function isName(value, { min = 3, max = 120 } = {}) {
  const v = trim(value);
  return v.length >= min && v.length <= max;
}

export function isPhone(value) {
  const v = trim(value);
  return /^[0-9+()\s-]{7,20}$/.test(v) && v.replace(/\D/g, '').length >= 7;
}

export function isPassword(value) {
  return typeof value === 'string' && value.length >= 8 && value.length <= 72;
}

export function isRole(value) {
  return ROLES.includes(value);
}

export function isStatus(value) {
  return STATUSES.includes(value);
}

/** "HH:MM" o "HH:mm:ss", entre 00:00 y 23:59. */
export function isTime(value) {
  if (typeof value !== 'string') return false;
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(value.trim());
  return Boolean(match);
}

/** Día de la semana: 0 = domingo … 6 = sábado. */
export function isWeekday(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= 6;
}

export function isDuration(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 5 && n <= 240;
}

export function isPrice(value) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= 1_000_000;
}

export function isPositiveId(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0;
}

/** Respuesta 400 uniforme: { error, details: [{ field, message }] } */
export function badRequest(res, details) {
  return res.status(400).json({ error: 'Datos inválidos', details });
}
