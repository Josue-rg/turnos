#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# smoke.sh — verifica que el servicio quedó VIVO después del deploy.
#
# Se ejecuta dentro de los contenedores (docker exec), así no importa qué
# puertos publique el host ni cómo se llame la red. Si esto pasa, el
# contenedor está sano de verdad: proceso arriba, HTTP respondiendo y,
# en el backend, la base de datos conectada.
#
# Uso:  bash scripts/smoke.sh [frontend|backend|all]
# ─────────────────────────────────────────────────────────────────────────────
set -uo pipefail

TARGET="${1:-all}"
FAIL=0

check_backend() {
  echo "── backend · turnos-backend ──"
  local body
  body=$(docker exec turnos-backend wget -qO- http://127.0.0.1:8080/health 2>/dev/null || true)
  if [ -z "$body" ]; then
    echo "  [FAIL] /health no responde (contenedor caído o app no arrancó)"
    docker logs --tail 40 turnos-backend 2>&1 | sed 's/^/         /'
    FAIL=$((FAIL + 1)); return
  fi
  echo "  [OK]   /health respondió"
  if echo "$body" | grep -q '"db":"up"'; then
    echo "  [OK]   base de datos conectada"
  else
    echo "  [FAIL] el backend vive pero NO llega a la DB: $body"
    echo "         Revisar DB_HOST / NET / credenciales en el .env."
    FAIL=$((FAIL + 1))
  fi
}

check_frontend() {
  echo "── frontend · turnos-frontend ──"
  if docker exec turnos-frontend wget -qO- http://127.0.0.1/ 2>/dev/null | grep -qi '<div id="root">'; then
    echo "  [OK]   nginx sirve la SPA"
  else
    echo "  [FAIL] nginx no sirve index.html"
    docker logs --tail 40 turnos-frontend 2>&1 | sed 's/^/         /'
    FAIL=$((FAIL + 1))
  fi
}

case "$TARGET" in
  frontend) check_frontend ;;
  backend)  check_backend ;;
  all)      check_backend; check_frontend ;;
  *) echo "Uso: $0 [frontend|backend|all]"; exit 2 ;;
esac

echo "────────────────────────────────────────────────────────────────────"
if [ "$FAIL" -gt 0 ]; then
  echo "SMOKE TEST FALLÓ."
  exit 1
fi
echo "SMOKE TEST OK."
