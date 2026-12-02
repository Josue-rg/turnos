# Cumplimiento de criterios · Proyecto integrador

Mapeo directo entre la rúbrica y **dónde está resuelto en el repositorio**.
Leyenda: ✅ cubierto en el repo · 🏗️ depende de la infraestructura (EC2/proxy) · ⚠️ revisar decisión.

---

## Generales

| Requerimiento | Estado | Dónde |
|---|---|---|
| Objetivo alcanzable / problemática real | ✅ | `README.md` §1 — reduce tiempos de espera en consultorios y servicios locales |
| Backend + frontend + conexión a base de datos | ✅ | `service/` (Node/Express), `client/` (React), MySQL vía `DB_*` |
| Montado en AWS dentro de un EC2 | 🏗️ | `README.md` §2 y §4 |
| **Contexto de seguridad [1]** | ✅ | ver sección *Seguridad* abajo |
| Módulos por rol con sus funcionalidades | ✅ | ver matriz de roles |
| SuperAdmin con CRUD de catálogos | ✅ | `client/src/pages/Catalogos.jsx` · `service/src/routes/{services,specialists,users}.js` |
| Mínimo 2 roles | ✅ | 3 roles: `SUPERADMIN`, `RECEPCIONISTA`, `CLIENTE` |
| UI/UX funcional y atractiva [2] | ✅ | sistema minimalista editorial, responsive, estados vacíos y de error |

## Seguridad [1] — detalle

| Mecánica | Implementación |
|---|---|
| Inicio de sesión | `POST /api/auth/login` con correo + contraseña |
| Hash de contraseñas | `bcryptjs`, costo 10 (`service/src/lib/auth.js`) |
| Tokens de seguridad | JWT firmado (HS256, 8 h) en cookie **httpOnly + SameSite=Lax + Secure** tras el proxy |
| Validación de roles y permisos | `requireAuth` + `requireRole(...)` en cada ruta |
| Validación de datos de entrada | `service/src/lib/validate.js`, respuestas 400 con detalle por campo |
| Fuerza bruta | límite de 5 intentos por IP+correo cada 15 min |
| Sesión revocable | el usuario se relee de la base en cada petición: desactivar una cuenta corta el acceso al instante |
| Escrituras sensibles | solo `SUPERADMIN` en catálogos y usuarios; el staff no puede auto-desactivarse |
| Aislamiento de datos | un `CLIENTE` solo puede ver/cancelar sus propias citas (filtro en SQL, no en el navegador) |
| Cabeceras | `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` |

## Matriz de roles

| Acción | SuperAdmin | Recepción | Cliente |
|---|:--:|:--:|:--:|
| Ver agenda del día (todas las citas) | ✅ | ✅ | — |
| Ver **sus** citas e historial | ✅ | ✅ | ✅ |
| Crear cita para cualquier cliente | ✅ | ✅ | — |
| Crear su propia cita | ✅ | ✅ | ✅ |
| Confirmar / marcar atendida | ✅ | ✅ | — |
| Reagendar | ✅ | ✅ | — |
| Cancelar | ✅ | ✅ | solo la suya |
| CRUD servicios | ✅ | — | — |
| CRUD especialistas | ✅ | — | — |
| CRUD usuarios y roles | ✅ | — | — |

## En materia

| Requerimiento | Estado | Dónde |
|---|---|---|
| EC2 con Jenkins, Docker, git | 🏗️ | infraestructura del equipo |
| 3 proyectos desplegados con Docker | 🏗️ | cada repo aporta su `docker-compose.yml` |
| Pipelines de **test y prod** | ⚠️ | hoy: 2 jobs sobre `*/test`. Ver *Pendiente de decisión* |
| Pipelines y webhooks bien configurados | ✅ | `client/Jenkinsfile`, `service/Jenkinsfile` + webhook por job |
| IaC correcta [3] | ✅ | `Dockerfile`, `Jenkinsfile`, `docker-compose.yml`, `.env.example` en cada app |
| Montados en HTTP sin exponer puertos [4] | ✅ | solo `expose:`; el proxy es el único con 80/443 |
| Dominio DuckDNS → IP del EC2 | 🏗️ | infraestructura |
| Entorno para certbot / renovación | 🏗️ | infraestructura (`certbot` en el compose del proxy) |
| Proxy inverso + HTTPS | 🏗️ | bloque `server` documentado en `README.md` §3 |
| Accesibles desde fuera por dominio y HTTPS | 🏗️ | resultado de lo anterior |
| **PWA [6]** | ✅ | manifest, service worker, botón *Instalar*, aviso de **modo offline** y datos en caché |

## PWA [6] — detalle

| Requisito | Implementación |
|---|---|
| Instalable | `manifest.webmanifest` + iconos 192/512/maskable + service worker |
| Instalación desde la interfaz | `client/src/components/InstallButton.jsx` (`beforeinstallprompt`) |
| Funciona offline | el service worker sirve el cascarón desde caché |
| **Avisa que está offline** | `OfflineBanner.jsx` (banda superior) |
| Datos sin conexión | última agenda / historial guardados en `localStorage` y marcados como *datos guardados* |
| No muestra datos viejos como si fueran frescos | `/api/` nunca se cachea en el service worker |

## No funcionales

| Criterio | Estado | Nota |
|---|---|---|
| 1. Todo bajo HTTPS | 🏗️ | TLS se termina en el proxy; la app respeta `X-Forwarded-Proto` |
| 2. No reciclar proyectos pasados | ✅ | repo nuevo; `pmng` solo se usó como referencia de convención |
| 3. Historial creíble de desarrollo | ⚠️ | hacer commits pequeños por funcionalidad de aquí en adelante |
| 4. Flujo de despliegue [7] | ⚠️ | ver *Pendiente de decisión* |
| 5. Variables y credenciales como *credentials* en Jenkins | ✅ | `turnos-env` (Secret file) + `turnos-git` (credencial de GitHub) |

## Pendiente de decisión (⚠️)

El criterio **[7]** define el flujo:

```
main (solo subida inicial) → develop ──PR──▶ test ──PR──▶ prod
```

El repo hoy tiene **`main`, `dev`, `test`**, que es lo acordado en el equipo. Eso deja dos huecos
frente a la rúbrica:

1. **Falta `prod`.** No requiere cambiar código: el pipeline es idempotente, así que basta crear
   dos jobs más (`turnos-client-prod`, `turnos-service-prod`) apuntando al **mismo** `Jenkinsfile`
   con *Branch Specifier* `*/prod`. Alternativa: un solo job por servicio con `*/test */prod`.
2. **`dev` vs `develop`.** Si el profesor revisa nombres, conviene renombrar o crear `develop`.
3. **Los merges deben ir por Pull Request**, no fast-forward local. A partir de ahora:
   `dev` → PR → `test` → PR → `prod`.

Nada de esto afecta al código de la aplicación; son decisiones de repositorio e infraestructura.
