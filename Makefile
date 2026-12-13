# =============================================================================
# MedicApp (IACHI SpA) — Makefile Operacional SDD / Podman Rootless / QA
# =============================================================================
.PHONY: dev dev-up dev-down podman-build podman-export server-up server-console server-tmux server-down server-logs test-backend test-frontend test-sdd load-pt01 load-pt02 smoke expose

COMPOSE_FILE := infra/podman/compose.yaml
SERVER_COMPOSE_FILE := infra/podman/compose.server.yaml
CONTAINER_ENGINE := $(shell command -v podman >/dev/null 2>&1 && echo "podman compose" || echo "docker compose")
BASE_URL ?= http://localhost:3000

dev: ## Levanta todo el stack local (Podman + Backend Axum + Frontend Next.js) con streaming de logs en vivo
	./scripts/dev_run.sh

dev-expose: ## Levanta todo el stack local y lo expone inmediatamente vía túnel seguro HTTPS Cloudflare
	./scripts/dev_run.sh --expose

expose: ## Expone MedicApp a Internet vía túnel seguro HTTPS Cloudflare (con QR y URLs segregadas)
	./scripts/expose.sh

dev-up: ## Levanta el stack completo Zero Trust (dmz_net, app_net, data_net)
	$(CONTAINER_ENGINE) -f $(COMPOSE_FILE) up -d --build

dev-down: ## Detiene y elimina contenedores manteniendo volúmenes persistentes
	$(CONTAINER_ENGINE) -f $(COMPOSE_FILE) down

podman-build: ## Construye la imagen unificada Podman localhost/medicapp-app:1.0.0
	SKIP_EXPORT=true ./scripts/podman_build_and_export.sh

podman-export: ## Construye y exporta el paquete portable .tar.zst listo para subir a un servidor
	./scripts/podman_build_and_export.sh

server-up: ## Levanta el stack simplificado de servidor con la imagen unificada Podman
	./scripts/podman_server_up.sh

server-console: ## Levanta producción y transmite logs en vivo con colores de los 4 contenedores (Ctrl+C sale sin detener)
	./scripts/podman_server_up.sh --logs

server-tmux: ## Abre consola de producción 2x2 en tmux (App/HSM, Caddy, Postgres, Monitor RAM/Readiness)
	./scripts/podman_server_up.sh --tmux

server-down: ## Detiene el stack de servidor manteniendo volúmenes de datos
	$(CONTAINER_ENGINE) -f $(SERVER_COMPOSE_FILE) down

server-logs: ## Muestra logs en vivo de la aplicación en el servidor Podman
	podman logs -f medicapp-app

test-backend: ## Ejecuta fmt, clippy/check y cargo test
	cd backend && cargo fmt --all -- --check
	cd backend && (command -v cargo-clippy >/dev/null 2>&1 && cargo clippy --workspace --all-targets -- -D warnings || cargo check --workspace --all-targets)
	cd backend && cargo test --workspace --lib
	cd backend && cargo test --test tc03_to_tc07_compliance_suite

test-frontend: ## Ejecuta verificación TypeScript estricta y pruebas unitarias (RUT + QR ISO 18004)
	cd frontend && npx tsc --noEmit
	cd frontend && npm run test:unit

test-sdd: ## Valida contratos OpenAPI 3.1, paridad SDD y manifiestos YAML/JSON de infraestructura
	python3 qa/verify_sdd_contract_parity.py

load-pt01: ## Ejecuta prueba k6 PT-01 (500 VUs sostenidos, 0% 5xx, p95 < 200ms)
	BASE_URL=$(BASE_URL) k6 run qa/k6/pt01_mixed_load_500vus.js

load-pt02: ## Ejecuta prueba k6 PT-02 (1.000 req/s x 10m, p99 < 85ms)
	BASE_URL=$(BASE_URL) k6 run qa/k6/pt02_throughput_1000rps.js

smoke: ## Ejecuta smoke test en /health/liveness y /health/readiness (<= 5s)
	BASE_URL=$(BASE_URL) ./qa/smoke_test.sh
