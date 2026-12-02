# Turnos · Gestor de citas

PWA para reservar y administrar citas en consultorios, laboratorios y servicios
locales. React + Vite + Tailwind (frontend), Node + Express (backend), MySQL 8.

> **Este repo está diseñado para convivir con otros 2 proyectos en una misma
> EC2, detrás de un reverse proxy.** Cada proyecto se despliega por separado,
> con su propio dominio, sus propios contenedores y su propia base de datos.

---

## 1. Arquitectura del despliegue

```
DNS (subdominio) ──► EC2 ──► nginx (proxy, TLS) ──► turnos-frontend :80
                                                    └► turnos-backend :8080 ──► MySQL
```

- Un **subdominio por proyecto** (`turnos.mi-equipo.duckdns.org`).
- El proxy discrimina por `server_name` (no por ruta) y separa `/api/`.
- HTTPS se termina en el proxy. Los contenedores hablan HTTP por dentro.
- **Ningún puerto se publica al host.** El único que abre 80/443 es nginx.

## 2. Contrato con la infraestructura (lo que NO es de este repo)

Son **5 datos**. Si están bien, el proyecto funciona; si algo falla, el error
es de infraestructura y el mensaje lo dice.

| Dato | Ejemplo | Quién lo provee |
|---|---|---|
| Red Docker externa | `app-net` | Infraestructura |
| Host de MySQL (nombre del contenedor) | `mysql` | Infraestructura |
| Base de datos + usuario + contraseña | `turnos_db` / `turnos_user` | Infraestructura |
| Subdominio | `turnos.equipo.duckdns.org` | Infraestructura |
| Certificado TLS | Let's Encrypt | Infraestructura |

Todo se configura en **un solo archivo `.env`** en el servidor (ver `.env.example`).

### Bloque de proxy que la infraestructura debe agregar

```nginx
server {
    listen 443 ssl;
    server_name turnos.equipo.duckdns.org;

    ssl_certificate     /etc/letsencrypt/live/turnos.equipo.duckdns.org/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/turnos.equipo.duckdns.org/privkey.pem;

    # API — SIN barra final en proxy_pass para que /api se preserve.
    location /api/ {
        proxy_pass http://turnos-backend:8080;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Todo lo demás va al frontend.
    location / {
        proxy_pass http://turnos-frontend:80;
        proxy_set_header Host              $host;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

> ⚠️ **La barra final en `proxy_pass` es la causa #1 de 404.**
> `http://turnos-backend:8080;` → preserva `/api/...` (correcto).
> `http://turnos-backend:8080/;` → borra `/api` y todo da 404.

> 💡 Si la infraestructura prefiere mandar **todo** el subdominio al frontend,
> también funciona: `nginx.conf` del frontend ya reenvía `/api/` al backend.

## 3. Puesta en marcha (responsabilidad de la infraestructura)

```bash
# 1. Crear la base y el usuario (una sola vez)
docker exec -i mysql mysql -uroot -p'<root_pass>' < db/init.sql

# 2. Crear el .env con los datos reales
cp .env.example /home/ubuntu/turnos.env
nano /home/ubuntu/turnos.env

# 3. Verificar que nginx y MySQL estén en la misma red
docker network inspect app-net --format '{{range .Containers}}{{.Name}} {{end}}'

# 4. Desplegar
docker compose -p turnos --env-file /home/ubuntu/turnos.env up -d --build

# 5. Generar el certificado
certbot certonly --webroot -w ./certbot/www -d turnos.equipo.duckdns.org
```

Las **tablas se crean solas** al arrancar el backend. No hay migraciones manuales.

> `db/init.sql` es un **atajo opcional**, no un paso del despliegue. No lo ejecuta
> Jenkins, ni Docker, ni el backend: lo corre **una sola vez** quien tenga la
> contraseña de root de MySQL. Si la infraestructura ya te entrega una base y un
> usuario con permisos, **puedes ignorar esa carpeta** y solo llenar el `.env`.

## 4. Jenkins: 2 pipelines independientes

| Job | Script Path | Despliega |
|---|---|---|
| `turnos-frontend` | `frontend/Jenkinsfile` | solo `turnos-frontend` |
| `turnos-backend` | `backend/Jenkinsfile` | solo `turnos-backend` |

Ambos usan `docker compose -p turnos --env-file /home/ubuntu/turnos.env`, así el
`.env` **no vive en el workspace** y un checkout limpio no lo borra.

### Ramas (solo `main`, `dev` y `test`)

| Rama | Para qué | ¿Despliega? |
|---|---|---|
| `dev` | Desarrollo del día a día. Aquí se trabaja. | No |
| `test` | Integración y despliegue. Jenkins apunta **solo** a esta. | **Sí** |
| `main` | Entrega final, cuando todo está validado. | No |

- Los jobs usan **Branch Specifier `*/test`**. Un push a `dev` no despliega nada.
- Flujo: `dev` → PR/merge → `test` (se despliega) → al final `test` → `main`.
- Como los jobs filtran por rama, **no hace falta un webhook distinto por rama**:
  el mismo webhook notifica, y Jenkins ignora lo que no sea `test`.

Cada job necesita su **webhook** en GitHub (Settings → Webhooks), apuntando a
`http://<jenkins>/github-webhook/`, con el trigger *GitHub hook trigger for
GITScm polling* activado (igual que en el job anterior).

Cada pipeline hace: **Preflight → Build → Docker → Deploy → Smoke test**.
Si algo no responde, el build se pone rojo **antes** de culpar al proyecto.

## 5. Desarrollo local

```bash
# Backend
cd backend && npm install && npm run dev     # :8080

# Frontend (otra terminal)
cd frontend && npm install && npm run dev    # :5173, proxy /api → :8080
```

Requiere un MySQL local o el remoto (ajustar `DB_*` en el entorno).

## 6. API

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/health` | estado + conexión real a la DB |
| `GET` | `/api/services` | catálogo activo |
| `GET` | `/api/services/specialists` | personal activo |
| `GET` | `/api/appointments?date=YYYY-MM-DD` | agenda del día |
| `GET` | `/api/appointments/:id` | detalle |
| `POST` | `/api/appointments` | reservar |
| `PATCH` | `/api/appointments/:id/status` | confirmar / cancelar / atender |

## 7. Decisiones que protegen el despliegue

| Decisión | Por qué |
|---|---|
| Imágenes `turnos-*` y `-p turnos` | No pisa las imágenes de los otros proyectos |
| Solo `expose:`, nunca `ports:` | Evita choques de puertos en el host |
| Red `external: true` | La infraestructura manda; el proyecto no crea redes |
| Bootstrap de tablas en el arranque | Cero pasos manuales, cero migraciones olvidadas |
| `dateStrings: true` en MySQL | Cero bugs de zona horaria en las citas |
| `/health` consulta la DB | Un contenedor "vivo" pero sin DB se detecta al instante |
| `try_files … /index.html` | Refrescar `/reservar` no da 404 |
| `.gitattributes` con `eol=lf` | Un `.sh` con CRLF rompe Jenkins en Linux |
| Service worker que no cachea `/api/` | Nunca muestra citas viejas |

## 8. Pendientes (siguiente iteración, sin tocar el despliegue)

- Autenticación y roles (SuperAdmin / Especialista / Cliente).
- CRUD de catálogos desde la UI.
- Notificaciones de estado de turno.
- Reagendado con validación de traslapes por especialista.
