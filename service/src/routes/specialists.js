import { Router } from 'express';
import pool from '../db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { isName, badRequest, isPositiveId } from '../lib/validate.js';

const router = Router();

router.use(requireAuth);

const SELECT = 'SELECT id, name, area, active FROM specialists';

/** GET /api/specialists — personal (todo usuario autenticado). */
router.get('/', async (req, res, next) => {
  try {
    const includeInactive = req.user.role === 'SUPERADMIN' && req.query.all === '1';
    const [rows] = await pool.query(
      `${SELECT} ${includeInactive ? '' : 'WHERE active = 1'} ORDER BY name`,
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

/** POST /api/specialists — SuperAdmin */
router.post('/', requireRole('SUPERADMIN'), async (req, res, next) => {
  try {
    const { name, area = null } = req.body ?? {};
    const details = [];
    if (!isName(name)) details.push({ field: 'name', message: 'Nombre de 3 a 120 caracteres' });
    if (area !== null && String(area).length > 120) {
      details.push({ field: 'area', message: 'Área máxima de 120 caracteres' });
    }
    if (details.length) return badRequest(res, details);

    const [result] = await pool.query('INSERT INTO specialists (name, area) VALUES (?, ?)', [
      name.trim(),
      area ? String(area).trim() : null,
    ]);
    const [rows] = await pool.query(`${SELECT} WHERE id = ?`, [result.insertId]);
    res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
});

/** PUT /api/specialists/:id — SuperAdmin */
router.put('/:id', requireRole('SUPERADMIN'), async (req, res, next) => {
  try {
    if (!isPositiveId(req.params.id)) return res.status(400).json({ error: 'Id inválido' });
    const { name, area = null, active } = req.body ?? {};
    const details = [];
    if (!isName(name)) details.push({ field: 'name', message: 'Nombre de 3 a 120 caracteres' });
    if (details.length) return badRequest(res, details);

    const [result] = await pool.query(
      'UPDATE specialists SET name = ?, area = ?, active = ? WHERE id = ?',
      [name.trim(), area ? String(area).trim() : null, active === false ? 0 : 1, req.params.id],
    );
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Especialista no encontrado' });

    const [rows] = await pool.query(`${SELECT} WHERE id = ?`, [req.params.id]);
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

/** DELETE /api/specialists/:id — SuperAdmin (desactiva) */
router.delete('/:id', requireRole('SUPERADMIN'), async (req, res, next) => {
  try {
    const [result] = await pool.query('UPDATE specialists SET active = 0 WHERE id = ?', [
      req.params.id,
    ]);
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Especialista no encontrado' });
    res.json({ ok: true, deactivated: true });
  } catch (err) {
    next(err);
  }
});

export default router;
