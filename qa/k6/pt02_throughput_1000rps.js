// =============================================================================
// MedicApp (IACHI SpA) — Prueba de Throughput PT-02 (1.000 req/s x 10 min)
// Criterios de Aceptación (KPI-02 / KPI-04 / ADR-01):
//   - Executor: constant-arrival-rate, rate: 1000 req/s, duration: 10m
//   - Latencia p(99) < 85 ms (evidencia EV4: p99 = 61.8 ms)
//   - Tasa de fallas http_req_failed rate < 0.001 (evidencia EV4: 0.0002%)
// =============================================================================
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  scenarios: {
    throughput: {
      executor: 'constant-arrival-rate',
      rate: 1000,
      timeUnit: '1s',
      duration: '10m',
      preAllocatedVUs: 500,
      maxVUs: 1500,
    },
  },
  thresholds: {
    http_req_duration: ['p(99)<85'],
    http_req_failed: ['rate<0.001'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

export default function () {
  const res = http.get(`${BASE_URL}/api/v1/doctors?telemedicine_enabled=true`, {
    headers: { Accept: 'application/json' },
    tags: { test: 'pt02_throughput' },
  });

  check(res, {
    'status is 200': (r) => r.status === 200,
    'latency < 85ms': (r) => r.timings.duration < 85,
  });
}
