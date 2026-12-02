import app from './app.js';
import pool, { waitForDatabase } from './db.js';
import { bootstrapSchema } from './bootstrap.js';
import { assertAuthConfigured } from './lib/auth.js';

const PORT = Number(process.env.PORT || 8080);

async function main() {
  console.log('[boot] iniciando turnos-api');

  try {
    assertAuthConfigured();
  } catch (err) {
    console.error(`[boot] ${err.message}`);
    console.error('[boot] definir JWT_SECRET en el archivo de entorno (mínimo 24 caracteres).');
    process.exit(1);
  }

  const connected = await waitForDatabase();
  if (!connected) {
    console.error('[boot] no se pudo conectar a la base de datos. Abortando.');
    console.error('[boot] revisar DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD y la red NET.');
    process.exit(1);
  }

  await bootstrapSchema();

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[boot] API escuchando en 0.0.0.0:${PORT}`);
  });

  const shutdown = async (signal) => {
    console.log(`[boot] ${signal} recibido, cerrando...`);
    server.close(async () => {
      await pool.end().catch(() => {});
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  console.error('[boot] error fatal:', err);
  process.exit(1);
});
