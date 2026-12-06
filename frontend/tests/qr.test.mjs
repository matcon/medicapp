import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeQrMatrix, generateQrSvgString } from '../src/lib/qrCore.mjs';

test('encodeQrMatrix genera dimensiones ISO/IEC 18004 validas para URL de receta FEA', () => {
  const url = 'https://medicapp.iachi.cl/farmacia/validar?id=RX-2026-NUBLE-8841';
  const qr = encodeQrMatrix(url);

  assert.ok(qr.version >= 3 && qr.version <= 6, `version inesperada: ${qr.version}`);
  assert.equal(qr.size, 17 + 4 * qr.version);
  assert.equal(qr.modules.length, qr.size);
  assert.equal(qr.modules[0].length, qr.size);

  // Verificar finder pattern superior izquierdo 7x7 (borde oscuro y centro 3x3 oscuro)
  for (let i = 0; i < 7; i++) {
    assert.equal(qr.modules[0][i], 1);
    assert.equal(qr.modules[6][i], 1);
    assert.equal(qr.modules[i][0], 1);
    assert.equal(qr.modules[i][6], 1);
  }
  assert.equal(qr.modules[3][3], 1);
  assert.equal(qr.modules[1][1], 0);

  // Verificar dark module obligatorio (size - 8, 8)
  assert.equal(qr.modules[qr.size - 8][8], 1);
});

test('generateQrSvgString es determinista e incluye quiet zone de 4 modulos', () => {
  const url = 'https://medicapp.iachi.cl/farmacia/validar?id=RX-2026-NUBLE-8841';
  const svg1 = generateQrSvgString(url, { quietZone: 4 });
  const svg2 = generateQrSvgString(url, { quietZone: 4 });

  assert.equal(svg1, svg2);
  assert.ok(svg1.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(svg1.includes('shape-rendering="crispEdges"'));
  assert.ok(svg1.includes('<path d="M'));
});
