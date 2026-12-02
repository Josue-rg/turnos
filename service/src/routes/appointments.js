import { Router } from 'express';
import pool from '../db.js';
import { requireAuth, requireRole, isStaff } from '../middleware/auth.js';
import { normalizeDateTime, isValidDate } from '../lib/time.js';
import { isName, isPhone, isStatus, badRequest, isPositiveId } from '../lib/validate.js';

const router = Router();

router.use(requireAuth);

const SELECT_BASE = `
  SELECT a.id, a.service_id, a.specialist_id, a.client_id, a.client_name, a.client_phone,
         a.starts_at, a.duration_min, a.status, a.notes,
         s.name AS service_name, sp.name AS specialist_name
    FROM appointments a
    JOIN services s           ON s.id = a.service_id
    LEFT JOIN specialists sp  ON sp.id = a.specialist_id
`;

/**
 * Regla de visibilidad:
 *   staff   -> todas las citas
 *   cliente -> solo las suyas
 */
function visibility(user, alias = 'a') {
  return isStaff(user) ? { sql: '1 = 1', params: [] } : { sql: `${alias}.client_id = ?`, params: [user.id] };
}

/** GET /api/appointments?date=YYYY-MM-DD */
router.get('/', async (req, res, next) => {
  try {
    const { date } = req.query;
    if (date && !isValidDate(date)) {
      return res.status(400).json({ error: 'Parámetro date inválido (YYYY-MM-DD)' });
    }

    const scope = visibility(req.user);
    const where = [scope.sql];
    const params = [...scope.params];

    if (date) {
      where.push('DATE(a.starts_at) = ?');
      params.push(date);
    }

    const [rows] = await pool.query(
      `${SELECT_BASE} WHERE ${where.join(' AND ')} ORDER BY a.starts_at ${
        date ? 'ASC' : 'DESC'
      } LIMIT 200`,
      params,
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

/** GET /api/appointments/:id */
router.get('/:id', async (req, res, next) => {
  try {
    const scope = visibility(req.user);
    const [rows] = await pool.query(
      `${SELECT_BASE} WHERE a.id = ? AND ${scope.sql}`,
      [req.params.id, ...scope.params],
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Cita no encontrada' });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

/** POST /api/appointments */
router.post('/', async (req, res, next) => {
  try {
    const body = req.body ?? {};
    const staff = isStaff(req.user);

    // Un cliente no puede reservar a nombre de otra persona.
    const clientName = staff ? body.client_name : req.user.name;
    const clientPhone = staff ? body.client_phone : body.client_phone || req.user.phone;
    const clientId = staff ? (body.client_id ?? null) : req.user.id;

    const details = [];
    if (!isPositiveId(body.service_id)) {
      details.push({ field: 'service_id', message: 'Selecciona un servicio válido' });
    }
    if (!isName(clientName)) {
      details.push({ field: 'client_name', message: 'Nombre del cliente de 3 a 120 caracteres' });
    }
    if (!isPhone(clientPhone)) {
      details.push({ field: 'client_phone', message: 'Teléfono inválido (mínimo 7 dígitos)' });
    }
    const startsAt = normalizeDateTime(body.starts_at);
    if (!startsAt) {
      details.push({ field: 'starts_at', message: 'Fecha y hora inválidas' });
    }
    if (body.specialist_id != null && body.specialist_id !== '' && !isPositiveId(body.specialist_id)) {
      details.push({ field: 'specialist_id', message: 'Especialista inválido' });
    }
    if (details.length) return badRequest(res, details);

    const [services] = await pool.query(
      'SELECT duration_min FROM services WHERE id = ? AND active = 1',
      [body.service_id],
    );
    if (services.length === 0) {
      return res.status(400).json({ error: 'El servicio no existe o está inactivo' });
    }

    const [result] = await pool.query(
      `INSERT INTO appointments
         (service_id, specialist_id, client_id, client_name, client_phone,
          starts_at, duration_min, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(body.service_id),
        body.specialist_id ? Number(body.specialist_id) : null,
        clientId,
        String(clientName).trim(),
        String(clientPhone).trim(),
        startsAt,
        services[0].duration_min,
        body.notes ? String(body.notes).slice(0, 255) : null,
      ],
    );

    const [created] = await pool.query(`${SELECT_BASE} WHERE a.id = ?`, [result.insertId]);
    res.status(201).json(created[0]);
  } catch (err) {
    if (err?.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Ese especialista ya tiene una cita en ese horario' });
    }
    next(err);
  }
});

/** PATCH /api/appointments/:id/status — staff todo; cliente solo cancelar lo suyo. */
router.patch('/:id/status', async (req, res, next) => {
  try {
    const { status } = req.body ?? {};
    if (!isStatus(status)) {
      return res.status(400).json({ error: 'Estado inválido' });
    }

    const staff = isStaff(req.user);
    if (!staff && status !== 'CANCELADA') {
      return res.status(403).json({ error: 'Como cliente solo puedes cancelar tu cita' });
    }

    const scope = visibility(req.user);
    const [found] = await pool.query(
      `SELECT a.id FROM appointments a WHERE a.id = ? AND ${scope.sql}`,
      [req.params.id, ...scope.params],
    );
    if (found.length === 0) return res.status(404).json({ error: 'Cita no encontrada' });

    await pool.query('UPDATE appointments SET status = ? WHERE id = ?', [status, req.params.id]);
    const [updated] = await pool.query(`${SELECT_BASE} WHERE a.id = ?`, [req.params.id]);
    res.json(updated[0]);
  } catch (err) {
    next(err);
  }
});

/** PATCH /api/appointments/:id — reagendar (solo staff). */
router.patch('/:id', requireRole('SUPERADMIN', 'RECEPCIONISTA'), async (req, res, next) => {
  try {
    const startsAt = normalizeDateTime(req.body?.starts_at);
    if (!startsAt) {
      return res.status(400).json({ error: 'Fecha y hora inválidas' });
    }

    const [result] = await pool.query('UPDATE appointments SET starts_at = ? WHERE id = ?', [
      startsAt,
      req.params.id,
    ]);
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Cita no encontrada' });

    const [updated] = await pool.query(`${SELECT_BASE} WHERE a.id = ?`, [req.params.id]);
    res.json(updated[0]);
  } catch (err) {
    if (err?.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Ese horario ya está ocupado para el especialista' });
    }
    next(err);
  }
});

export default router;
