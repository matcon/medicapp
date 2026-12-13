'use client';

import { Printer, SealCheck, X } from '@phosphor-icons/react';
import { PrescriptionRecord } from '@/lib/api';
import { PrescriptionQrSvg } from './PrescriptionQrSvg';

export function PrintablePrescriptionModal({
  prescription,
  onClose,
}: {
  prescription: PrescriptionRecord;
  onClose: () => void;
}) {
  const qrUrl =
    prescription.validation_qr_url ||
    `https://medicapp.iachi.cl/farmacia/validar?id=${encodeURIComponent(prescription.id)}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Receta Médica Electrónica Oficial Imprimible"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs print:static print:bg-white print:p-0"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-card border border-slate-200 bg-white p-7 shadow-xl print:max-h-none print:border-0 print:shadow-none">
        {/* Barra superior (oculta al imprimir) */}
        <div className="mb-5 flex items-center justify-between border-b border-slate-200 pb-3 print:hidden">
          <span className="text-xs font-bold uppercase tracking-wider text-clinical-primary">
            Formato Oficial Receta Electrónica · D.S. N° 58/2020 MINSAL
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-control bg-clinical-primary px-3.5 text-xs font-bold text-white hover:bg-clinical-primary-hover"
            >
              <Printer size={16} weight="bold" />
              Imprimir / Guardar PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar vista de impresión"
              className="inline-flex h-9 w-9 items-center justify-center rounded-control border border-slate-200 text-slate-600 hover:bg-slate-100"
            >
              <X size={18} weight="bold" />
            </button>
          </div>
        </div>

        {/* Documento Clínico Imprimible */}
        <div className="space-y-5 text-slate-900">
          <div className="flex items-start justify-between border-b-2 border-teal-700 pb-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-teal-800">
                República de Chile · Ministerio de Salud (D.S. N° 58/2020)
              </p>
              <h2 className="mt-1 text-xl font-extrabold text-slate-900">
                RECETA MÉDICA ELECTRÓNICA (HL7 FHIR R4)
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Innovación Asistencial y Clínica de Chile SpA (IACHI SpA · Empresa en proceso de conformación) ·
                Chillán, Región de Ñuble
              </p>
            </div>
            <div className="text-right font-mono text-xs">
              <p className="font-bold text-slate-900">FOLIO: {prescription.id}</p>
              <p className="text-slate-600">ESTADO: {prescription.status}</p>
              <p className="text-slate-600">VIGENTE HASTA: {prescription.valid_until}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 rounded-control border border-slate-200 bg-slate-50 p-4 text-xs">
            <div>
              <p className="font-bold uppercase text-slate-500">Paciente Titular</p>
              <p className="mt-1 font-mono text-sm font-bold text-slate-900">
                {prescription.patient_initials} (Minimización Ley 21.719)
              </p>
            </div>
            <div>
              <p className="font-bold uppercase text-slate-500">Facultativo Prescriptor (RNPI)</p>
              <p className="mt-1 text-sm font-bold text-slate-900">
                {prescription.prescriber_name}
              </p>
              <p className="font-mono text-slate-600">{prescription.prescriber_rnpi}</p>
            </div>
          </div>

          <div className="rounded-control border-2 border-slate-300 p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-teal-800">
              Rp. — Prescripción en Denominación Común Internacional (DCI)
            </p>
            <p className="mt-2 text-lg font-extrabold text-slate-900">
              {prescription.medication_name}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-slate-800">
              <strong>Posología e Indicaciones:</strong> {prescription.dosage_instructions}
            </p>
          </div>

          {/* Bloque Criptográfico FEA + QR Real Escaneable */}
          <div className="flex flex-col items-center justify-between gap-5 rounded-control border border-teal-200 bg-teal-50/40 p-4 sm:flex-row">
            <div className="space-y-1.5 text-xs">
              <p className="inline-flex items-center gap-1.5 font-bold text-teal-900">
                <SealCheck size={16} weight="bold" />
                Firmado con Firma Electrónica Avanzada (Ley N° 19.799 · HSM e-certchile)
              </p>
              <p className="font-mono text-[11px] text-slate-700">
                <strong>Certificado X.509:</strong> {prescription.fea_cert_serial}
              </p>
              <p className="max-w-md break-all font-mono text-[10px] text-slate-600">
                <strong>Sobre PKCS#7:</strong> {prescription.fea_signature_b64}
              </p>
              <p className="text-[11px] text-slate-600">
                Escanee el código QR en cualquier farmacia de Chile para verificar autenticidad y
                registrar dispensación única (anti-reutilización).
              </p>
            </div>
            <div className="shrink-0 text-center">
              <PrescriptionQrSvg value={qrUrl} sizePx={136} />
              <p className="mt-1 font-mono text-[10px] font-bold text-slate-700">
                {prescription.id}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
