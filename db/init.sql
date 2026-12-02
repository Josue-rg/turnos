-- ─────────────────────────────────────────────────────────────────────────────
-- turnos · inicialización de la base de datos
--
-- ESTE ARCHIVO LO EJECUTA EL DUEÑO DE LA INFRAESTRUCTURA, UNA SOLA VEZ:
--
--   docker exec -i mysql mysql -uroot -p'<password_root>' < db/init.sql
--
-- Crea la base y el usuario del proyecto. Las TABLAS no se crean aquí:
-- el backend las crea solo al arrancar (idempotente), así nunca hay que
-- correr migraciones a mano ni pedirle permisos extra a nadie.
-- ─────────────────────────────────────────────────────────────────────────────

CREATE DATABASE IF NOT EXISTS turnos_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

-- Cambiar la contraseña antes de ejecutar (debe coincidir con DB_PASSWORD del .env)
CREATE USER IF NOT EXISTS 'turnos_user'@'%' IDENTIFIED BY 'cambia_esto_antes_de_desplegar';

GRANT ALL PRIVILEGES ON turnos_db.* TO 'turnos_user'@'%';
FLUSH PRIVILEGES;
