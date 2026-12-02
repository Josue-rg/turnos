const BASE = import.meta.env.VITE_API_URL || '/api';

/**
 * Cliente HTTP único. Siempre rutas relativas: en producción las resuelve
 * nginx (mismo origen), en desarrollo el proxy de Vite. Nunca "localhost".
 */
export async function api(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text };
  }

  if (!res.ok) {
    const message = data?.error || `Error ${res.status}`;
    throw new Error(message);
  }
  return data;
}

/** Fecha local en formato YYYY-MM-DD (nunca en UTC, para no saltar de día). */
export function todayISO() {
  return new Date().toLocaleDateString('sv-SE');
}

/** "2026-12-01 10:30:00" -> "10:30" */
export function timeOf(sqlDateTime) {
  return String(sqlDateTime ?? '').slice(11, 16);
}

/** "2026-12-01 10:30:00" -> "lun 1 dic" */
export function prettyDate(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('es-MX', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}
