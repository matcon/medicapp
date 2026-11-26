import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rutTsPath = resolve(__dirname, '../src/lib/rut.ts');

// Carga directa del modulo TypeScript real eliminando anotaciones de tipos
const rawTs = readFileSync(rutTsPath, 'utf8');
const transpiledJs = rawTs
  .replace(/(\w+)\s*:\s*(?:string|boolean|number)/g, '$1')
  .replace(/\)\s*:\s*(?:string|boolean|number)\s*\{/g, ') {');

const dataUrl = `data:text/javascript;base64,${Buffer.from(transpiledJs, 'utf8').toString('base64')}`;
const { cleanRut, computeRutVerifier, validateRut, formatRut, normalizeRutForApi } =
  await import(dataUrl);

test('cleanRut elimina puntos, guiones, espacios y normaliza K a mayuscula', () => {
  assert.equal(cleanRut(' 15.839.216-k '), '15839216K');
  assert.equal(cleanRut('12.345.678-5'), '123456785');
});

test('computeRutVerifier calcula correctamente digitos numericos, 0 y K', () => {
  assert.equal(computeRutVerifier('12345678'), '5');
  assert.equal(computeRutVerifier('18452901'), '7');
  assert.equal(computeRutVerifier('15839210'), '0');
  assert.equal(computeRutVerifier('15839216'), 'K');
  assert.equal(computeRutVerifier('6543210'), '2');
});

test('validateRut acepta RUTs chilenos validos de 7 y 8 digitos con o sin formato', () => {
  assert.equal(validateRut('12.345.678-5'), true);
  assert.equal(validateRut('12345678-5'), true);
  assert.equal(validateRut('18.452.901-7'), true);
  assert.equal(validateRut('15.839.210-0'), true);
  assert.equal(validateRut('15.839.216-k'), true);
  assert.equal(validateRut('6.543.210-2'), true);
});

test('validateRut rechaza digitos verificadores incorrectos, longitudes invalidas y secuencias repetidas', () => {
  assert.equal(validateRut('12.345.678-9'), false);
  assert.equal(validateRut('18.452.901-3'), false);
  assert.equal(validateRut('11.111.111-1'), false);
  assert.equal(validateRut('00.000.000-0'), false);
  assert.equal(validateRut('12345-6'), false);
  assert.equal(validateRut(''), false);
});

test('formatRut y normalizeRutForApi generan formatos UI y PostgreSQL CHECK compatibles', () => {
  assert.equal(formatRut('184529017'), '18.452.901-7');
  assert.equal(formatRut('15839216k'), '15.839.216-K');
  assert.equal(normalizeRutForApi('18.452.901-7'), '18452901-7');
  assert.equal(normalizeRutForApi('15.839.216-k'), '15839216-K');
  assert.match(normalizeRutForApi('18.452.901-7'), /^[0-9]{7,8}-[0-9kK]{1}$/);
});
