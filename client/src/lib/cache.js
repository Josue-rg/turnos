/**
 * Caché local mínima para el modo offline.
 * Guarda la última respuesta buena de un listado para poder mostrarla
 * cuando no hay red, dejando claro en la interfaz que son datos guardados.
 */
const PREFIX = 'turnos:cache:';

export function cacheSet(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify({ value, at: Date.now() }));
  } catch {
    /* sin espacio o modo privado: se ignora */
  }
}

export function cacheGet(key) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    return JSON.parse(raw).value ?? null;
  } catch {
    return null;
  }
}
