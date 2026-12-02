import pool from './db.js';

/**
 * Esquema del proyecto.
 *
 * Se ejecuta en CADA arranque y es idempotente (IF NOT EXISTS), así que:
 *   - la infraestructura solo crea la base y el usuario (db/init.sql);
 *   - el proyecto se encarga de sus tablas solo;
 *   - no hay migraciones manuales ni pasos ocultos en el despliegue.
 */
const DDL = [
  `CREATE TABLE IF NOT EXISTS services (
     id            INT AUTO_INCREMENT PRIMARY KEY,
     name          VARCHAR(120)  NOT NULL,
     duration_min  INT           NOT NULL DEFAULT 30,
     price         DECIMAL(10,2) NOT NULL DEFAULT 0,
     active        TINYINT(1)    NOT NULL DEFAULT 1,
     created_at    TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS specialists (
     id         INT AUTO_INCREMENT PRIMARY KEY,
     name       VARCHAR(120) NOT NULL,
     area       VARCHAR(120) NULL,
     active     TINYINT(1)   NOT NULL DEFAULT 1,
     created_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS appointments (
     id            INT AUTO_INCREMENT PRIMARY KEY,
     service_id    INT          NOT NULL,
     specialist_id INT          NULL,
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
     UNIQUE KEY uq_specialist_slot (specialist_id, starts_at),
     KEY idx_starts_at (starts_at),
     KEY idx_status (status)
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

export async function bootstrapSchema() {
  for (const statement of DDL) {
    await pool.query(statement);
  }

  const [[{ total: serviceCount }]] = await pool.query(
    'SELECT COUNT(*) AS total FROM services',
  );
  if (serviceCount === 0) {
    await pool.query(
      'INSERT INTO services (name, duration_min, price) VALUES ?',
      [SEED_SERVICES],
    );
    console.log(`[db] ${SEED_SERVICES.length} servicios de ejemplo insertados`);
  }

  const [[{ total: specialistCount }]] = await pool.query(
    'SELECT COUNT(*) AS total FROM specialists',
  );
  if (specialistCount === 0) {
    await pool.query(
      'INSERT INTO specialists (name, area) VALUES ?',
      [SEED_SPECIALISTS],
    );
    console.log(`[db] ${SEED_SPECIALISTS.length} especialistas de ejemplo insertados`);
  }

  console.log('[db] esquema verificado');
}
