#!/usr/bin/env node
// =============================================================================
// MedicApp (IACHI SpA - Región de Ñuble, Chile)
// Simulador de Servidor HSM de Firma Electrónica Avanzada (FEA - Ley 19.799)
// Emula un dispositivo criptográfico HSM FIPS 140-2 Nivel 3 con API REST / PKCS#7 CMS
// =============================================================================

const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PORT = parseInt(process.env.HSM_PORT || '8443', 10);
const HOST = process.env.HSM_HOST || '0.0.0.0';
const CERT_SERIAL = process.env.HSM_FEA_CERT_SERIAL || 'CL-FEA-IACHI-2026-0001';
const KEYS_DIR = process.env.HSM_KEYS_DIR || path.resolve(__dirname, '../../backend/keys');

// Paleta ANSI
const BOLD = '\x1b[1m';
const RESET = '\x1b[0m';
const CYAN = '\x1b[38;5;44m';
const GREEN = '\x1b[38;5;35m';
const YELLOW = '\x1b[38;5;214m';
const MAGENTA = '\x1b[38;5;135m';

function log(msg) {
  const ts = new Date().toISOString();
  console.log(`${CYAN}${BOLD}[HSM-SERVER]${RESET} [${ts}] ${msg}`);
}

// Cargar o generar clave RSA propia del HSM si no existe
let hsmKeyPair;
const hsmKeyPath = path.join(KEYS_DIR, 'hsm_root_key.pem');
const hsmCertPath = path.join(KEYS_DIR, 'hsm_client.pem');

try {
  if (fs.existsSync(hsmKeyPath)) {
    hsmKeyPair = {
      privateKey: fs.readFileSync(hsmKeyPath, 'utf8')
    };
  } else {
    fs.mkdirSync(KEYS_DIR, { recursive: true });
    const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
    });
    fs.writeFileSync(hsmKeyPath, privateKey, { mode: 0o600 });
    fs.writeFileSync(path.join(KEYS_DIR, 'hsm_root_public.pem'), publicKey, { mode: 0o644 });
    hsmKeyPair = { privateKey, publicKey };
    log(`${GREEN}Par de claves RSA 2048-bit del HSM inicializado en backend/keys/${RESET}`);
  }
} catch (err) {
  log(`${YELLOW}Advertencia inicializando claves HSM en disco: ${err.message}. Usando claves en memoria.${RESET}`);
  hsmKeyPair = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
  });
}

const server = http.createServer((req, res) => {
  // CORS y encabezados JSON
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  // 1. Healthcheck / Liveness
  if (url.pathname === '/health' || url.pathname === '/health/liveness') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      status: 'UP',
      service: 'MedicApp HSM Cryptographic Engine',
      compliance: 'FIPS 140-2 Level 3 / Ley 19.799 Chile',
      cert_serial: CERT_SERIAL,
      algorithms: ['RSA-2048', 'SHA-256', 'PKCS7_CMS', 'AES-256-GCM'],
      timestamp: new Date().toISOString()
    }));
    return;
  }

  // 2. Consulta de llaves y certificados activos
  if (url.pathname === '/api/v1/keys' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      active_certificate: {
        serial_number: CERT_SERIAL,
        subject: 'CN=Servicios Tecnologicos Integrales Medicapp SpA, O=IACHI SpA, C=CL',
        issuer: 'CN=Autoridad Certificadora Acreditada Subtel/MINSAL, C=CL',
        key_usage: ['Digital Signature', 'Non Repudiation', 'Key Encipherment'],
        valid_until: '2030-12-31T23:59:59Z'
      },
      supported_curves: ['secp256r1', 'secp384r1', 'rsa-2048', 'rsa-4096']
    }));
    return;
  }

  // 3. Firma de digest criptográfico (FEA PKCS#7 / CMS)
  if (url.pathname === '/api/v1/sign' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const payload = JSON.parse(body || '{}');
        const { digest_sha256, signer_rnpi, pin_otp, format } = payload;

        if (!digest_sha256) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'digest_sha256 es obligatorio' }));
          return;
        }

        if (!pin_otp || pin_otp.trim().length === 0) {
          res.writeHead(403, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'PIN/OTP de Firma Electrónica Avanzada inválido o ausente' }));
          return;
        }

        // Generar firma RSA sobre el digest
        const signer = crypto.createSign('RSA-SHA256');
        signer.update(Buffer.from(digest_sha256, 'hex'));
        signer.end();
        const rawSignature = signer.sign(hsmKeyPair.privateKey);

        // Envoltura CMS PKCS#7 estructurada
        const cmsEnvelope = {
          format: format || 'PKCS7_CMS',
          algorithm: 'SHA256withRSA',
          cert_serial: CERT_SERIAL,
          signer_rnpi: signer_rnpi || 'RNPI-MINSAL-DEMO',
          digest_sha256: digest_sha256,
          raw_signature_hex: rawSignature.toString('hex'),
          tsa_timestamp: new Date().toISOString()
        };

        const signatureBytes = Buffer.from(JSON.stringify(cmsEnvelope), 'utf8');
        const signatureB64 = signatureBytes.toString('base64');

        log(`${GREEN}🔏 [FEA FIRMADO]${RESET} RNPI: ${MAGENTA}${signer_rnpi || 'RNPI-PRESTADOR'}${RESET} | Digest: ${digest_sha256.substring(0, 16)}... | Serial: ${CERT_SERIAL}`);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          signature_b64: signatureB64,
          cert_serial: CERT_SERIAL,
          digest: digest_sha256,
          format: 'PKCS7_CMS',
          signed_at: cmsEnvelope.tsa_timestamp
        }));
      } catch (err) {
        log(`${YELLOW}Error procesando firma: ${err.message}${RESET}`);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
      }
    });
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Ruta no encontrada en HSM' }));
});

server.listen(PORT, HOST, () => {
  log(`${BOLD}${GREEN}Servidor HSM FEA activo en http://${HOST}:${PORT}${RESET} (Cert: ${CERT_SERIAL})`);
});

// Cierre elegante
process.on('SIGTERM', () => {
  server.close(() => {
    log('Servidor HSM cerrado.');
    process.exit(0);
  });
});
process.on('SIGINT', () => {
  server.close(() => {
    log('Servidor HSM cerrado.');
    process.exit(0);
  });
});
