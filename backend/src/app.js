import express from 'express';
import { isDatabaseUp } from './db.js';
import servicesRouter from './routes/services.js';
import appointmentsRouter from './routes/appointments.js';

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1); // detrás de nginx: respeta X-Forwarded-Proto/-For

app.use(express.json({ limit: '100kb' }));

/**
 * Health check real: no basta con que el proceso viva, tiene que llegar a la DB.
 * Lo usa el healthcheck de Docker, el smoke test de Jenkins y el proxy.
 */
app.get('/health', async (_req, res) => {
  const db = await isDatabaseUp();
  res.status(db ? 200 : 503).json({
    status: db ? 'ok' : 'degraded',
    db: db ? 'up' : 'down',
    uptime: Math.round(process.uptime()),
  });
});

app.use('/api/services', servicesRouter);
app.use('/api/appointments', appointmentsRouter);

app.use((req, res) => {
  res.status(404).json({ error: `Ruta no encontrada: ${req.method} ${req.originalUrl}` });
});

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  console.error('[api] error no controlado:', err);
  const status = err?.status || 500;
  res.status(status).json({
    error: status === 500 ? 'Error interno del servidor' : err.message,
  });
});

export default app;
