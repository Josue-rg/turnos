import { Router } from 'express';
import pool from '../db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { hashPassword } from '../lib/auth.js';
import {
  isName,
  isEmail,
  isPhone,
  isPassword,
  isRole,
  badRequest,
  isPositiveId,
} from '../lib/validate.js';

const router = Router();

router.use(requireAuth, requireRole('SUPERADMIN'));

const SELECT =
  'SELECT id, name, email, role, phone, specialist_id, active, created_at FROM users';

/** Valida la pareja rol/cuenta de especialista. */
async function specialistDetails(role, specialistId) {
  const details = [];

  if (role === 'ESPECIALISTA') {
    if (!isPositiveId(specialistId)) {
      details.push({
        field: 'specialist_id',
        message: 'Selecciona el especialista que usará esta cuenta',
      });
      return details;
    }
    const [rows] = await pool.query(
      'SELECT id FROM specialists WHERE id = ? AND active = 1 LIMIT 1',
      [specialistId],
    );
    if (rows.length === 0) {
      details.push({ field: 'specialist_id', message: 'El especialista no existe o está inactivo' });
    }
  } else if (specialistId !== null && specialistId !== undefined && specialistId !== '') {
    details.push({
      field: 'specialist_id',
      message: 'Solo las cuentas de especialista se ligan a un especialista',
    });
  }

  return details;
}

/** GET /api/users */
router.get('/', async (_req, res, next) => {
  try {
    const [rows] = await pool.query(`${SELECT} ORDER BY created_at DESC`);
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

/** POST /api/users */
router.post('/', async (req, res, next) => {
  try {
    const {
      name,
      email,
      password,
      role = 'CLIENTE',
      phone = null,
      specialist_id: specialistId = null,
    } = req.body ?? {};

    const details = [];
    if (!isName(name)) details.push({ field: 'name', message: 'Nombre de 3 a 120 caracteres' });
    if (!isEmail(email)) details.push({ field: 'email', message: 'Correo inválido' });
    if (!isPassword(password)) {
      details.push({ field: 'password', message: 'Contraseña de 8 a 72 caracteres' });
    }
    if (!isRole(role)) details.push({ field: 'role', message: 'Rol inválido' });
    if (phone !== null && phone !== '' && !isPhone(phone)) {
      details.push({ field: 'phone', message: 'Teléfono inválido' });
    }
    details.push(...(await specialistDetails(role, specialistId)));
    if (details.length) return badRequest(res, details);

    const [exists] = await pool.query('SELECT id FROM users WHERE email = ? LIMIT 1', [
      email.toLowerCase().trim(),
    ]);
    if (exists.length) {
      return res.status(409).json({ error: 'Ya existe un usuario con ese correo' });
    }

    const [result] = await pool.query(
      'INSERT INTO users (name, email, password_hash, role, phone, specialist_id) VALUES (?, ?, ?, ?, ?, ?)',
      [
        name.trim(),
        email.toLowerCase().trim(),
        await hashPassword(password),
        role,
        phone || null,
        role === 'ESPECIALISTA' ? Number(specialistId) : null,
      ],
    );
    const [rows] = await pool.query(`${SELECT} WHERE id = ?`, [result.insertId]);
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err?.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Ese especialista ya tiene una cuenta asignada' });
    }
    next(err);
  }
});

/** PUT /api/users/:id — la contraseña es opcional al editar. */
router.put('/:id', async (req, res, next) => {
  try {
    if (!isPositiveId(req.params.id)) return res.status(400).json({ error: 'Id inválido' });
    const {
      name,
      email,
      password = '',
      role = 'CLIENTE',
      phone = null,
      specialist_id: specialistId = null,
      active,
    } = req.body ?? {};

    const details = [];
    if (!isName(name)) details.push({ field: 'name', message: 'Nombre de 3 a 120 caracteres' });
    if (!isEmail(email)) details.push({ field: 'email', message: 'Correo inválido' });
    if (!isRole(role)) details.push({ field: 'role', message: 'Rol inválido' });
    if (password && !isPassword(password)) {
      details.push({ field: 'password', message: 'Contraseña de 8 a 72 caracteres' });
    }
    if (phone !== null && phone !== '' && !isPhone(phone)) {
      details.push({ field: 'phone', message: 'Teléfono inválido' });
    }
    details.push(...(await specialistDetails(role, specialistId)));
    if (details.length) return badRequest(res, details);

    // Un administrador no puede quitarse a sí mismo el rol y quedarse fuera.
    if (Number(req.params.id) === Number(req.user.id) && role !== 'SUPERADMIN') {
      return res.status(400).json({ error: 'No puedes quitarte tu propio rol de SuperAdmin' });
    }

    const [dup] = await pool.query('SELECT id FROM users WHERE email = ? AND id <> ? LIMIT 1', [
      email.toLowerCase().trim(),
      req.params.id,
    ]);
    if (dup.length) return res.status(409).json({ error: 'Ese correo ya está en uso' });

    const fields = [
      'name = ?',
      'email = ?',
      'role = ?',
      'phone = ?',
      'specialist_id = ?',
      'active = ?',
    ];
    const values = [
      name.trim(),
      email.toLowerCase().trim(),
      role,
      phone || null,
      role === 'ESPECIALISTA' ? Number(specialistId) : null,
      active === false ? 0 : 1,
    ];

    if (password) {
      fields.push('password_hash = ?');
      values.push(await hashPassword(password));
    }
    values.push(req.params.id);

    const [result] = await pool.query(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, values);
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Usuario no encontrado' });

    const [rows] = await pool.query(`${SELECT} WHERE id = ?`, [req.params.id]);
    res.json(rows[0]);
  } catch (err) {
    if (err?.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Ese especialista ya tiene una cuenta asignada' });
    }
    next(err);
  }
});

/** DELETE /api/users/:id — desactiva; nunca se borra a sí mismo. */
router.delete('/:id', async (req, res, next) => {
  try {
    if (Number(req.params.id) === Number(req.user.id)) {
      return res.status(400).json({ error: 'No puedes desactivar tu propia cuenta' });
    }
    const [result] = await pool.query('UPDATE users SET active = 0 WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Usuario no encontrado' });
    res.json({ ok: true, deactivated: true });
  } catch (err) {
    next(err);
  }
});

export default router;
