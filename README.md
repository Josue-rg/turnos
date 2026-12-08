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
DNS (subdominio) ──► EC2 ──► nginx (proxy, TLS) ──► turnos-client :80
                                                 └► turnos-service :8080 ──► MySQL
```

- Un **subdominio por proyecto** (`turnos.mi-equipo.duckdns.org`).
- El proxy discrimina por `server_name` y separa `/api/`.
- HTTPS se termina en el proxy. Los contenedores hablan HTTP por dentro.
- **Ningún puerto se publica al host.** El único que abre 80/443 es nginx.

## 3. Contrato con la infraestructura

Todo vive en un archivo que se carga en Jenkins como credencial **Secret file**
con ID **`turnos-env`** (mismo patrón que `pmng-env`).

**Infraestructura:**

| Dato | Variable | Ejemplo |
|---|---|---|
| Red Docker externa | `ENV_NET` | `app-net` |
| Host de MySQL | `ENV_DB_HOST` | `mysql` |
| Base + usuario + contraseña | `ENV_DB_NAME` / `ENV_DB_USER` / `ENV_DB_PASS` | `turnos_db` |
| Subdominio | — | `turnos.equipo.duckdns.org` |
| Certificado TLS | — | Let's Encrypt |

**Aplicación:**

| Dato | Variable | Nota |
|---|---|---|
| Secreto de sesión | `ENV_JWT_SECRET` | mínimo 24 caracteres · `openssl rand -base64 48` |
| SuperAdmin inicial | `ENV_ADMIN_EMAIL` / `ENV_ADMIN_PASSWORD` | solo se usa si aún no existe un SuperAdmin |
| Zona horaria | `ENV_TZ` | por defecto `America/Mexico_City` |

> **La base de datos no se crea desde este repo.** La base y el usuario los
> provisiona quien administra MySQL. El backend **sí crea sus tablas** al
> arrancar (equivalente al `ddl-auto=update` de Spring).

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

> 💡 `X-Forwarded-Proto` no es opcional: sin esa cabecera la cookie de sesión
> podría marcarse como insegura y el login fallaría tras el proxy.

## 4. Puesta en marcha

```bash
# 1. Cargar las variables como credencial Secret file en Jenkins (ID: turnos-env)
# 2. Verificar que nginx y MySQL estén en la misma red
docker network inspect app-net --format '{{range .Containers}}{{.Name}} {{end}}'

# 3. Desplegar
docker compose -p turnos --env-file /ruta/turnos-env up -d --build

# 4. Generar el certificado
certbot certonly --webroot -w ./certbot/www -d turnos.equipo.duckdns.org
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

La credencial es siempre `turnos-env`, pero **cada entorno usa su propia copia**:
se crean dos carpetas en Jenkins (`turnos/test` y `turnos/prod`), cada una con su
credencial *Secret file* `turnos-env` (credenciales con el mismo ID en carpetas
distintas no chocan). Así test y prod apuntan a bases de datos y secretos distintos
sin cambiar el `Jenkinsfile`.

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

## 8. Desarrollo local

```bash
cd service && npm install && npm run dev    # :8080
cd client  && npm install && npm run dev    # :5173, proxy /api → :8080
```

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
