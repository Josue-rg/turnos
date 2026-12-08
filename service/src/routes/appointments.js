import { Router } from 'express';
import pool from '../db.js';
import { requireAuth, isStaff } from '../middleware/auth.js';
import {
  normalizeDateTime,
  isValidDate,
  weekdayOf,
  minutesOf,
  rangesOverlap,
  isPastDateTime,
} from '../lib/time.js';
import { isName, isPhone, isStatus, badRequest, isPositiveId } from '../lib/validate.js';

const router = Router();

router.use(requireAuth);

const isSpecialist = (user) => user?.role === 'ESPECIALISTA';

const SELECT_BASE = `
  SELECT a.id, a.service_id, a.specialist_id, a.branch_id, a.client_id, a.client_name,
         a.client_phone, a.starts_at, a.duration_min, a.status, a.notes,
         s.name AS service_name, sp.name AS specialist_name, b.name AS branch_name
    FROM appointments a
    JOIN services s           ON s.id = a.service_id
    LEFT JOIN specialists sp  ON sp.id = a.specialist_id
    LEFT JOIN branches b      ON b.id = a.branch_id
`;

/**
 * Regla de visibilidad:
 *   staff       -> todas las citas
 *   especialista-> solo las de su propia agenda
 *   cliente     -> solo las suyas
 */
function visibility(user, alias = 'a') {
  if (isStaff(user)) return { sql: '1 = 1', params: [] };
  if (isSpecialist(user)) {
    return { sql: `${alias}.specialist_id = ?`, params: [user.specialist_id] };
  }
  return { sql: `${alias}.client_id = ?`, params: [user.id] };
}

/** Horario aplicable: el de la sucursal si existe, si no el general. */
async function scheduleFor(date, branchId) {
  const weekday = weekdayOf(date);
  const [rows] = branchId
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
  return rows[0] ?? null;
}

/** ¿El especialista ya tiene algo que se cruce con [startMin, endMin)? */
async function hasConflict({ specialistId, date, startMin, endMin, ignoreId = null }) {
  const params = [specialistId, date];
  let sql = `SELECT id, starts_at, duration_min
               FROM appointments
              WHERE specialist_id = ? AND DATE(starts_at) = ? AND status <> 'CANCELADA'`;
  if (ignoreId) {
    sql += ' AND id <> ?';
    params.push(ignoreId);
  }
  const [rows] = await pool.query(sql, params);
  return rows.some((row) => {
    const start = minutesOf(row.starts_at);
    return rangesOverlap(startMin, endMin, start, start + Number(row.duration_min));
  });
}

async function activeSpecialist(id) {
  const [rows] = await pool.query(
    'SELECT id, branch_id FROM specialists WHERE id = ? AND active = 1 LIMIT 1',
    [id],
  );
  return rows[0] ?? null;
}

async function branchExists(id) {
  const [rows] = await pool.query('SELECT id FROM branches WHERE id = ? AND active = 1 LIMIT 1', [
    id,
  ]);
  return rows.length > 0;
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
    const manager = isStaff(req.user) || isSpecialist(req.user);

    // Un cliente no puede reservar a nombre de otra persona.
    const clientName = manager ? body.client_name : req.user.name;
    const clientPhone = manager ? body.client_phone : body.client_phone || req.user.phone;
    const clientId = manager ? (body.client_id ?? null) : req.user.id;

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
    if (body.branch_id != null && body.branch_id !== '' && !isPositiveId(body.branch_id)) {
      details.push({ field: 'branch_id', message: 'Sucursal inválida' });
    }
    if (details.length) return badRequest(res, details);

    if (isPastDateTime(startsAt)) {
      return res.status(400).json({ error: 'No puedes reservar en el pasado' });
    }

    const [services] = await pool.query(
      'SELECT duration_min FROM services WHERE id = ? AND active = 1',
      [body.service_id],
    );
    if (services.length === 0) {
      return res.status(400).json({ error: 'El servicio no existe o está inactivo' });
    }
    const duration = Number(services[0].duration_min);
    const date = startsAt.slice(0, 10);
    const startMin = minutesOf(startsAt);
    const endMin = startMin + duration;

    const requestedBranch = body.branch_id ? Number(body.branch_id) : null;
    if (requestedBranch && !(await branchExists(requestedBranch))) {
      return res.status(400).json({ error: 'La sucursal no existe o está inactiva' });
    }

    const schedule = await scheduleFor(date, requestedBranch);
    if (!schedule) {
      return res.status(400).json({ error: 'Ese día el negocio está cerrado' });
    }
    const open = minutesOf(schedule.open_time);
    const close = minutesOf(schedule.close_time);
    if (startMin < open || endMin > close) {
      return res
        .status(400)
        .json({ error: `Fuera del horario de atención (${schedule.open_time} a ${schedule.close_time})` });
    }
    if ((startMin - open) % Number(schedule.slot_min) !== 0) {
      return res.status(400).json({ error: 'El horario no coincide con los intervalos disponibles' });
    }

    // El especialista de una cuenta ESPECIALISTA siempre es él mismo.
    let specialist = null;
    if (isSpecialist(req.user)) {
      specialist = await activeSpecialist(req.user.specialist_id);
    } else if (body.specialist_id) {
      specialist = await activeSpecialist(body.specialist_id);
      if (!specialist) {
        return res.status(400).json({ error: 'El especialista no existe o está inactivo' });
      }
      if (requestedBranch && specialist.branch_id && specialist.branch_id !== requestedBranch) {
        return res.status(400).json({ error: 'El especialista no pertenece a esa sucursal' });
      }
    } else {
      // Sin preferencia: se asigna el primero libre de la sucursal.
      const params = [];
      let sql = 'SELECT id, branch_id FROM specialists WHERE active = 1';
      if (requestedBranch) {
        sql += ' AND branch_id = ?';
        params.push(requestedBranch);
      }
      sql += ' ORDER BY name';
      const [candidates] = await pool.query(sql, params);
      for (const candidate of candidates) {
        const busy = await hasConflict({
          specialistId: candidate.id,
          date,
          startMin,
          endMin,
        });
        if (!busy) {
          specialist = candidate;
          break;
        }
      }
    }

    if (!specialist) {
      return res.status(409).json({ error: 'No hay especialista disponible en ese horario' });
    }
    if (
      await hasConflict({ specialistId: specialist.id, date, startMin, endMin })
    ) {
      return res.status(409).json({ error: 'Ese especialista ya tiene una cita en ese horario' });
    }

    const [result] = await pool.query(
      `INSERT INTO appointments
         (service_id, specialist_id, branch_id, client_id, client_name, client_phone,
          starts_at, duration_min, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(body.service_id),
        specialist.id,
        requestedBranch ?? specialist.branch_id ?? null,
        clientId,
        String(clientName).trim(),
        String(clientPhone).trim(),
        startsAt,
        duration,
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

/** PATCH /api/appointments/:id/status — staff todo; especialista su agenda; cliente cancelar. */
router.patch('/:id/status', async (req, res, next) => {
  try {
    const { status } = req.body ?? {};
    if (!isStatus(status)) {
      return res.status(400).json({ error: 'Estado inválido' });
    }

    if (!isStaff(req.user)) {
      if (isSpecialist(req.user)) {
        if (!['CONFIRMADA', 'ATENDIDA', 'CANCELADA'].includes(status)) {
          return res.status(403).json({ error: 'Como especialista no puedes aplicar ese estado' });
        }
      } else if (status !== 'CANCELADA') {
        return res.status(403).json({ error: 'Como cliente solo puedes cancelar tu cita' });
      }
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

/** PATCH /api/appointments/:id — reagendar (staff o el especialista dueño). */
router.patch('/:id', async (req, res, next) => {
  try {
    if (!isStaff(req.user) && !isSpecialist(req.user)) {
      return res.status(403).json({ error: 'No tienes permisos para reagendar' });
    }

    const scope = visibility(req.user);
    const [found] = await pool.query(
      `SELECT a.id, a.specialist_id, a.duration_min FROM appointments a
        WHERE a.id = ? AND ${scope.sql}`,
      [req.params.id, ...scope.params],
    );
    const appointment = found[0];
    if (!appointment) return res.status(404).json({ error: 'Cita no encontrada' });

    const startsAt = normalizeDateTime(req.body?.starts_at);
    if (!startsAt) {
      return res.status(400).json({ error: 'Fecha y hora inválidas' });
    }
    if (isPastDateTime(startsAt)) {
      return res.status(400).json({ error: 'No puedes reagendar en el pasado' });
    }

    const duration = Number(appointment.duration_min);
    const date = startsAt.slice(0, 10);
    const startMin = minutesOf(startsAt);
    const endMin = startMin + duration;

    const [branchRows] = await pool.query(
      'SELECT branch_id FROM appointments WHERE id = ? LIMIT 1',
      [req.params.id],
    );
    const selection = await scheduleFor(date, branchRows[0]?.branch_id ?? null);
    if (!selection) {
      return res.status(400).json({ error: 'Ese día el negocio está cerrado' });
    }
    const open = minutesOf(selection.open_time);
    const close = minutesOf(selection.close_time);
    if (startMin < open || endMin > close) {
      return res
        .status(400)
        .json({ error: `Fuera del horario de atención (${selection.open_time} a ${selection.close_time})` });
    }
    if ((startMin - open) % Number(selection.slot_min) !== 0) {
      return res.status(400).json({ error: 'El horario no coincide con los intervalos disponibles' });
    }

    if (
      appointment.specialist_id &&
      (await hasConflict({
        specialistId: appointment.specialist_id,
        date,
        startMin,
        endMin,
        ignoreId: appointment.id,
      }))
    ) {
      return res.status(409).json({ error: 'Ese horario ya está ocupado para el especialista' });
    }

    await pool.query('UPDATE appointments SET starts_at = ? WHERE id = ?', [
      startsAt,
      req.params.id,
    ]);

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
