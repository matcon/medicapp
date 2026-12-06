'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  CheckCircle,
  Clock,
  FirstAidKit,
  MagnifyingGlass,
  Printer,
  QrCode,
  SealCheck,
  WarningCircle,
} from '@phosphor-icons/react';
import { PrescriptionRecord, medicAppApi } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { formatRut } from '@/lib/rut';
import { PrescriptionQrSvg } from '@/components/PrescriptionQrSvg';
import { PrintablePrescriptionModal } from '@/components/PrintablePrescriptionModal';

const STATUS_BADGE: Record<
  PrescriptionRecord['status'],
  { label: string; classes: string }
> = {
  ACTIVE: {
    label: 'VIGENTE (ACTIVE)',
    classes: 'border-clinical-primary/40 bg-teal-50 text-clinical-primary',
  },
  DISPENSED: {
    label: 'DISPENSADA (DISPENSED)',
    classes: 'border-clinical-accent/40 bg-blue-50 text-clinical-accent',
  },
  EXPIRED: {
    label: 'VENCIDA (EXPIRED)',
    classes: 'border-clinical-danger/40 bg-clinical-danger-bg text-clinical-danger',
  },
};

export default function ValidarRecetaPage() {
  const { user, isPharmacist, isAdmin, loginAsDemoPharmacist } = useAuth();
  const [rxCode, setRxCode] = useState('RX-2026-NUBLE-8841');
  const [loading, setLoading] = useState(false);
  const [dispensing, setDispensing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [prescription, setPrescription] = useState<PrescriptionRecord | null>(null);
  const [showPrintModal, setShowPrintModal] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const paramId = new URLSearchParams(window.location.search).get('id');
      const initialCode = paramId || 'RX-2026-NUBLE-8841';
      setRxCode(initialCode);
      runVerification(initialCode);
    }
  }, []);

  async function runVerification(codeToCheck: string) {
    if (!codeToCheck.trim()) {
      setErrorMessage('Ingrese el codigo o identificador QR de la receta electronica.');
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const result = await medicAppApi.verifyPrescription(codeToCheck);
      setPrescription(result);
    } catch (err) {
      setPrescription(null);
      setErrorMessage(
        err instanceof Error ? err.message : 'No fue posible validar la receta.'
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    await runVerification(rxCode);
  }

  async function handleDispense() {
    if (!prescription || dispensing) return;
    setDispensing(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const updated = await medicAppApi.dispensePrescription(prescription.id);
      setPrescription(updated);
      setSuccessMessage(
        'Dispensacion unica registrada correctamente. Esta receta quedo bloqueada contra reutilizacion.'
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'No fue posible registrar la dispensacion.'
      );
    } finally {
      setDispensing(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="max-w-[65ch]">
        <h1 className="text-3xl font-bold tracking-tight text-clinical-text">
          Portal de validacion de Receta Electronica
        </h1>
        <p className="mt-2 text-base text-clinical-subtext">
          Verificacion publica para farmacias (Ley 19.799 y D.S. 58 MINSAL). Compruebe firma PKCS#7, vigencia y registre dispensacion unica.
        </p>
      </div>

      {/* Estado de sesión RBAC Farmacia (UC-08 «include» UC-01) */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-card border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs">
        {isPharmacist || isAdmin ? (
          <div className="flex items-center gap-2 text-indigo-900">
            <FirstAidKit size={18} weight="bold" aria-hidden="true" />
            <span>
              <strong>Químico Farmacéutico Autenticado (RBAC):</strong> {user?.first_name}{' '}
              {user?.last_name} · RUT <span className="font-mono">{formatRut(user?.rut || '')}</span>
            </span>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2 text-slate-700">
              <FirstAidKit size={18} weight="bold" className="text-indigo-700" aria-hidden="true" />
              <span>
                La consulta QR es pública; para registrar el despacho (<code className="font-mono">dispensed_by</code>) se exige sesión de <strong>Químico Farmacéutico</strong>.
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await loginAsDemoPharmacist();
                  } catch {
                    // noop
                  }
                }}
                className="inline-flex min-h-[36px] items-center rounded-control bg-indigo-700 px-3 font-semibold text-white hover:bg-indigo-800"
              >
                Autenticar Q.F. Demo (17.456.891-K)
              </button>
              <Link
                href="/login/farmacia"
                className="inline-flex min-h-[36px] items-center rounded-control border border-indigo-300 bg-white px-3 font-semibold text-indigo-800 hover:bg-indigo-50"
              >
                Portal Farmacia
              </Link>
            </div>
          </>
        )}
      </div>

      <section className="mt-8 rounded-card border border-clinical-border bg-clinical-surface p-6">
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="rx-search-code" className="text-sm font-semibold text-clinical-text">
              Codigo QR o identificador de receta
            </label>
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <QrCode
                  size={20}
                  weight="bold"
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-clinical-subtext"
                />
                <input
                  id="rx-search-code"
                  type="text"
                  value={rxCode}
                  onChange={(e) => setRxCode(e.target.value)}
                  placeholder="RX-2026-NUBLE-8841"
                  className="min-h-[44px] w-full rounded-control border border-clinical-border bg-clinical-surface pl-10 pr-3 font-mono text-sm uppercase text-clinical-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-control bg-clinical-primary px-6 text-sm font-semibold text-white hover:bg-clinical-primary-hover disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent"
              >
                <MagnifyingGlass size={18} weight="bold" aria-hidden="true" />
                <span>{loading ? 'Validando...' : 'Validar receta'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-clinical-subtext">
            <span>Codigos demo disponibles:</span>
            <button
              type="button"
              onClick={() => {
                setRxCode('RX-2026-NUBLE-8841');
                runVerification('RX-2026-NUBLE-8841');
              }}
              className="min-h-[44px] rounded-control border border-clinical-border bg-clinical-bg px-3 font-mono font-semibold text-clinical-text hover:bg-clinical-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent"
            >
              RX-2026-NUBLE-8841 (ACTIVE)
            </button>
            <button
              type="button"
              onClick={() => {
                setRxCode('RX-2026-NUBLE-7710');
                runVerification('RX-2026-NUBLE-7710');
              }}
              className="min-h-[44px] rounded-control border border-clinical-border bg-clinical-bg px-3 font-mono font-semibold text-clinical-text hover:bg-clinical-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent"
            >
              RX-2026-NUBLE-7710 (DISPENSED)
            </button>
          </div>
        </form>

        {errorMessage && (
          <div
            role="alert"
            aria-live="polite"
            className="mt-5 flex items-start gap-2.5 rounded-control border border-clinical-danger/40 bg-clinical-danger-bg p-4 text-sm text-clinical-danger"
          >
            <WarningCircle size={20} weight="bold" className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        {successMessage && (
          <div
            role="status"
            aria-live="polite"
            className="mt-5 flex items-start gap-2.5 rounded-control border border-clinical-primary/40 bg-teal-50 p-4 text-sm font-medium text-clinical-primary"
          >
            <CheckCircle size={20} weight="bold" className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{successMessage}</span>
          </div>
        )}

        {prescription && (
          <article className="mt-6 rounded-card border border-clinical-border bg-clinical-bg p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-clinical-border pb-4">
              <div>
                <p className="font-mono text-xs font-bold text-clinical-subtext">
                  RECETA ELECTRONICA HL7 FHIR R4
                </p>
                <h2 className="mt-1 font-mono text-xl font-bold text-clinical-text">
                  {prescription.id}
                </h2>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-control border px-3 py-1.5 font-mono text-xs font-bold ${
                  STATUS_BADGE[prescription.status].classes
                }`}
              >
                <SealCheck size={16} weight="bold" aria-hidden="true" />
                {STATUS_BADGE[prescription.status].label}
              </span>
            </div>

            <dl className="mt-5 grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
              <div className="sm:col-span-2 space-y-4">
                <div>
                  <dt className="text-xs font-semibold uppercase text-clinical-subtext">
                    Medicamento prescrito (DCI)
                  </dt>
                  <dd className="mt-1 text-base font-bold text-clinical-text">
                    {prescription.medication_name}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase text-clinical-subtext">
                    Posologia e indicaciones
                  </dt>
                  <dd className="mt-1 text-clinical-text">{prescription.dosage_instructions}</dd>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs font-semibold uppercase text-clinical-subtext">
                      Facultativo suscriptor
                    </dt>
                    <dd className="mt-1 font-semibold text-clinical-text">
                      {prescription.prescriber_name} ({prescription.prescriber_rnpi})
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold uppercase text-clinical-subtext">
                      Vigencia limite
                    </dt>
                    <dd className="mt-1 inline-flex items-center gap-1.5 font-mono font-semibold tabular-nums text-clinical-text">
                      <Clock size={16} weight="bold" aria-hidden="true" />
                      {prescription.valid_until}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold uppercase text-clinical-subtext">
                      Certificado X.509 HSM (FEA)
                    </dt>
                    <dd className="mt-1 font-mono text-xs text-clinical-text">
                      {prescription.fea_cert_serial}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold uppercase text-clinical-subtext">
                      Sobre digital PKCS#7
                    </dt>
                    <dd className="mt-1 truncate font-mono text-xs text-clinical-subtext">
                      {prescription.fea_signature_b64}
                    </dd>
                  </div>
                </div>
              </div>

              {/* Código QR ISO/IEC 18004 Real Escaneable */}
              <div className="flex flex-col items-center justify-center rounded-control border border-slate-200 bg-white p-4 text-center">
                <PrescriptionQrSvg
                  value={
                    prescription.validation_qr_url ||
                    `https://medicapp.iachi.cl/farmacia/validar?id=${encodeURIComponent(
                      prescription.id
                    )}`
                  }
                  sizePx={148}
                />
                <p className="mt-2 font-mono text-[11px] font-bold text-slate-800">
                  QR ISO/IEC 18004 Verificable
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Escaneable con cámara móvil
                </p>
              </div>
            </dl>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-clinical-border pt-4">
              <p className="text-xs text-clinical-subtext">
                Paciente titular (iniciales por minimizacion Ley 21.719):{' '}
                <strong className="font-mono text-clinical-text">
                  {prescription.patient_initials}
                </strong>
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowPrintModal(true)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-control border border-clinical-border bg-white px-4 text-sm font-semibold text-clinical-text hover:bg-slate-50"
                >
                  <Printer size={18} weight="bold" aria-hidden="true" />
                  Receta Oficial PDF (D.S. 58)
                </button>

                {prescription.status === 'ACTIVE' ? (
                  <button
                    type="button"
                    onClick={handleDispense}
                    disabled={dispensing}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-control bg-clinical-accent px-5 text-sm font-semibold text-white hover:bg-clinical-accent-hover disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent"
                  >
                    {dispensing ? 'Registrando despacho...' : 'Registrar dispensacion unica'}
                  </button>
                ) : (
                  <span className="text-xs font-semibold text-clinical-subtext">
                    Esta receta no admite nuevas dispensaciones.
                  </span>
                )}
              </div>
            </div>
          </article>
        )}

        {showPrintModal && prescription && (
          <PrintablePrescriptionModal
            prescription={prescription}
            onClose={() => setShowPrintModal(false)}
          />
        )}
      </section>
    </div>
  );
}
