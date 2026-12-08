#!/usr/bin/env bash
# =============================================================================
# MedicApp Backend — Entrypoint Rootless (UID 1001)
# =============================================================================
set -euo pipefail

KEY_DIR="${JWT_KEYS_DIR:-/tmp/medicapp-keys}"
mkdir -p "$KEY_DIR"

if [[ -z "${JWT_PRIVATE_KEY_PEM:-}" ]] && [[ ! -f "${JWT_PRIVATE_KEY_PEM_PATH:-}" ]]; then
  export JWT_PRIVATE_KEY_PEM_PATH="${KEY_DIR}/jwt_rs256_private.pem"
  export JWT_PUBLIC_KEY_PEM_PATH="${KEY_DIR}/jwt_rs256_public.pem"
  if [[ ! -f "$JWT_PRIVATE_KEY_PEM_PATH" ]]; then
    openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$JWT_PRIVATE_KEY_PEM_PATH" 2>/dev/null
    openssl rsa -pubout -in "$JWT_PRIVATE_KEY_PEM_PATH" -out "$JWT_PUBLIC_KEY_PEM_PATH" 2>/dev/null
    chmod 600 "$JWT_PRIVATE_KEY_PEM_PATH"
  fi
fi

exec /usr/local/bin/medicapp-backend "$@"
