#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# preflight.sh — valida la INFRAESTRUCTURA antes de desplegar.
#
# Corre en el PRIMER stage de Jenkins. Si esto falla, el problema NO es del
# proyecto: falta una variable, no existe la red o Docker no está disponible.
# El mensaje de error dice exactamente de quién es la responsabilidad.
#
# Uso:  bash scripts/preflight.sh  /ruta/al/archivo-de-entorno
# ─────────────────────────────────────────────────────────────────────────────
set -uo pipefail

ENV_FILE="${1:-${ENV_FILE:-./.env}}"
FAIL=0
ok()   { echo "  [OK]   $*"; }
warn() { echo "  [WARN] $*"; }
bad()  { echo "  [FAIL] $*"; FAIL=$((FAIL + 1)); }

echo "── preflight · turnos ──────────────────────────────────────────────"

# 1) Docker disponible
if ! command -v docker >/dev/null 2>&1; then
  bad "docker no está instalado o no está en el PATH de este agente."
else
  if docker info >/dev/null 2>&1; then
    ok "docker responde"
  else
    bad "docker no responde. El usuario de Jenkins necesita estar en el grupo 'docker'."
  fi
fi

# 2) Archivo de entorno (en Jenkins llega como credencial Secret file)
if [ -f "$ENV_FILE" ]; then
  ok "archivo de entorno recibido"
  # shellcheck disable=SC1090
  set -a; . "$ENV_FILE"; set +a
else
  bad "no se recibió el archivo de entorno (ruta: '$ENV_FILE')."
  echo "         En Jenkins debe existir la credencial Secret file con ID 'turnos-env'."
fi

# 3) Variables obligatorias
for v in ENV_NET ENV_DB_HOST ENV_DB_PORT ENV_DB_NAME ENV_DB_USER ENV_DB_PASS; do
  if [ -n "${!v:-}" ]; then
    case "$v" in
      ENV_DB_PASS) ok "$v definida" ;;
      *)           ok "$v = ${!v}" ;;
    esac
  else
    bad "$v está vacía o no existe en el archivo de entorno"
  fi
done

# 4) La red externa debe existir
if [ -n "${ENV_NET:-}" ]; then
  if docker network inspect "$ENV_NET" >/dev/null 2>&1; then
    ok "red externa '$ENV_NET' existe"
  else
    bad "la red externa '$ENV_NET' no existe."
    echo "         La infraestructura debe crearla:  docker network create $ENV_NET"
  fi
fi

# 5) Aviso si nginx/traefik no está en la red: los contenedores arrancan,
#    pero el dominio no resolverá hasta que la infraestructura los conecte.
if [ -n "${ENV_NET:-}" ] && docker network inspect "$ENV_NET" >/dev/null 2>&1; then
  proxy_owner=$(docker network inspect "$ENV_NET" \
    --format '{{range .Containers}}{{.Name}} {{end}}' 2>/dev/null \
    | tr ' ' '\n' | grep -E '^(nginx|traefik)$' | head -1) || true
  if [ -n "$proxy_owner" ]; then
    ok "proxy '$proxy_owner' está en la red '$ENV_NET' (podrá alcanzar los contenedores)"
  else
    warn "no se detectó nginx/traefik en la red '$ENV_NET'."
    echo "         Los contenedores arrancarán, pero el dominio no resolverá hasta"
    echo "         que la infraestructura conecte el proxy a esa red."
  fi
fi

echo "────────────────────────────────────────────────────────────────────"
if [ "$FAIL" -gt 0 ]; then
  echo "PREFLIGHT FALLÓ ($FAIL problema(s) de INFRAESTRUCTURA, no del código)."
  exit 1
fi
echo "PREFLIGHT OK — listo para construir y desplegar."
