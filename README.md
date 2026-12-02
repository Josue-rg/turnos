# Turnos · Gestor de citas

PWA para reservar y administrar citas en consultorios, laboratorios y servicios
locales. React + Vite + Tailwind (`client/`) y Node + Express (`service/`), MySQL 8.

> **Este repo está diseñado para convivir con otros 2 proyectos en una misma
> EC2, detrás de un reverse proxy.** Cada proyecto se despliega por separado,
> con su propio dominio y sus propios contenedores sobre una base de datos
> provista por la infraestructura.

---

## 1. Estructura

```text
turnos/
├── client/            # frontend: React + Vite + Tailwind + PWA
│   ├── Dockerfile     # build Vite → nginx
│   ├── nginx.conf     # SPA fallback + /api + caché PWA
│   ├── Jenkinsfile    # pipeline del frontend
│   ├── public/        # manifest, service worker, iconos
│   └── src/
├── service/           # backend: Node + Express + MySQL
│   ├── Dockerfile
│   ├── Jenkinsfile    # pipeline del backend
│   ├── src/
│   └── test/
├── scripts/
│   ├── preflight.sh   # valida red y variables ANTES de desplegar
│   └── smoke.sh       # verifica HTTP + conexión real a MySQL
├── docker-compose.yml
├── .env.example       # plantilla de la credencial 'turnos-env'
└── .gitattributes     # eol=lf (evita el "bad interpreter" de Jenkins)
```

Misma convención que el proyecto anterior: **`client`** es el frontend y
**`service`** es el backend.

## 2. Arquitectura del despliegue

```
DNS (subdominio) ──► EC2 ──► nginx (proxy, TLS) ──► turnos-client :80
                                                 └► turnos-service :8080 ──► MySQL
```

- Un **subdominio por proyecto** (`turnos.mi-equipo.duckdns.org`).
- El proxy discrimina por `server_name` (no por ruta) y separa `/api/`.
- HTTPS se termina en el proxy. Los contenedores hablan HTTP por dentro.
- **Ningún puerto se publica al host.** El único que abre 80/443 es nginx.

## 3. Contrato con la infraestructura

Son **5 datos**, todos en un archivo que se carga en Jenkins como credencial
`Secret file` con ID **`turnos-env`** (igual que `pmng-env` en el proyecto anterior).

| Dato | Variable | Ejemplo | Quién lo provee |
|---|---|---|---|
| Red Docker externa | `ENV_NET` | `app-net` | Infraestructura |
| Host de MySQL | `ENV_DB_HOST` | `mysql` | Infraestructura |
| Base + usuario + contraseña | `ENV_DB_NAME` / `ENV_DB_USER` / `ENV_DB_PASS` | `turnos_db` | Infraestructura |
| Subdominio | — | `turnos.equipo.duckdns.org` | Infraestructura |
| Certificado TLS | — | Let's Encrypt | Infraestructura |

> **La base de datos no se crea desde este repo.** Al igual que en el proyecto
> anterior con `ddl-auto=update`, el backend **sí crea sus tablas** al arrancar,
> pero la base y el usuario los provisiona quien administra MySQL.

### Bloque de proxy que la infraestructura debe agregar

```nginx
server {
    listen 443 ssl;
    server_name turnos.equipo.duckdns.org;

    ssl_certificate     /etc/letsencrypt/live/turnos.equipo.duckdns.org/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/turnos.equipo.duckdns.org/privkey.pem;

    # API — SIN barra final en proxy_pass para que /api se preserve.
    location /api/ {
        proxy_pass http://turnos-service:8080;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Todo lo demás va al frontend.
    location / {
        proxy_pass http://turnos-client:80;
        proxy_set_header Host              $host;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

> ⚠️ **La barra final en `proxy_pass` es la causa #1 de 404.**
> `http://turnos-service:8080;` → preserva `/api/...` (correcto).
> `http://turnos-service:8080/;` → borra `/api` y todo da 404.

> 💡 Si la infraestructura prefiere mandar **todo** el subdominio al frontend,
> también funciona: `client/nginx.conf` ya reenvía `/api/` al backend.

## 4. Puesta en marcha (responsabilidad de la infraestructura)

```bash
# 1. Cargar las variables como credencial Secret file en Jenkins:
#    ID: turnos-env   (basarse en .env.example)

# 2. Verificar que nginx y MySQL estén en la misma red
docker network inspect app-net --format '{{range .Containers}}{{.Name}} {{end}}'

# 3. Desplegar
docker compose -p turnos --env-file /ruta/turnos-env up -d --build

# 4. Generar el certificado
certbot certonly --webroot -w ./certbot/www -d turnos.equipo.duckdns.org
```

## 5. Jenkins: 2 pipelines independientes

| Job | Script Path | Despliega |
|---|---|---|
| `turnos-client` | `client/Jenkinsfile` | solo `turnos-client` |
| `turnos-service` | `service/Jenkinsfile` | solo `turnos-service` |

Cada job necesita su **webhook** en GitHub (Settings → Webhooks) apuntando a
`http://<jenkins>/github-webhook/`, con el trigger *GitHub hook trigger for
GITScm polling* activado (igual que en el job anterior).

Cada pipeline hace: **Preflight → Build/Verify → Docker → Deploy → Smoke test**.
Si algo no responde, el build se pone rojo **antes** de culpar al proyecto.

> A diferencia de un pipeline único, cada job usa `up -d --no-deps`, así un
> cambio en el frontend no reinicia el backend y viceversa.

### Ramas (solo `main`, `dev` y `test`)

| Rama | Para qué | ¿Despliega? |
|---|---|---|
| `dev` | Desarrollo del día a día. Aquí se trabaja. | No |
| `test` | Integración y despliegue. Jenkins apunta **solo** a esta. | **Sí** |
| `main` | Entrega final, cuando todo está validado. | No |

- Los jobs usan **Branch Specifier `*/test`**. Un push a `dev` no despliega nada.
- Flujo: `dev` → PR/merge → `test` (se despliega) → al final `test` → `main`.
- Como los jobs filtran por rama, **no hace falta un webhook distinto por rama**.

## 6. Desarrollo local

```bash
# Backend
cd service && npm install && npm run dev     # :8080

# Frontend (otra terminal)
cd client && npm install && npm run dev      # :5173, proxy /api → :8080
```

## 7. API

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/health` | estado + conexión real a la DB |
| `GET` | `/api/services` | catálogo activo |
| `GET` | `/api/services/specialists` | personal activo |
| `GET` | `/api/appointments?date=YYYY-MM-DD` | agenda del día |
| `GET` | `/api/appointments/:id` | detalle |
| `POST` | `/api/appointments` | reservar |
| `PATCH` | `/api/appointments/:id/status` | confirmar / cancelar / atender |

## 8. Decisiones que protegen el despliegue

| Decisión | Por qué |
|---|---|
| Imágenes `turnos-*` y `-p turnos` | No pisa las imágenes de los otros proyectos |
| Solo `expose:`, nunca `ports:` | Evita choques de puertos en el host |
| Red `external: true` | La infraestructura manda; el proyecto no crea redes |
| `--no-deps` por servicio | Un deploy del front no tumba el back |
| Tablas creadas al arrancar | Equivale al `ddl-auto=update` de Spring: cero pasos manuales |
| `dateStrings: true` en MySQL | Cero bugs de zona horaria en las citas |
| `/health` consulta la DB | Un contenedor "vivo" pero sin DB se detecta al instante |
| `try_files … /index.html` | Refrescar `/reservar` no da 404 |
| `.gitattributes` con `eol=lf` | Un `.sh` con CRLF rompe Jenkins en Linux |
| Service worker que no cachea `/api/` | Nunca muestra citas viejas |

## 9. Pendientes (siguiente iteración, sin tocar el despliegue)

- Autenticación y roles (SuperAdmin / Especialista / Cliente).
- CRUD de catálogos desde la UI.
- Notificaciones de estado de turno.
- Reagendado con validación de traslapes por especialista.
