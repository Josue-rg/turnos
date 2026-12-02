import { Router } from 'express';
import pool from '../db.js';
import { normalizeDateTime, isValidDate } from '../lib/time.js';

const router = Router();

const STATUSES = ['PENDIENTE', 'CONFIRMADA', 'CANCELADA', 'ATENDIDA'];

const SELECT_BASE = `
  SELECT a.id, a.service_id, a.specialist_id, a.client_name, a.client_phone,
         a.starts_at, a.duration_min, a.status, a.notes,
         s.name AS service_name, sp.name AS specialist_name
    FROM appointments a
    JOIN services s      ON s.id = a.service_id
    LEFT JOIN specialists sp ON sp.id = a.specialist_id
`;

/** GET /api/appointments?date=YYYY-MM-DD — agenda del día. */
router.get('/', async (req, res, next) => {
  try {
    const { date } = req.query;
    if (date && !isValidDate(date)) {
      return res.status(400).json({ error: 'Parámetro date inválido (YYYY-MM-DD)' });
    }
    const [rows] = date
      ? await pool.query(
          `${SELECT_BASE} WHERE DATE(a.starts_at) = ? ORDER BY a.starts_at`,
          [date],
        )
      : await pool.query(`${SELECT_BASE} ORDER BY a.starts_at DESC LIMIT 200`);
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

/** GET /api/appointments/:id — detalle de una cita. */
router.get('/:id', async (req, res, next) => {
  try {
    const [rows] = await pool.query(`${SELECT_BASE} WHERE a.id = ?`, [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Cita no encontrada' });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

/** POST /api/appointments — reservar. */
router.post('/', async (req, res, next) => {
  try {
    const {
      service_id: serviceId,
      specialist_id: specialistId = null,
      client_name: clientName,
      client_phone: clientPhone,
      starts_at: startsAt,
      notes = null,
    } = req.body ?? {};

    if (!serviceId) return res.status(400).json({ error: 'service_id es obligatorio' });
    if (!clientName || String(clientName).trim().length < 3) {
      return res.status(400).json({ error: 'client_name es obligatorio (mín. 3 caracteres)' });
    }
    if (!clientPhone || String(clientPhone).trim().length < 7) {
      return res.status(400).json({ error: 'client_phone es obligatorio (mín. 7 caracteres)' });
    }

    const startsAtSql = normalizeDateTime(startsAt);
    if (!startsAtSql) {
      return res.status(400).json({ error: 'starts_at inválido (usar YYYY-MM-DD HH:mm)' });
    }

    const [services] = await pool.query(
      'SELECT duration_min FROM services WHERE id = ? AND active = 1',
      [serviceId],
    );
    if (services.length === 0) {
      return res.status(400).json({ error: 'El servicio no existe o está inactivo' });
    }

    const [result] = await pool.query(
      `INSERT INTO appointments
         (service_id, specialist_id, client_name, client_phone,
          starts_at, duration_min, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        serviceId,
        specialistId || null,
        String(clientName).trim(),
        String(clientPhone).trim(),
        startsAtSql,
        services[0].duration_min,
        notes ? String(notes).slice(0, 255) : null,
      ],
    );

    const [created] = await pool.query(`${SELECT_BASE} WHERE a.id = ?`, [result.insertId]);
    res.status(201).json(created[0]);
  } catch (err) {
    // uq_specialist_slot: el especialista ya tiene una cita a esa hora.
    if (err?.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Ese especialista ya tiene una cita en ese horario' });
    }
    next(err);
  }
});

/** PATCH /api/appointments/:id/status — confirmar, cancelar, etc. */
router.patch('/:id/status', async (req, res, next) => {
  try {
    const { status } = req.body ?? {};
    if (!STATUSES.includes(status)) {
      return res.status(400).json({ error: `status debe ser uno de: ${STATUSES.join(', ')}` });
    }

    const [result] = await pool.query(
      'UPDATE appointments SET status = ? WHERE id = ?',
      [status, req.params.id],
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Cita no encontrada' });
    }

    const [updated] = await pool.query(`${SELECT_BASE} WHERE a.id = ?`, [req.params.id]);
    res.json(updated[0]);
  } catch (err) {
    next(err);
  }
});

export default router;
