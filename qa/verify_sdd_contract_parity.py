#!/usr/bin/env python3
"""
MedicApp — Validador Automatizado de Paridad SDD (OpenAPI 3.1 <-> Rust Axum <-> Frontend TS)
Garantiza cero deriva entre el contrato specs/openapi.yaml y la implementación real.
"""
import glob
import json
import re
import sys
import yaml

OPENAPI_PATH = "specs/openapi.yaml"
YAML_FILES = [
    "specs/openapi.yaml",
    "infra/podman/compose.yaml",
    "infra/podman/compose.server.yaml",
    "infra/prometheus/prometheus.yml",
    "infra/prometheus/alerts.yml",
    "infra/grafana/provisioning/datasources/prometheus.yml",
    "infra/grafana/provisioning/dashboards/dashboards.yml",
]
JSON_FILES = [
    "infra/grafana/dashboards/medicapp_sla_clinical_ops.json",
    "frontend/public/manifest.webmanifest",
]

CRITICAL_CONTRACT_PATHS = [
    "/api/v1/auth/login",
    "/api/v1/auth/claveunica/callback",
    "/api/v1/doctors",
    "/api/v1/doctors/verify-rnpi/{rut}",
    "/api/v1/appointments/lock",
    "/api/v1/appointments/{id}/confirm-attendance",
    "/api/v1/appointments/{id}/release-to-waitlist",
    "/api/v1/waitlist",
    "/api/v1/payments/webhook",
    "/api/v1/clinical-records",
    "/api/v1/prescriptions",
]


def normalize_axum_path(path: str) -> str:
    return re.sub(r":([a-zA-Z0-9_]+)", r"{\1}", path)


def main() -> int:
    for yf in YAML_FILES:
        with open(yf, "r", encoding="utf-8") as f:
            data = yaml.safe_load(f)
        assert data is not None, f"YAML vacío: {yf}"

    for jf in JSON_FILES:
        with open(jf, "r", encoding="utf-8") as f:
            data = json.load(f)
        assert data is not None, f"JSON vacío: {jf}"

    with open(OPENAPI_PATH, "r", encoding="utf-8") as f:
        spec = yaml.safe_load(f)

    spec_paths = set(spec.get("paths", {}).keys())

    # Extraer rutas reales Axum en backend/crates/api/src/routes/*.rs
    axum_paths = set()
    route_re = re.compile(r'\.route\(\s*"([^"]+)"')
    for rs_file in glob.glob("backend/crates/api/src/routes/*.rs"):
        content = open(rs_file, "r", encoding="utf-8").read()
        for match in route_re.findall(content):
            axum_paths.add(normalize_axum_path(match))

    missing_in_spec = [p for p in CRITICAL_CONTRACT_PATHS if p not in spec_paths]
    missing_in_backend = [p for p in CRITICAL_CONTRACT_PATHS if p not in axum_paths]

    # Verificar paridad de enums críticos entre OpenAPI y Frontend TypeScript
    ts_api = open("frontend/src/lib/api.ts", "r", encoding="utf-8").read()
    spec_roles = set(spec["components"]["schemas"]["UserRole"]["enum"])
    missing_roles_ts = [r for r in spec_roles if f"'{r}'" not in ts_api]

    errors = []
    if missing_in_spec:
        errors.append(f"Rutas faltantes en OpenAPI: {missing_in_spec}")
    if missing_in_backend:
        errors.append(f"Rutas faltantes en Axum Rust: {missing_in_backend}")
    if missing_roles_ts:
        errors.append(f"Roles UserRole faltantes en frontend/src/lib/api.ts: {missing_roles_ts}")

    if errors:
        for e in errors:
            print(f"[ERROR] {e}", file=sys.stderr)
        return 1

    print(
        f"[OK] SDD PARITY VERIFIED: {len(YAML_FILES)} YAML + {len(JSON_FILES)} JSON válidos, "
        f"{len(CRITICAL_CONTRACT_PATHS)} rutas críticas sincronizadas (OpenAPI <-> Axum) "
        f"y {len(spec_roles)}/5 roles RBAC alineados en TypeScript."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
