import { Router } from 'express';
import pool from '../db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { isName, badRequest, isPositiveId } from '../lib/validate.js';

const router = Router();

router.use(requireAuth);

const SELECT = `SELECT s.id, s.name, s.area, s.branch_id, b.name AS branch_name, s.active
                  FROM specialists s
                  LEFT JOIN branches b ON b.id = s.branch_id`;

async function branchProblem(branchId) {
  if (branchId === null || branchId === undefined || branchId === '') return null;
  if (!isPositiveId(branchId)) return 'Sucursal inválida';
  const [rows] = await pool.query('SELECT id FROM branches WHERE id = ? AND active = 1 LIMIT 1', [
    branchId,
  ]);
  return rows.length ? null : 'La sucursal no existe o está inactiva';
}

/** GET /api/specialists — personal (todo usuario autenticado). */
router.get('/', async (req, res, next) => {
  try {
    const includeInactive = req.user.role === 'SUPERADMIN' && req.query.all === '1';
    const branchFilter = isPositiveId(req.query.branch_id) ? 's.branch_id = ?' : null;

    const where = [];
    const params = [];
    if (!includeInactive) where.push('s.active = 1');
    if (branchFilter) {
      where.push(branchFilter);
      params.push(Number(req.query.branch_id));
    }

    const [rows] = await pool.query(
      `${SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY s.name`,
      params,
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

/** POST /api/specialists — SuperAdmin */
router.post('/', requireRole('SUPERADMIN'), async (req, res, next) => {
  try {
    const { name, area = null, branch_id: branchId = null } = req.body ?? {};
    const details = [];
    if (!isName(name)) details.push({ field: 'name', message: 'Nombre de 3 a 120 caracteres' });
    if (!isName(area)) details.push({ field: 'area', message: 'Área de 3 a 120 caracteres' });
    if (!branchId) {
      details.push({ field: 'branch_id', message: 'Selecciona una sucursal' });
    } else {
      const branchError = await branchProblem(branchId);
      if (branchError) details.push({ field: 'branch_id', message: branchError });
    }
    if (details.length) return badRequest(res, details);

    const [result] = await pool.query(
      'INSERT INTO specialists (name, area, branch_id) VALUES (?, ?, ?)',
      [name.trim(), String(area).trim(), Number(branchId)],
    );
    const [rows] = await pool.query(`${SELECT} WHERE s.id = ?`, [result.insertId]);
    res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
});

/** PUT /api/specialists/:id — SuperAdmin */
router.put('/:id', requireRole('SUPERADMIN'), async (req, res, next) => {
  try {
    if (!isPositiveId(req.params.id)) return res.status(400).json({ error: 'Id inválido' });
    const { name, area = null, branch_id: branchId = null, active } = req.body ?? {};
    const details = [];
    if (!isName(name)) details.push({ field: 'name', message: 'Nombre de 3 a 120 caracteres' });
    if (!isName(area)) details.push({ field: 'area', message: 'Área de 3 a 120 caracteres' });
    if (!branchId) {
      details.push({ field: 'branch_id', message: 'Selecciona una sucursal' });
    } else {
      const branchError = await branchProblem(branchId);
      if (branchError) details.push({ field: 'branch_id', message: branchError });
    }
    if (details.length) return badRequest(res, details);

    const [result] = await pool.query(
      'UPDATE specialists SET name = ?, area = ?, branch_id = ?, active = ? WHERE id = ?',
      [
        name.trim(),
        String(area).trim(),
        Number(branchId),
        active === false ? 0 : 1,
        req.params.id,
      ],
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Especialista no encontrado' });
    }

    const [rows] = await pool.query(`${SELECT} WHERE s.id = ?`, [req.params.id]);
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
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Especialista no encontrado' });
    }
    res.json({ ok: true, deactivated: true });
  } catch (err) {
    next(err);
  }
});

export default router;
