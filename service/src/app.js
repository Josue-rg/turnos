import express from 'express';
import cookieParser from 'cookie-parser';

import { isDatabaseUp } from './db.js';
import authRouter from './routes/auth.js';
import servicesRouter from './routes/services.js';
import specialistsRouter from './routes/specialists.js';
import branchesRouter from './routes/branches.js';
import schedulesRouter from './routes/schedules.js';
import usersRouter from './routes/users.js';
import appointmentsRouter from './routes/appointments.js';
import availabilityRouter from './routes/availability.js';

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1); // detrás de nginx: respeta X-Forwarded-Proto / -For

app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

// Cabeceras de seguridad básicas (sin dependencias).
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  next();
});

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

app.use('/api/auth', authRouter);
app.use('/api/services', servicesRouter);
app.use('/api/specialists', specialistsRouter);
app.use('/api/branches', branchesRouter);
app.use('/api/schedules', schedulesRouter);
app.use('/api/users', usersRouter);
app.use('/api/appointments', appointmentsRouter);
app.use('/api/availability', availabilityRouter);

app.use((req, res) => {
  res.status(404).json({ error: `Ruta no encontrada: ${req.method} ${req.originalUrl}` });
});

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  console.error('[api] error no controlado:', err);
  const status = err?.status || 500;
  res.status(status).json({
    error: status === 500 ? 'Error interno del servidor' : err.message,
    ...(err?.details ? { details: err.details } : {}),
  });
});

export default app;
