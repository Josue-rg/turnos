#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# preflight.sh — valida la INFRAESTRUCTURA antes de desplegar.
#
# Corre en el PRIMER stage de Jenkins. Si esto falla, el problema NO es del
# proyecto: falta una variable, no existe la red o Docker no está disponible.
# El mensaje de error dice exactamente de quién es la responsabilidad.
#
# Uso:  bash scripts/preflight.sh  [ruta/al/.env]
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

# 2) Archivo de entorno
if [ -f "$ENV_FILE" ]; then
  ok "archivo de entorno: $ENV_FILE"
  # shellcheck disable=SC1090
  set -a; . "$ENV_FILE"; set +a
else
  bad "no existe el archivo de entorno '$ENV_FILE'."
  echo "         Crealo una vez en el servidor:  cp .env.example $ENV_FILE"
fi

# 3) Variables obligatorias
for v in NET DB_HOST DB_PORT DB_NAME DB_USER DB_PASSWORD; do
  if [ -n "${!v:-}" ]; then
    case "$v" in
      DB_PASSWORD) ok "$v definida" ;;
      *)           ok "$v = ${!v}" ;;
    esac
  else
    bad "$v está vacía o no existe en $ENV_FILE"
  fi
done

# 4) La red externa debe existir
if [ -n "${NET:-}" ]; then
  if docker network inspect "$NET" >/dev/null 2>&1; then
    ok "red externa '$NET' existe"
  else
    bad "la red externa '$NET' no existe."
    echo "         La infraestructura debe crearla:  docker network create $NET"
  fi
fi

# 5) Aviso si hay contenedores ajenos publicando 80/443 (eso es correcto:
#    el proxy es el dueño de esos puertos). Solo se informa.
if [ -n "${NET:-}" ] && docker network inspect "$NET" >/dev/null 2>&1; then
  proxy_owner=$(docker network inspect "$NET" \
    --format '{{range .Containers}}{{.Name}} {{end}}' 2>/dev/null | tr ' ' '\n' | grep -E '^(nginx|traefik)$' | head -1)
  if [ -n "$proxy_owner" ]; then
    ok "proxy '$proxy_owner' está en la red '$NET' (podrá alcanzar los contenedores)"
  else
    warn "no se detectó nginx/traefik en la red '$NET'. Los contenedores arrancarán,"
    echo "         pero el dominio no resolverá hasta que la infraestructura los conecte."
  fi
fi

echo "────────────────────────────────────────────────────────────────────"
if [ "$FAIL" -gt 0 ]; then
  echo "PREFLIGHT FALLÓ ($FAIL problema(s) de INFRAESTRUCTURA, no del código)."
  exit 1
fi
echo "PREFLIGHT OK — listo para construir y desplegar."
