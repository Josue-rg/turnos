import { Router } from 'express';
import pool from '../db.js';

const router = Router();

/** GET /api/services — catálogo activo. */
router.get('/', async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, name, duration_min, price
         FROM services
        WHERE active = 1
        ORDER BY name`,
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

/** GET /api/services/specialists — personal activo (para el selector de agenda). */
router.get('/specialists', async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, name, area
         FROM specialists
        WHERE active = 1
        ORDER BY name`,
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

export default router;
