import { Router } from 'express';
import pool from '../db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { isName, isPhone, badRequest, isPositiveId } from '../lib/validate.js';

const router = Router();

router.use(requireAuth);

const SELECT = 'SELECT id, name, address, phone, active FROM branches';

/** GET /api/branches — catálogo de sucursales. */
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

/** POST /api/branches — SuperAdmin */
router.post('/', requireRole('SUPERADMIN'), async (req, res, next) => {
  try {
    const { name, address = null, phone = null } = req.body ?? {};
    const details = [];
    if (!isName(name)) details.push({ field: 'name', message: 'Nombre de 3 a 120 caracteres' });
    if (address !== null && address !== '' && String(address).length > 200) {
      details.push({ field: 'address', message: 'Dirección máxima de 200 caracteres' });
    }
    if (phone !== null && phone !== '' && !isPhone(phone)) {
      details.push({ field: 'phone', message: 'Teléfono inválido' });
    }
    if (details.length) return badRequest(res, details);

    const [result] = await pool.query(
      'INSERT INTO branches (name, address, phone) VALUES (?, ?, ?)',
      [name.trim(), address ? String(address).trim() : null, phone || null],
    );
    const [rows] = await pool.query(`${SELECT} WHERE id = ?`, [result.insertId]);
    res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
});

/** PUT /api/branches/:id — SuperAdmin */
router.put('/:id', requireRole('SUPERADMIN'), async (req, res, next) => {
  try {
    if (!isPositiveId(req.params.id)) return res.status(400).json({ error: 'Id inválido' });
    const { name, address = null, phone = null, active } = req.body ?? {};
    const details = [];
    if (!isName(name)) details.push({ field: 'name', message: 'Nombre de 3 a 120 caracteres' });
    if (address !== null && address !== '' && String(address).length > 200) {
      details.push({ field: 'address', message: 'Dirección máxima de 200 caracteres' });
    }
    if (phone !== null && phone !== '' && !isPhone(phone)) {
      details.push({ field: 'phone', message: 'Teléfono inválido' });
    }
    if (details.length) return badRequest(res, details);

    const [result] = await pool.query(
      'UPDATE branches SET name = ?, address = ?, phone = ?, active = ? WHERE id = ?',
      [
        name.trim(),
        address ? String(address).trim() : null,
        phone || null,
        active === false ? 0 : 1,
        req.params.id,
      ],
    );
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Sucursal no encontrada' });

    const [rows] = await pool.query(`${SELECT} WHERE id = ?`, [req.params.id]);
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

/** DELETE /api/branches/:id — SuperAdmin (desactiva) */
router.delete('/:id', requireRole('SUPERADMIN'), async (req, res, next) => {
  try {
    const [result] = await pool.query('UPDATE branches SET active = 0 WHERE id = ?', [
      req.params.id,
    ]);
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Sucursal no encontrada' });
    res.json({ ok: true, deactivated: true });
  } catch (err) {
    next(err);
  }
});

export default router;
