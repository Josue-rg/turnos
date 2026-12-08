import { Router } from 'express';
import pool from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { isPositiveId } from '../lib/validate.js';
import {
  isValidDate,
  weekdayOf,
  minutesOf,
  generateSlots,
  rangesOverlap,
  localNow,
} from '../lib/time.js';

const router = Router();

router.use(requireAuth);

/**
 * GET /api/availability?date=YYYY-MM-DD&service_id=1[&specialist_id=2][&branch_id=3]
 *
 * Devuelve solo los horarios en los que el servicio alcanza a terminar dentro
 * del horario de atención y ningún especialista (o el elegido) está ocupado.
 * Si no se elige especialista, se asigna el primero libre de la sucursal.
 */
router.get('/', async (req, res, next) => {
  try {
    const { date, service_id: serviceId, specialist_id: specialistId, branch_id: branchId } =
      req.query;

    if (!isValidDate(date)) {
      return res.status(400).json({ error: 'Fecha inválida (YYYY-MM-DD)' });
    }
    if (!isPositiveId(serviceId)) {
      return res.status(400).json({ error: 'Selecciona un servicio válido' });
    }
    if (specialistId != null && specialistId !== '' && !isPositiveId(specialistId)) {
      return res.status(400).json({ error: 'Especialista inválido' });
    }
    if (branchId != null && branchId !== '' && !isPositiveId(branchId)) {
      return res.status(400).json({ error: 'Sucursal inválida' });
    }

    const [services] = await pool.query(
      'SELECT id, duration_min FROM services WHERE id = ? AND active = 1 LIMIT 1',
      [serviceId],
    );
    const service = services[0];
    if (!service) {
      return res.status(404).json({ error: 'El servicio no existe o está inactivo' });
    }

    // Especialistas candidatos: el elegido o todos los activos (de la sucursal).
    const params = [];
    let sql = 'SELECT id, branch_id FROM specialists WHERE active = 1';
    if (specialistId) {
      sql += ' AND id = ?';
      params.push(Number(specialistId));
    }
    if (branchId) {
      sql += ' AND branch_id = ?';
      params.push(Number(branchId));
    }
    const [specialists] = await pool.query(sql, params);
    if (specialists.length === 0) {
      return res.json({ date, service_id: Number(serviceId), duration_min: service.duration_min, slots: [] });
    }

    // Horario del día: primero el específico de la sucursal, luego el general.
    const weekday = weekdayOf(date);
    const [schedules] = branchId
      ? await pool.query(
          `SELECT open_time, close_time, slot_min
             FROM schedules
            WHERE weekday = ? AND active = 1 AND (branch_id = ? OR branch_id IS NULL)
            ORDER BY branch_id IS NULL ASC
            LIMIT 1`,
          [weekday, Number(branchId)],
        )
      : await pool.query(
          `SELECT open_time, close_time, slot_min
             FROM schedules
            WHERE weekday = ? AND active = 1 AND branch_id IS NULL
            LIMIT 1`,
          [weekday],
        );

    if (schedules.length === 0) {
      return res.json({ date, service_id: Number(serviceId), duration_min: service.duration_min, slots: [] });
    }
    const schedule = schedules[0];

    const ids = specialists.map((s) => s.id);
    const [busyRows] = await pool.query(
      `SELECT specialist_id, starts_at, duration_min
         FROM appointments
        WHERE DATE(starts_at) = ? AND status <> 'CANCELADA' AND specialist_id IN (?)
        ORDER BY starts_at`,
      [date, ids],
    );

    const busy = new Map(ids.map((id) => [id, []]));
    for (const row of busyRows) {
      const start = minutesOf(row.starts_at);
      if (start == null) continue;
      busy.get(row.specialist_id)?.push([start, start + Number(row.duration_min)]);
    }

    // Se cargan primero los especialistas con menos citas, para repartir.
    const ordered = [...specialists].sort(
      (a, b) => (busy.get(a.id)?.length ?? 0) - (busy.get(b.id)?.length ?? 0),
    );

    const candidates = generateSlots({
      openTime: schedule.open_time,
      closeTime: schedule.close_time,
      durationMin: service.duration_min,
      stepMin: schedule.slot_min,
    });

    const now = localNow();
    const duration = Number(service.duration_min);
    const slots = [];

    for (const time of candidates) {
      const startsAt = `${date} ${time}:00`;
      if (startsAt <= now) continue; // no se puede reservar el pasado

      const start = minutesOf(time);
      const end = start + duration;
      const free = ordered.find((specialist) =>
        (busy.get(specialist.id) ?? []).every(
          ([busyStart, busyEnd]) => !rangesOverlap(start, end, busyStart, busyEnd),
        ),
      );

      if (free) slots.push({ time, specialist_id: free.id });
    }

    res.json({
      date,
      service_id: Number(serviceId),
      duration_min: duration,
      slots,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
