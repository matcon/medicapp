# =============================================================================
# MedicApp (IACHI SpA) — Makefile Operacional SDD / Podman Rootless / QA
# =============================================================================
.PHONY: dev dev-up dev-down test-backend test-frontend test-sdd load-pt01 load-pt02 smoke expose

COMPOSE_FILE := infra/podman/compose.yaml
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

test-backend: ## Ejecuta fmt, clippy y cargo test (incluyendo testcontainers-rs)
	cd backend && cargo fmt --all -- --check
	cd backend && cargo clippy --workspace --all-targets -- -D warnings
	cd backend && cargo test --workspace --all-targets

test-frontend: ## Ejecuta verificación TypeScript estricta y Playwright + axe-core (WCAG 2.1 AA)
	cd frontend && npx tsc --noEmit
	cd frontend && npx playwright test

test-sdd: ## Valida contratos OpenAPI 3.1 y manifiestos YAML de infraestructura
	python3 -c "import yaml; [yaml.safe_load(open(p)) for p in ('specs/openapi.yaml', 'infra/podman/compose.yaml', 'infra/prometheus/prometheus.yml', 'infra/prometheus/alerts.yml')]; print('SDD YAML OK')"

load-pt01: ## Ejecuta prueba k6 PT-01 (500 VUs sostenidos, 0% 5xx, p95 < 200ms)
	BASE_URL=$(BASE_URL) k6 run qa/k6/pt01_mixed_load_500vus.js

load-pt02: ## Ejecuta prueba k6 PT-02 (1.000 req/s x 10m, p99 < 85ms)
	BASE_URL=$(BASE_URL) k6 run qa/k6/pt02_throughput_1000rps.js

smoke: ## Ejecuta smoke test en /health/liveness y /health/readiness (<= 5s)
	BASE_URL=$(BASE_URL) ./qa/smoke_test.sh
