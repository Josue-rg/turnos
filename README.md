# Turnos · Gestor de citas

PWA para reservar y administrar citas en consultorios, laboratorios y servicios
locales (veterinarias, barberías, asesorías, clínicas dentales).

React + Vite + Tailwind (`client/`) y Node + Express (`service/`) sobre MySQL 8.

> **Diseñado para convivir con otros 2 proyectos en una misma EC2**, detrás de un
> reverse proxy. Cada proyecto se despliega por separado, con su propio dominio
> y sus propios contenedores, sobre una base de datos provista por la infraestructura.

---

## 1. Estructura

```text
turnos/
├── client/                 # frontend: React + Vite + Tailwind + PWA
│   ├── Dockerfile          # build Vite → nginx
│   ├── nginx.conf          # SPA fallback + /api + caché
│   ├── Jenkinsfile         # pipeline del frontend
│   ├── public/             # manifest, service worker, iconos
│   └── src/
├── service/                # backend: Node + Express + MySQL
│   ├── Dockerfile
│   ├── Jenkinsfile         # pipeline del backend
│   ├── src/
│   └── test/
├── docker-compose.yml
├── .env.example            # plantilla de la credencial 'turnos-env'
└── .gitattributes          # eol=lf (evita el "bad interpreter" de Jenkins)
```

Misma convención que el proyecto anterior: **`client`** es el frontend y
**`service`** es el backend.

## 2. Arquitectura del despliegue

```
DNS (adirdomain.duckdns.org) ──► EC2 ──► nginx (proxy, TLS)
                                   ├── /pro-3/           ──► turnos-prod-client :80
                                   ├── /pro-3-api/       ──► turnos-prod-service :8080
                                   ├── /pro-3-test/      ──► turnos-test-client :80
                                   └── /pro-3-test-api/  ──► turnos-test-service :8080
```

- **Ambos ambientes viven en paralelo** en la misma EC2: `test` y `prod` con
  contenedores, imágenes y base de datos propios.
- El proxy discrimina por prefijo (`/pro-3/`, `/pro-3-test/`) y por API.
- HTTPS se termina en el proxy. Los contenedores hablan HTTP por dentro.
- **Ningún puerto se publica al host.** El único que abre 80/443 es nginx.
- **La base de datos es externa** (contenedor MySQL existente, `pmng-persistencia`);
  este repo no levanta MySQL.

## 3. Contrato con la infraestructura

Todo vive en **dos archivos** que se cargan en Jenkins como credenciales
**Secret file** (mismo patrón que los otros proyectos del EC2):

| Credencial | Rama | Proyecto Compose |
|---|---|---|
| `turnos-env-test` | `test` | `turnos-test` |
| `turnos-env-prod` | `prod` | `turnos-prod` |

**Infraestructura:**

| Dato | Variable | Ejemplo test / prod |
|---|---|---|
| Ambiente | `ENV_APP_ENV` | `test` / `prod` |
| Subpath del frontend | `ENV_BASE_PATH` | `/pro-3-test/` / `/pro-3/` |
| Prefijo de la API | `ENV_API_URL` | `/pro-3-test-api/api` / `/pro-3-api/api` |
| Red Docker externa | `ENV_NET` | `environment_default` |
| Host de MySQL | `ENV_DB_HOST` | `pmng-persistencia` |
| Base | `ENV_DB_NAME` | `turnos_test` / `turnos_db` |
| Usuario + contraseña | `ENV_DB_USER` / `ENV_DB_PASS` | los de la infraestructura |
| Dominio | — | `adirdomain.duckdns.org` |
| Certificado TLS | — | Let's Encrypt (proxy del EC2) |

**Aplicación:**

| Dato | Variable | Nota |
|---|---|---|
| Secreto de sesión | `ENV_JWT_SECRET` | mínimo 24 caracteres · `openssl rand -base64 48` |
| SuperAdmin inicial | `ENV_ADMIN_EMAIL` / `ENV_ADMIN_PASSWORD` | opcional: si no existe, se crea desde la pantalla de acceso |
| Zona horaria | `ENV_TZ` | por defecto `America/Mexico_City` |

> **La base de datos no se crea desde este repo.** La base y el usuario los
> provisiona la infraestructura. El backend **solo crea sus tablas** al
> arrancar (equivalente al `ddl-auto=update` de Spring).

### Bloque de proxy que la infraestructura debe agregar

```nginx
server {
    listen 443 ssl;
    server_name adirdomain.duckdns.org;

    ssl_certificate     /etc/letsencrypt/live/adirdomain.duckdns.org/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/adirdomain.duckdns.org/privkey.pem;

    # ── PROD ────────────────────────────────────────────────────────────────
    # Frontend: quita /pro-3/ antes de llegar al contenedor.
    location /pro-3/ {
        proxy_pass http://turnos-prod-client:80/;
        proxy_set_header Host              $host;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # API: /pro-3-api/api/... -> contenedor /api/...
    location /pro-3-api/ {
        proxy_pass http://turnos-prod-service:8080/;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # ── TEST (nginx elige la coincidencia más larga, no importa el orden) ────
    location /pro-3-test/ {
        proxy_pass http://turnos-test-client:80/;
        proxy_set_header Host              $host;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /pro-3-test-api/ {
        proxy_pass http://turnos-test-service:8080/;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

> ⚠️ **La barra final en `proxy_pass` es la que quita el prefijo.**
> `http://turnos-prod-service:8080/;` convierte `/pro-3-api/api/x` en `/api/x`
> (correcto). Sin la barra final se duplicaría el prefijo y todo daría 404.

> 💡 `X-Forwarded-Proto` no es opcional: sin esa cabecera la cookie de sesión
> podría marcarse como insegura y el login fallaría tras el proxy.

## 4. Puesta en marcha

```bash
# 1. Cargar las variables como credenciales Secret file en Jenkins:
#    - turnos-env-test  (ENV_APP_ENV=test)
#    - turnos-env-prod  (ENV_APP_ENV=prod)

# 2. Verificar que nginx y MySQL estén en la misma red
docker network inspect environment_default --format '{{range .Containers}}{{.Name}} {{end}}'

# 3. Desplegar cada ambiente (lo hace el Jenkinsfile automáticamente)
docker compose -p turnos-test --env-file /ruta/turnos-env-test up -d --build
docker compose -p turnos-prod --env-file /ruta/turnos-env-prod up -d --build

# 4. Generar el certificado (una sola vez, en el proxy del EC2)
certbot certonly --webroot -w ./certbot/www -d adirdomain.duckdns.org
```

Al primer arranque, si no existe ningún SuperAdmin, la pantalla de acceso muestra el
asistente **Crear administrador** (o el backend lo crea solo con `ENV_ADMIN_EMAIL` y
`ENV_ADMIN_PASSWORD`). Desde ahí, ese usuario crea las demás cuentas en
**Catálogos → Usuarios**: recepción, especialistas (ligados a su registro del catálogo)
y otros administradores.

Cualquier persona puede crear su propia cuenta de **cliente** desde **Crear cuenta**;
ese registro público nunca puede asignarse otro rol.

## 5. Roles y seguridad

| Rol | Qué puede hacer |
|---|---|
| **SuperAdmin** | Todo: agenda, CRUD de servicios, especialistas, sucursales, horarios y usuarios/roles |
| **Recepción** | Agenda del día, confirmar llegadas, reagendar, cancelar, registrar citas |
| **Especialista** | Su propia agenda: confirmar, marcar atendida, reagendar y cancelar sus citas |
| **Cliente** | Registrarse, reservar en pocos clics y ver el estado de sus propias citas |

| Mecánica | Implementación |
|---|---|
| Contraseñas | `bcrypt`, costo 10 |
| Sesión | JWT firmado, 8 h, en cookie **httpOnly + SameSite=Lax** (`Secure` tras el proxy) |
| Permisos | `requireAuth` + `requireRole(...)` por ruta; el rol se relee de la base en cada petición |
| Aislamiento | un cliente solo ve y cancela **sus** citas: el filtro va en SQL, no en el navegador |
| Validación | `service/src/lib/validate.js`, respuestas `400` con detalle por campo |
| Fuerza bruta | 5 intentos por IP+correo cada 15 minutos |
| Cuentas | desactivar es borrar del acceso, nunca se pierde el historial |

## 6. Jenkins: un job por servicio y por entorno

| Job | Script Path | Branch Specifier |
|---|---|---|
| `turnos-client-test` | `client/Jenkinsfile` | `*/test` |
| `turnos-client-prod` | `client/Jenkinsfile` | `*/prod` |
| `turnos-service-test` | `service/Jenkinsfile` | `*/test` |
| `turnos-service-prod` | `service/Jenkinsfile` | `*/prod` |

Cada pipeline hace **Preflight → Build/Verify → Docker → Deploy → Smoke test** y
usa `up -d --no-deps`, así un cambio en el frontend no reinicia el backend.

La credencial y el proyecto Compose **se eligen según la rama** dentro del
`Jenkinsfile`:

| Rama | `ENV_APP_ENV` | Proyecto Compose | Credencial |
|---|---|---|---|
| `test` | `test` | `turnos-test` | `turnos-env-test` |
| `prod` | `prod` | `turnos-prod` | `turnos-env-prod` |

Así test y prod apuntan a bases de datos y secretos distintos y corren en
paralelo sin colisionar. Si la rama no es `test` ni `prod`, el pipeline falla
a propósito.

Cada job necesita su **webhook** en GitHub (Settings → Webhooks) apuntando a
`http://<jenkins>/github-webhook/`.

### Ramas (cláusula [7])

| Rama | Para qué | ¿Despliega? |
|---|---|---|
| `main` | Subida inicial; ya no se toca | No |
| `develop` | Desarrollo del día a día | No |
| `test` | Integración / QA; recibe PR de `develop` | **Sí** (jobs `*-test`) |
| `prod` | Producción; recibe PR de `test` | **Sí** (jobs `*-prod`) |

El flujo es `main → develop --[PR]--> test --[PR]--> prod`. Un push a `develop`
no despliega nada: hay que abrir el PR y mergearlo.

## 7. PWA y modo offline

- Instalable: manifest + iconos 192/512/maskable + service worker.
- Botón **Instalar** en la barra superior cuando el navegador lo ofrece.
- **Aviso visible de modo offline** en la parte superior de la pantalla.
- La última agenda y el historial se guardan en el dispositivo y se muestran
  marcados como *datos guardados* cuando no hay red.
- `/api/` **nunca** se cachea: no se muestran citas viejas como si fueran actuales.
- Las rutas del manifest, los iconos y el service worker usan el subpath del
  ambiente (`/pro-3/` o `/pro-3-test/`), así la PWA instala igual en ambos.

## 8. Desarrollo local

```bash
cd service && npm install && npm run dev    # :8080
cd client  && npm install && npm run dev    # http://localhost:5173/pro-3/
```

El frontend toma el subpath de `VITE_BASE_PATH` (por defecto `/pro-3/`) y la API
de `VITE_API_URL` (por defecto `/api`, que Vite manda a `:8080`).

Variables mínimas para correr en local:

```bash
JWT_SECRET=un-secreto-local-de-mas-de-24-caracteres
ADMIN_EMAIL=admin@turnos.mx
ADMIN_PASSWORD=unaClaveSegura123
DB_HOST=127.0.0.1 DB_NAME=turnos_db DB_USER=turnos_user DB_PASSWORD=...
```

## 9. API

| Método | Ruta | Acceso |
|---|---|---|
| `GET` | `/health` | público |
| `GET` | `/api/auth/setup` | público · ¿falta el primer SuperAdmin? |
| `POST` | `/api/auth/setup` | público · crea el primer SuperAdmin |
| `POST` | `/api/auth/register` | público · alta de `CLIENTE` |
| `POST` | `/api/auth/login` | público |
| `POST` | `/api/auth/logout` | sesión |
| `GET` | `/api/auth/me` | sesión |
| `GET` | `/api/services` | sesión |
| `POST` `PUT` `DELETE` | `/api/services/:id?` | SuperAdmin |
| `GET` | `/api/specialists?branch_id=` | sesión |
| `POST` `PUT` `DELETE` | `/api/specialists/:id?` | SuperAdmin |
| `GET` | `/api/branches` | sesión |
| `POST` `PUT` `DELETE` | `/api/branches/:id?` | SuperAdmin |
| `GET` | `/api/schedules` | sesión |
| `PUT` | `/api/schedules/:weekday` | SuperAdmin |
| `GET` `POST` `PUT` `DELETE` | `/api/users/:id?` | SuperAdmin |
| `GET` | `/api/availability?date&service_id[&specialist_id][&branch_id]` | sesión · horarios libres |
| `GET` | `/api/appointments?date=YYYY-MM-DD` | staff: todas · especialista: suyas · cliente: las suyas |
| `POST` | `/api/appointments` | sesión · valida horario y asigna especialista |
| `PATCH` | `/api/appointments/:id/status` | staff · especialista su agenda · cliente solo cancelar |
| `PATCH` | `/api/appointments/:id` | staff o especialista (reagendar) |

## 10. Decisiones que protegen el despliegue

| Decisión | Por qué |
|---|---|
| Imágenes `turnos-*` y `-p turnos` | No pisa las imágenes de los otros proyectos |
| Solo `expose:`, nunca `ports:` | Evita choques y cumple la regla del EC2 |
| Red `external: true` | La infraestructura manda; el proyecto no crea redes |
| `--no-deps` por servicio | Un deploy del front no tumba el back |
| Tablas creadas al arrancar | Cero pasos manuales |
| `dateStrings: true` en MySQL | Cero bugs de zona horaria |
| `/health` consulta la DB | Detecta "contenedor vivo pero sin base" |
| `try_files … /index.html` | Refrescar `/reservar` no da 404 |
| `.gitattributes` con `eol=lf` | Un `.sh` con CRLF rompe Jenkins en Linux |
| Horarios y disponibilidad en el servidor | El navegador no puede inventar horas |
| Registro público siempre `CLIENTE` | Nadie se auto-asigna un rol |
| Primer SuperAdmin por asistente | Una instalación nueva nunca queda bloqueada |

## 11. Pendientes

- Notificaciones de cambio de estado de la cita.
- Reportes de ocupación por especialista.
- Recuperación de contraseña por correo.

La validación de infraestructura y el smoke test viven **dentro de cada
`Jenkinsfile`** (stages `Preflight` y `Smoke test`), sin scripts externos.
