import { Router } from 'express';
import pool from '../db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { isTime, isWeekday, isDuration, badRequest } from '../lib/validate.js';
import { minutesOf } from '../lib/time.js';

const router = Router();

router.use(requireAuth);

const SELECT =
  'SELECT id, branch_id, weekday, open_time, close_time, slot_min, active FROM schedules';

/** GET /api/schedules — horario de atención (global por ahora). */
router.get('/', async (req, res, next) => {
  try {
    const includeInactive = req.user.role === 'SUPERADMIN' && req.query.all === '1';
    const [rows] = await pool.query(
      `${SELECT} ${includeInactive ? '' : 'WHERE active = 1'} ORDER BY weekday ASC`,
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/schedules/:weekday — SuperAdmin.
 * Un solo horario por día (branch_id NULL = horario general del negocio).
 * Se actualiza si existe; si no, se inserta.
 */
router.put('/:weekday', requireRole('SUPERADMIN'), async (req, res, next) => {
  try {
    const { weekday } = req.params;
    if (!isWeekday(weekday)) return res.status(400).json({ error: 'Día inválido (0 a 6)' });

    const { open_time: openTime, close_time: closeTime, slot_min: slotMin = 30, active } =
      req.body ?? {};

    const details = [];
    if (!isTime(openTime)) details.push({ field: 'open_time', message: 'Hora de apertura inválida' });
    if (!isTime(closeTime)) {
      details.push({ field: 'close_time', message: 'Hora de cierre inválida' });
    }
    if (!isDuration(slotMin)) {
      details.push({ field: 'slot_min', message: 'El intervalo debe ser de 5 a 240 minutos' });
    }
    if (details.length) return badRequest(res, details);

    if (minutesOf(openTime) >= minutesOf(closeTime)) {
      return res.status(400).json({ error: 'La apertura debe ser antes del cierre' });
    }

    const [existing] = await pool.query(
      'SELECT id FROM schedules WHERE weekday = ? AND branch_id IS NULL LIMIT 1',
      [weekday],
    );

    if (existing.length) {
      await pool.query(
        `UPDATE schedules
            SET open_time = ?, close_time = ?, slot_min = ?, active = ?
          WHERE id = ?`,
        [openTime, closeTime, Number(slotMin), active === false ? 0 : 1, existing[0].id],
      );
    } else {
      await pool.query(
        'INSERT INTO schedules (weekday, open_time, close_time, slot_min, active) VALUES (?, ?, ?, ?, ?)',
        [weekday, openTime, closeTime, Number(slotMin), active === false ? 0 : 1],
      );
    }

    const [rows] = await pool.query(
      `${SELECT} WHERE weekday = ? AND branch_id IS NULL ORDER BY id DESC LIMIT 1`,
      [weekday],
    );
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

export default router;
