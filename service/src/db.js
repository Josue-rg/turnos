import mysql from 'mysql2/promise';

/**
 * Pool único de conexiones.
 *
 * dateStrings: true  ->  los DATETIME viajan como texto ("2026-12-01 10:30:00").
 * Es a propósito: así no hay conversiones de zona horaria entre MySQL, Node y
 * el navegador. Una cita a las 10:30 es a las 10:30, sin sorpresas.
 */
const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'turnos_user',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'turnos_db',
  charset: 'utf8mb4',
  dateStrings: true,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  connectTimeout: 10000,
});

/**
 * El contenedor de la DB puede tardar en aceptar conexiones aunque ya exista.
 * En vez de tumbar el arranque, reintenta con espera progresiva — pero si el
 * error es de configuración (base inexistente o credenciales malas), falla al
 * instante: reintentar 30 veces no lo va a arreglar.
 */
const FATAL_CODES = new Set([
  'ER_BAD_DB_ERROR',
  'ER_ACCESS_DENIED_ERROR',
  'ER_DBACCESS_DENIED_ERROR',
]);

export async function waitForDatabase({ attempts = 30, delayMs = 3000 } = {}) {
  for (let i = 1; i <= attempts; i += 1) {
    try {
      const conn = await pool.getConnection();
      await conn.ping();
      conn.release();
      console.log(`[db] conexión establecida (intento ${i}/${attempts})`);
      return true;
    } catch (err) {
      const code = err?.code || err?.message || 'error desconocido';

      if (FATAL_CODES.has(err?.code)) {
        console.error(`[db] error de configuración: ${code}`);
        if (err.code === 'ER_BAD_DB_ERROR') {
          console.error(
            `[db] la base "${process.env.DB_NAME}" no existe. La infraestructura debe crearla y otorgar permisos.`,
          );
        } else {
          console.error('[db] credenciales rechazadas: revisar DB_USER y DB_PASSWORD.');
        }
        return false;
      }

      console.warn(`[db] intento ${i}/${attempts} falló: ${code}`);
      if (i < attempts) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
  return false;
}

export async function isDatabaseUp() {
  try {
    await pool.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

export default pool;
