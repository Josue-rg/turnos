import { Router } from 'express';
import pool from '../db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { isName, isDuration, isPrice, badRequest, isPositiveId } from '../lib/validate.js';

const router = Router();

router.use(requireAuth);

/** GET /api/services — catálogo (todo usuario autenticado). */
router.get('/', async (req, res, next) => {
  try {
    const includeInactive = req.user.role === 'SUPERADMIN' && req.query.all === '1';
    const [rows] = await pool.query(
      `SELECT id, name, duration_min, price, active
         FROM services
        ${includeInactive ? '' : 'WHERE active = 1'}
        ORDER BY name`,
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

/** POST /api/services — SuperAdmin */
router.post('/', requireRole('SUPERADMIN'), async (req, res, next) => {
  try {
    const { name, duration_min: duration, price } = req.body ?? {};
    const details = [];
    if (!isName(name)) details.push({ field: 'name', message: 'Nombre de 3 a 120 caracteres' });
    if (!isDuration(duration)) details.push({ field: 'duration_min', message: 'Duración entre 5 y 240 minutos' });
    if (!isPrice(price)) details.push({ field: 'price', message: 'Precio entre 0 y 1,000,000' });
    if (details.length) return badRequest(res, details);

    const [result] = await pool.query(
      'INSERT INTO services (name, duration_min, price) VALUES (?, ?, ?)',
      [name.trim(), Number(duration), Number(price)],
    );
    const [rows] = await pool.query(
      'SELECT id, name, duration_min, price, active FROM services WHERE id = ?',
      [result.insertId],
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
});

/** PUT /api/services/:id — SuperAdmin */
router.put('/:id', requireRole('SUPERADMIN'), async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isPositiveId(id)) return res.status(400).json({ error: 'Id inválido' });

    const { name, duration_min: duration, price, active } = req.body ?? {};
    const details = [];
    if (!isName(name)) details.push({ field: 'name', message: 'Nombre de 3 a 120 caracteres' });
    if (!isDuration(duration)) details.push({ field: 'duration_min', message: 'Duración entre 5 y 240 minutos' });
    if (!isPrice(price)) details.push({ field: 'price', message: 'Precio entre 0 y 1,000,000' });
    if (details.length) return badRequest(res, details);

    const [result] = await pool.query(
      'UPDATE services SET name = ?, duration_min = ?, price = ?, active = ? WHERE id = ?',
      [name.trim(), Number(duration), Number(price), active === false ? 0 : 1, id],
    );
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Servicio no encontrado' });

    const [rows] = await pool.query(
      'SELECT id, name, duration_min, price, active FROM services WHERE id = ?',
      [id],
    );
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/services/:id — SuperAdmin
 * Se desactiva, no se borra: las citas históricas siguen apuntando al servicio.
 */
router.delete('/:id', requireRole('SUPERADMIN'), async (req, res, next) => {
  try {
    const [result] = await pool.query('UPDATE services SET active = 0 WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Servicio no encontrado' });
    res.json({ ok: true, deactivated: true });
  } catch (err) {
    next(err);
  }
});

export default router;
