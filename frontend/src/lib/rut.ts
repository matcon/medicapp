/**
 * Validador y formateador de RUT chileno (Algoritmo Modulo 11).
 * Implementacion determinista equivalente a crates/shared/src/rut.rs y
 * a la restriccion PostgreSQL CHECK (rut ~ '^[0-9]{7,8}-[0-9kK]{1}$').
 */

export function cleanRut(raw: string): string {
  return raw.replace(/[^0-9kK]/g, '').toUpperCase();
}

export function computeRutVerifier(bodyDigits: string): string {
  if (!/^[0-9]{7,8}$/.test(bodyDigits)) {
    throw new Error('El cuerpo del RUT debe contener entre 7 y 8 digitos.');
  }

  let sum = 0;
  let multiplier = 2;

  for (let i = bodyDigits.length - 1; i >= 0; i -= 1) {
    sum += Number(bodyDigits[i]) * multiplier;
    multiplier = multiplier === 7 ? 2 : multiplier + 1;
  }

  const remainder = 11 - (sum % 11);
  if (remainder === 11) return '0';
  if (remainder === 10) return 'K';
  return String(remainder);
}

export function validateRut(raw: string): boolean {
  const cleaned = cleanRut(raw);
  if (cleaned.length < 8 || cleaned.length > 9) {
    return false;
  }

  const body = cleaned.slice(0, -1);
  const dv = cleaned.slice(-1);

  if (!/^[0-9]{7,8}$/.test(body)) {
    return false;
  }

  // Rechaza secuencias degeneradas de un solo digito repetido (ej. 00000000-0)
  if (/^(\d)\1+$/.test(body)) {
    return false;
  }

  return computeRutVerifier(body) === dv;
}

export function normalizeRutForApi(raw: string): string {
  const cleaned = cleanRut(raw);
  if (cleaned.length < 2) {
    return cleaned;
  }
  const body = cleaned.slice(0, -1);
  const dv = cleaned.slice(-1);
  return `${body}-${dv}`;
}

export function formatRut(raw: string): string {
  const cleaned = cleanRut(raw);
  if (cleaned.length <= 1) {
    return cleaned;
  }

  const body = cleaned.slice(0, -1);
  const dv = cleaned.slice(-1);
  const withDots = body.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${withDots}-${dv}`;
}
