import pool from './db.js';
import { hashPassword } from './lib/auth.js';

/**
 * Esquema del proyecto.
 *
 * Se ejecuta en CADA arranque y es idempotente, así que:
 *   - la infraestructura solo crea la base y el usuario;
 *   - el proyecto se encarga de sus tablas solo;
 *   - no hay migraciones manuales ni pasos ocultos en el despliegue.
 */
const DDL = [
  `CREATE TABLE IF NOT EXISTS branches (
     id         INT AUTO_INCREMENT PRIMARY KEY,
     name       VARCHAR(120)  NOT NULL,
     address    VARCHAR(200)  NULL,
     phone      VARCHAR(30)   NULL,
     active     TINYINT(1)    NOT NULL DEFAULT 1,
     created_at TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS specialists (
     id         INT AUTO_INCREMENT PRIMARY KEY,
     name       VARCHAR(120) NOT NULL,
     area       VARCHAR(120) NULL,
     branch_id  INT          NULL,
     active     TINYINT(1)   NOT NULL DEFAULT 1,
     created_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
     CONSTRAINT fk_specialists_branch
       FOREIGN KEY (branch_id) REFERENCES branches(id),
     KEY idx_specialists_branch (branch_id)
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS users (
     id            INT AUTO_INCREMENT PRIMARY KEY,
     name          VARCHAR(120) NOT NULL,
     email         VARCHAR(160) NOT NULL,
     password_hash VARCHAR(255) NOT NULL,
     role          ENUM('SUPERADMIN','RECEPCIONISTA','ESPECIALISTA','CLIENTE')
                   NOT NULL DEFAULT 'CLIENTE',
     phone         VARCHAR(30)  NULL,
     specialist_id INT          NULL,
     active        TINYINT(1)   NOT NULL DEFAULT 1,
     created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
     UNIQUE KEY uq_users_email (email),
     UNIQUE KEY uq_users_specialist (specialist_id),
     KEY idx_users_role (role),
     CONSTRAINT fk_users_specialist
       FOREIGN KEY (specialist_id) REFERENCES specialists(id)
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS services (
     id            INT AUTO_INCREMENT PRIMARY KEY,
     name          VARCHAR(120)  NOT NULL,
     duration_min  INT           NOT NULL DEFAULT 30,
     price         DECIMAL(10,2) NOT NULL DEFAULT 0,
     active        TINYINT(1)    NOT NULL DEFAULT 1,
     created_at    TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS appointments (
     id            INT AUTO_INCREMENT PRIMARY KEY,
     service_id    INT          NOT NULL,
     specialist_id INT          NULL,
     branch_id     INT          NULL,
     client_id     INT          NULL,
     client_name   VARCHAR(120) NOT NULL,
     client_phone  VARCHAR(30)  NOT NULL,
     starts_at     DATETIME     NOT NULL,
     duration_min  INT          NOT NULL DEFAULT 30,
     status        ENUM('PENDIENTE','CONFIRMADA','CANCELADA','ATENDIDA')
                   NOT NULL DEFAULT 'PENDIENTE',
     notes         VARCHAR(255) NULL,
     created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
     CONSTRAINT fk_appt_service
       FOREIGN KEY (service_id) REFERENCES services(id),
     CONSTRAINT fk_appt_specialist
       FOREIGN KEY (specialist_id) REFERENCES specialists(id),
     CONSTRAINT fk_appt_branch
       FOREIGN KEY (branch_id) REFERENCES branches(id),
     CONSTRAINT fk_appt_client
       FOREIGN KEY (client_id) REFERENCES users(id),
     UNIQUE KEY uq_specialist_slot (specialist_id, starts_at),
     KEY idx_starts_at (starts_at),
     KEY idx_status (status),
     KEY idx_client (client_id)
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS schedules (
     id         INT AUTO_INCREMENT PRIMARY KEY,
     branch_id  INT          NULL,
     weekday    TINYINT      NOT NULL,
     open_time  TIME         NOT NULL,
     close_time TIME         NOT NULL,
     slot_min   INT          NOT NULL DEFAULT 30,
     active     TINYINT(1)   NOT NULL DEFAULT 1,
     CONSTRAINT fk_schedules_branch
       FOREIGN KEY (branch_id) REFERENCES branches(id),
     KEY idx_schedules_weekday (weekday)
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

const SEED_SERVICES = [
  ['Consulta general', 30, 350],
  ['Consulta especializada', 45, 550],
  ['Corte y estilo', 40, 180],
  ['Asesoría académica', 30, 0],
];

const SEED_SPECIALISTS = [
  ['Dra. Ana Ruiz', 'Veterinaria'],
  ['Lic. Marco Peña', 'Asesoría'],
  ['Barbero Luis', 'Barbería'],
];

/** Horario por defecto: L-V 9-19, sábado 9-14, domingo cerrado. */
const SEED_SCHEDULES = [
  [0, '09:00', '14:00', 30, 0],
  [1, '09:00', '19:00', 30, 1],
  [2, '09:00', '19:00', 30, 1],
  [3, '09:00', '19:00', 30, 1],
  [4, '09:00', '19:00', 30, 1],
  [5, '09:00', '19:00', 30, 1],
  [6, '09:00', '14:00', 30, 1],
];

/**
 * MySQL 8 no soporta "ADD COLUMN IF NOT EXISTS". Para que el arranque sea
 * idempotente incluso con una tabla creada por una versión anterior, se
 * consulta information_schema antes de alterar.
 */
async function ensureColumn(table, column, definition) {
  const [rows] = await pool.query(
    `SELECT 1 FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1`,
    [table, column],
  );
  if (rows.length === 0) {
    await pool.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    console.log(`[db] columna añadida: ${table}.${column}`);
  }
}

async function ensureIndex(table, indexName, definition) {
  const [rows] = await pool.query(
    `SELECT 1 FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ? LIMIT 1`,
    [table, indexName],
  );
  if (rows.length === 0) {
    await pool.query(`ALTER TABLE ${table} ADD ${definition}`);
    console.log(`[db] índice añadido: ${table}.${indexName}`);
  }
}

async function ensureForeignKey(table, constraintName, definition) {
  const [rows] = await pool.query(
    `SELECT 1 FROM information_schema.TABLE_CONSTRAINTS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND CONSTRAINT_NAME = ? LIMIT 1`,
    [table, constraintName],
  );
  if (rows.length === 0) {
    await pool.query(`ALTER TABLE ${table} ADD CONSTRAINT ${constraintName} ${definition}`);
    console.log(`[db] llave foránea añadida: ${table}.${constraintName}`);
  }
}

/** El ENUM de roles creció: se reescribe en cada arranque (operación barata). */
async function ensureRoles() {
  await pool.query(
    `ALTER TABLE users MODIFY COLUMN role
       ENUM('SUPERADMIN','RECEPCIONISTA','ESPECIALISTA','CLIENTE')
       NOT NULL DEFAULT 'CLIENTE'`,
  );
}

async function seedSuperAdmin() {
  const email = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
  const password = process.env.ADMIN_PASSWORD || '';

  const [[{ total }]] = await pool.query(
    "SELECT COUNT(*) AS total FROM users WHERE role = 'SUPERADMIN'",
  );
  if (total > 0) return;

  if (!email || !password) {
    console.warn(
      '[db] no hay SuperAdmin y faltan ADMIN_EMAIL / ADMIN_PASSWORD en el entorno: ' +
        'se podrá crear el primero desde la pantalla de acceso.',
    );
    return;
  }
  if (password.length < 8) {
    console.warn('[db] ADMIN_PASSWORD debe tener al menos 8 caracteres. No se creó el SuperAdmin.');
    return;
  }

  await pool.query(
    'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
    ['Administrador', email, await hashPassword(password), 'SUPERADMIN'],
  );
  console.log(`[db] SuperAdmin creado: ${email}`);
}

export async function bootstrapSchema() {
  for (const statement of DDL) {
    await pool.query(statement);
  }

  // ── Migraciones para bases creadas por versiones anteriores ──────────────
  await ensureRoles();
  await ensureColumn('users', 'specialist_id', 'INT NULL');
  await ensureIndex('users', 'uq_users_specialist', 'UNIQUE KEY uq_users_specialist (specialist_id)');
  await ensureForeignKey(
    'users',
    'fk_users_specialist',
    'FOREIGN KEY (specialist_id) REFERENCES specialists(id)',
  );

  await ensureColumn('specialists', 'branch_id', 'INT NULL');
  await ensureIndex('specialists', 'idx_specialists_branch', 'KEY idx_specialists_branch (branch_id)');
  await ensureForeignKey(
    'specialists',
    'fk_specialists_branch',
    'FOREIGN KEY (branch_id) REFERENCES branches(id)',
  );

  await ensureColumn('appointments', 'client_id', 'INT NULL');
  await ensureColumn('appointments', 'branch_id', 'INT NULL');
  await ensureIndex('appointments', 'idx_appt_branch', 'KEY idx_appt_branch (branch_id)');
  await ensureForeignKey(
    'appointments',
    'fk_appt_branch',
    'FOREIGN KEY (branch_id) REFERENCES branches(id)',
  );

  // ── Datos de arranque ────────────────────────────────────────────────────
  const [[{ total: serviceCount }]] = await pool.query('SELECT COUNT(*) AS total FROM services');
  if (serviceCount === 0) {
    await pool.query('INSERT INTO services (name, duration_min, price) VALUES ?', [SEED_SERVICES]);
    console.log(`[db] ${SEED_SERVICES.length} servicios de ejemplo insertados`);
  }

  const [[{ total: specialistCount }]] = await pool.query(
    'SELECT COUNT(*) AS total FROM specialists',
  );
  if (specialistCount === 0) {
    await pool.query('INSERT INTO specialists (name, area) VALUES ?', [SEED_SPECIALISTS]);
    console.log(`[db] ${SEED_SPECIALISTS.length} especialistas de ejemplo insertados`);
  }

  const [[{ total: scheduleCount }]] = await pool.query(
    'SELECT COUNT(*) AS total FROM schedules',
  );
  if (scheduleCount === 0) {
    await pool.query(
      'INSERT INTO schedules (weekday, open_time, close_time, slot_min, active) VALUES ?',
      [SEED_SCHEDULES],
    );
    console.log('[db] horario de atención por defecto insertado');
  }

  await seedSuperAdmin();
  console.log('[db] esquema verificado');
}
