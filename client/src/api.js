const BASE = import.meta.env.VITE_API_URL || '/api';

/**
 * Cliente HTTP único. Siempre rutas relativas: en producción las resuelve
 * nginx (mismo origen), en desarrollo el proxy de Vite. Nunca "localhost".
 */
export async function api(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    credentials: 'same-origin',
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
    // Sesión expirada: el AuthProvider escucha este evento y manda al login.
    if (res.status === 401 && !path.startsWith('/auth/')) {
      window.dispatchEvent(new Event('turnos:auth-expired'));
    }
    const error = new Error(data?.error || `Error ${res.status}`);
    error.status = res.status;
    error.details = data?.details ?? null;
    throw error;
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

/** "2026-12-01" -> "miércoles, 2 de diciembre" */
export function longDate(isoDate) {
  const [y, m, d] = String(isoDate).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

/** "2026-12-01" -> "01 · DIC" */
export function compactDate(isoDate) {
  const [, m, d] = String(isoDate).split('-').map(Number);
  const month = new Date(2000, m - 1, 1).toLocaleDateString('es-MX', { month: 'short' });
  return `${String(d).padStart(2, '0')} · ${month.replace('.', '').toUpperCase()}`;
}

const money = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  maximumFractionDigits: 0,
});

export function price(value) {
  const n = Number(value ?? 0);
  return n === 0 ? 'Sin costo' : money.format(n);
}
