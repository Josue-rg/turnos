/**
 * Utilidades de fecha/hora sin dependencias.
 *
 * Convención del proyecto: TODO se maneja como hora local "de pared"
 * en formato SQL `YYYY-MM-DD HH:mm:ss`. No se usan objetos Date para
 * cálculos de agenda, así se evita cualquier desfase por zona horaria.
 */

const SQL_DATETIME = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** Verifica que un "YYYY-MM-DD HH:mm:ss" represente un instante real. */
function isValidDateTimeParts(datePart, timePart) {
  const [y, m, d] = datePart.split('-').map(Number);
  const [hh, mm, ss = 0] = timePart.split(':').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  if (hh > 23 || mm > 59 || ss > 59) return false;

  const probe = new Date(Date.UTC(y, m - 1, d));
  return (
    probe.getUTCFullYear() === y &&
    probe.getUTCMonth() === m - 1 &&
    probe.getUTCDate() === d
  );
}

/** Acepta "2026-12-01T10:30", "2026-12-01 10:30" o con segundos. */
export function normalizeDateTime(value) {
  if (typeof value !== 'string') return null;
  const raw = value.trim().replace('T', ' ');

  let candidate = null;
  if (SQL_DATETIME.test(raw)) {
    candidate = raw;
  } else if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(raw)) {
    candidate = `${raw}:00`;
  }
  if (!candidate) return null;

  const [datePart, timePart] = candidate.split(' ');
  return isValidDateTimeParts(datePart, timePart) ? candidate : null;
}

export function isValidDate(value) {
  if (typeof value !== 'string' || !DATE_ONLY.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const probe = new Date(Date.UTC(y, m - 1, d));
  return (
    probe.getUTCFullYear() === y &&
    probe.getUTCMonth() === m - 1 &&
    probe.getUTCDate() === d
  );
}

export function toMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function toHHmm(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Genera los horarios disponibles de un día, dado el horario del negocio.
 * Se usa en la pantalla de reserva para no dejar capturar horas imposibles.
 */
export function buildSlots({
  date,
  openTime = '09:00',
  closeTime = '19:00',
  durationMin = 30,
  stepMin = 30,
}) {
  if (!isValidDate(date)) return [];
  const start = toMinutes(openTime);
  const end = toMinutes(closeTime);
  const slots = [];
  for (let t = start; t + durationMin <= end; t += stepMin) {
    slots.push(`${date} ${toHHmm(t)}:00`);
  }
  return slots;
}
