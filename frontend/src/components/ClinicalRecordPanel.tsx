'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle,
  FileLock,
  LockKey,
  Prescription,
  QrCode,
  SealCheck,
  ShieldCheck,
  Stethoscope,
  WarningCircle,
} from '@phosphor-icons/react';
import {
  ClinicalRecordResponse,
  PrescriptionRecord,
  medicAppApi,
} from '@/lib/api';

interface ClinicalRecordPanelProps {
  appointmentId: string;
  patientId?: string;
  onRecordSealed?: (record: ClinicalRecordResponse) => void;
  onPrescriptionIssued?: (prescription: PrescriptionRecord) => void;
}

const COMMON_CIE10 = [
  { code: 'I10', label: 'I10 - Hipertensión esencial primaria', category: 'Cardiovascular' },
  { code: 'J06.9', label: 'J06.9 - Infección respiratoria aguda no especificada', category: 'Respiratorio' },
  { code: 'E11.9', label: 'E11.9 - Diabetes mellitus tipo 2 sin mención de complicación', category: 'Metabólico' },
  { code: 'L20.9', label: 'L20.9 - Dermatitis atópica, no especificada', category: 'Dermatología' },
  { code: 'F41.9', label: 'F41.9 - Trastorno de ansiedad no especificado', category: 'Salud Mental' },
  { code: 'M54.5', label: 'M54.5 - Lumbago no especificado', category: 'Osteomuscular' },
];

export function ClinicalRecordPanel({
  appointmentId,
  patientId,
  onRecordSealed,
  onPrescriptionIssued,
}: ClinicalRecordPanelProps) {
  const [activeTab, setActiveTab] = useState<'record' | 'prescription'>('record');

  // Ficha clínica
  const [anamnesis, setAnamnesis] = useState('');
  const [physicalExam, setPhysicalExam] = useState('');
  const [cie10Code, setCie10Code] = useState('I10');
  const [indications, setIndications] = useState('');
  const [sealing, setSealing] = useState(false);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [sealedRecord, setSealedRecord] = useState<ClinicalRecordResponse | null>(null);

  // Receta electrónica
  const [medicationName, setMedicationName] = useState('');
  const [dciCode, setDciCode] = useState('DCI-N02BE01');
  const [dosageInstructions, setDosageInstructions] = useState('');
  const [validDays, setValidDays] = useState(30);
  const [feaPin, setFeaPin] = useState('');
  const [issuingRx, setIssuingRx] = useState(false);
  const [rxError, setRxError] = useState<string | null>(null);
  const [issuedRx, setIssuedRx] = useState<PrescriptionRecord | null>(null);

  async function handleSealRecord(event: React.FormEvent) {
    event.preventDefault();
    if (sealing) return;
    setRecordError(null);

    if (anamnesis.trim().length < 10) {
      setRecordError('Ingrese una anamnesis clínica de al menos 10 caracteres.');
      return;
    }
    if (!/^[A-Za-z][0-9]{2}(\.[0-9A-Za-z]{1,2})?$/.test(cie10Code.trim())) {
      setRecordError('Ingrese un código CIE-10 válido (ejemplo: I10 o J06.9).');
      return;
    }
    if (indications.trim().length < 5) {
      setRecordError('Ingrese indicaciones clínicas para el paciente.');
      return;
    }

    setSealing(true);
    try {
      const result = await medicAppApi.sealClinicalRecord({
        appointment_id: appointmentId,
        patient_id: patientId,
        anamnesis: anamnesis.trim(),
        physical_exam: physicalExam.trim(),
        cie10_code: cie10Code.trim().toUpperCase(),
        indications: indications.trim(),
      });
      setSealedRecord(result);
      onRecordSealed?.(result);
      setActiveTab('prescription');
    } catch (err) {
      setRecordError(
        err instanceof Error ? err.message : 'No fue posible sellar la ficha clínica.'
      );
    } finally {
      setSealing(false);
    }
  }

  async function handleIssuePrescription(event: React.FormEvent) {
    event.preventDefault();
    if (!sealedRecord || issuingRx) return;
    setRxError(null);

    if (medicationName.trim().length < 4) {
      setRxError('Especifique el principio activo en Denominación Común Internacional (DCI).');
      return;
    }
    if (dosageInstructions.trim().length < 6) {
      setRxError('Ingrese la posología completa del medicamento.');
      return;
    }
    if (!/^[0-9]{6}$/.test(feaPin.trim())) {
      setRxError('Ingrese el código PIN/OTP de 6 dígitos de su Firma Electrónica Avanzada.');
      return;
    }

    setIssuingRx(true);
    try {
      const rx = await medicAppApi.createPrescription({
        record_id: sealedRecord.id,
        medication_name: medicationName.trim(),
        dci_code: dciCode.trim().toUpperCase() || 'DCI-MINSAL',
        dosage_instructions: dosageInstructions.trim(),
        fea_pin_otp: feaPin.trim(),
        valid_days: validDays,
      });
      setIssuedRx(rx);
      onPrescriptionIssued?.(rx);
      setFeaPin('');
    } catch (err) {
      setRxError(
        err instanceof Error ? err.message : 'No fue posible emitir la receta electrónica.'
      );
    } finally {
      setIssuingRx(false);
    }
  }

  return (
    <section
      aria-labelledby="titulo-panel-clinico"
      className="flex flex-col rounded-card border border-slate-200 bg-white shadow-clinical-sm overflow-hidden"
    >
      {/* Cabecera del Panel con Indicador de WORM D.S. 41 */}
      <div className="border-b border-slate-200 bg-slate-50/80 p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-control bg-teal-100 text-medical-teal">
              <FileLock size={18} weight="bold" />
            </span>
            <div>
              <h2 id="titulo-panel-clinico" className="text-sm font-bold text-slate-900">
                Ficha Clínica y Receta Electrónica
              </h2>
              <p className="text-[10px] text-slate-500 font-mono">
                Sala: {appointmentId} · Resguardo Legal 15 Años (D.S. 41)
              </p>
            </div>
          </div>
          <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
            MINSAL / DEIS
          </span>
        </div>

        {/* Tabs Ergonómicos */}
        <div className="mt-3 flex rounded-control bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('record')}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-control py-1.5 text-xs font-bold transition-all ${
              activeTab === 'record'
                ? 'bg-white text-medical-teal shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Stethoscope size={14} weight="bold" />
            <span>1. Ficha Médica</span>
            {sealedRecord && <CheckCircle size={14} weight="fill" className="text-emerald-600" />}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('prescription')}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-control py-1.5 text-xs font-bold transition-all ${
              activeTab === 'prescription'
                ? 'bg-white text-medical-teal shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Prescription size={14} weight="bold" />
            <span>2. Receta Electrónica FEA</span>
            {issuedRx && <CheckCircle size={14} weight="fill" className="text-emerald-600" />}
          </button>
        </div>
      </div>

      <div className="p-4">
        {/* ===================== TAB 1: FICHA CLÍNICA ===================== */}
        {activeTab === 'record' && (
          <div>
            {recordError && (
              <div
                role="alert"
                aria-live="polite"
                className="mb-4 flex items-start gap-2 rounded-control border border-red-200 bg-red-50 p-3 text-xs text-red-800"
              >
                <WarningCircle size={16} weight="bold" className="mt-0.5 shrink-0 text-red-600" />
                <span>{recordError}</span>
              </div>
            )}

            {!sealedRecord ? (
              <form onSubmit={handleSealRecord} className="space-y-3.5" noValidate>
                <div className="flex flex-col gap-1">
                  <label htmlFor="ficha-anamnesis" className="text-xs font-bold text-slate-700">
                    Anamnesis Próxima y Remota (Relato Clínico)
                  </label>
                  <textarea
                    id="ficha-anamnesis"
                    rows={3}
                    required
                    value={anamnesis}
                    onChange={(e) => setAnamnesis(e.target.value)}
                    placeholder="Paciente refiere cefalea de 4 días de evolución, sin signos meníngeos..."
                    className="rounded-control border border-slate-300 p-2.5 text-xs text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="ficha-examen" className="text-xs font-bold text-slate-700">
                    Examen Físico / Visual Teledirigido
                  </label>
                  <textarea
                    id="ficha-examen"
                    rows={2}
                    value={physicalExam}
                    onChange={(e) => setPhysicalExam(e.target.value)}
                    placeholder="Paciente lúcido, orientado, marcha estable observable en video..."
                    className="rounded-control border border-slate-300 p-2.5 text-xs text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue"
                  />
                </div>

                {/* Selector CIE-10 DEIS con Preset Rápido */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <label htmlFor="ficha-cie10-preset" className="text-xs font-bold text-slate-700">
                      Preset Rápido CIE-10 (DEIS)
                    </label>
                    <select
                      id="ficha-cie10-preset"
                      value={cie10Code}
                      onChange={(e) => setCie10Code(e.target.value)}
                      className="min-h-[38px] rounded-control border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue"
                    >
                      {COMMON_CIE10.map((item) => (
                        <option key={item.code} value={item.code}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="ficha-cie10" className="text-xs font-bold text-slate-700">
                      Código DEIS Confirmado
                    </label>
                    <input
                      id="ficha-cie10"
                      type="text"
                      required
                      value={cie10Code}
                      onChange={(e) => setCie10Code(e.target.value)}
                      className="min-h-[38px] rounded-control border border-slate-300 bg-slate-50 px-3 font-mono text-xs uppercase font-bold text-slate-900"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="ficha-indicaciones" className="text-xs font-bold text-slate-700">
                    Indicaciones Clínicas y Tratamiento
                  </label>
                  <textarea
                    id="ficha-indicaciones"
                    rows={2}
                    required
                    value={indications}
                    onChange={(e) => setIndications(e.target.value)}
                    placeholder="Reposo relativo por 48 horas, hidratación abundante y control SOS..."
                    className="rounded-control border border-slate-300 p-2.5 text-xs text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue"
                  />
                </div>

                <button
                  type="submit"
                  disabled={sealing}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-control bg-medical-teal px-4 text-xs font-bold text-white shadow-sm hover:bg-teal-700 transition-colors disabled:opacity-50"
                >
                  <ShieldCheck size={18} weight="bold" />
                  <span>{sealing ? 'Sellando Ficha con Hash SHA-256...' : 'Sellar Ficha Clínica Inmutable (D.S. 41)'}</span>
                </button>
              </form>
            ) : (
              /* Ficha Sellada */
              <div className="space-y-3">
                <div className="rounded-control border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs">
                  <div className="flex items-center gap-2 text-emerald-800 font-bold">
                    <CheckCircle size={18} weight="bold" />
                    <span>Ficha Médica Sellada e Inmutable (D.S. 41)</span>
                  </div>
                  <p className="mt-1 text-slate-600 text-[11px]">
                    El registro clínico ha quedado congelado bajo cifrado AES-256-GCM y retención obligatoria de 15 años.
                  </p>
                  <dl className="mt-3 space-y-1 font-mono text-[10px] text-slate-600">
                    <div>
                      <dt className="inline font-bold">CIE-10: </dt>
                      <dd className="inline">{sealedRecord.cie10_code}</dd>
                    </div>
                    <div className="break-all">
                      <dt className="inline font-bold">SHA-256: </dt>
                      <dd className="inline">{sealedRecord.record_hash}</dd>
                    </div>
                    <div className="break-all">
                      <dt className="inline font-bold">Object Lock Key: </dt>
                      <dd className="inline">{sealedRecord.worm_object_key}</dd>
                    </div>
                  </dl>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('prescription')}
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-control bg-medical-blue px-4 text-xs font-bold text-white hover:bg-sky-600 transition-colors"
                >
                  <Prescription size={16} weight="bold" />
                  <span>Proceder a Emitir Receta Médica FEA</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* ===================== TAB 2: RECETA MÉDICA FEA ===================== */}
        {activeTab === 'prescription' && (
          <div>
            {!sealedRecord ? (
              <div className="rounded-control border border-amber-200 bg-amber-50 p-4 text-center text-xs text-amber-900">
                <p className="font-bold">Requiere Ficha Sellada Previamente</p>
                <p className="mt-1 text-slate-600">
                  Por normativa sanitaria (Ley 20.584), no es posible emitir una receta médica sin haber completado y sellado la ficha clínica del paciente.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('record')}
                  className="mt-3 inline-flex items-center gap-1.5 rounded bg-medical-teal px-3 py-1.5 text-xs font-bold text-white"
                >
                  <Stethoscope size={14} />
                  <span>Ir a Ficha Clínica</span>
                </button>
              </div>
            ) : (
              <div>
                {rxError && (
                  <div
                    role="alert"
                    aria-live="polite"
                    className="mb-4 flex items-start gap-2 rounded-control border border-red-200 bg-red-50 p-3 text-xs text-red-800"
                  >
                    <WarningCircle size={16} weight="bold" className="mt-0.5 shrink-0 text-red-600" />
                    <span>{rxError}</span>
                  </div>
                )}

                {!issuedRx ? (
                  <form onSubmit={handleIssuePrescription} className="space-y-3.5" noValidate>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <div className="flex flex-col gap-1 sm:col-span-2">
                        <label htmlFor="rx-dci" className="text-xs font-bold text-slate-700">
                          Medicamento en Denominación Común Internacional (DCI)
                        </label>
                        <input
                          id="rx-dci"
                          type="text"
                          required
                          value={medicationName}
                          onChange={(e) => setMedicationName(e.target.value)}
                          placeholder="Ej. Paracetamol 500 mg o Losartán Potásico 50 mg..."
                          className="min-h-[38px] rounded-control border border-slate-300 px-3 text-xs text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label htmlFor="rx-dci-code" className="text-xs font-bold text-slate-700">
                          Código DCI / ATC
                        </label>
                        <input
                          id="rx-dci-code"
                          type="text"
                          required
                          value={dciCode}
                          onChange={(e) => setDciCode(e.target.value)}
                          placeholder="DCI-N02BE01"
                          className="min-h-[38px] rounded-control border border-slate-300 bg-slate-50 px-2.5 font-mono text-xs uppercase text-slate-900"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-1">
                      <label htmlFor="rx-posologia" className="text-xs font-bold text-slate-700">
                        Posología y Duración del Tratamiento
                      </label>
                      <textarea
                        id="rx-posologia"
                        rows={2}
                        required
                        value={dosageInstructions}
                        onChange={(e) => setDosageInstructions(e.target.value)}
                        placeholder="1 comprimido cada 8 horas vía oral por 7 días..."
                        className="rounded-control border border-slate-300 p-2.5 text-xs text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="flex flex-col gap-1">
                        <label htmlFor="rx-vigencia" className="text-xs font-bold text-slate-700">
                          Vigencia (días)
                        </label>
                        <input
                          id="rx-vigencia"
                          type="number"
                          min={1}
                          max={180}
                          value={validDays}
                          onChange={(e) => setValidDays(Number(e.target.value))}
                          className="min-h-[38px] rounded-control border border-slate-300 px-3 font-mono text-xs text-slate-900"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label htmlFor="rx-pin" className="text-xs font-bold text-slate-700">
                          PIN HSM FEA (6 Dígitos)
                        </label>
                        <input
                          id="rx-pin"
                          type="password"
                          inputMode="numeric"
                          maxLength={6}
                          required
                          value={feaPin}
                          onChange={(e) => setFeaPin(e.target.value.replace(/\D/g, ''))}
                          placeholder="123456"
                          className="min-h-[38px] rounded-control border border-slate-300 px-3 font-mono text-xs tracking-widest text-slate-900"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={issuingRx}
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-control bg-medical-blue px-4 text-xs font-bold text-white shadow-sm hover:bg-sky-600 transition-colors disabled:opacity-50"
                    >
                      <Prescription size={18} weight="bold" />
                      <span>{issuingRx ? 'Firmando en HSM PKCS#7...' : 'Firmar y Emitir Receta FEA (Ley 19.799)'}</span>
                    </button>
                  </form>
                ) : (
                  /* Receta Emitida con QR Interactivo */
                  <div className="space-y-4">
                    <div className="rounded-control border border-teal-200 bg-teal-50/70 p-4 text-center">
                      <div className="flex items-center justify-center gap-2 text-medical-teal font-bold text-sm">
                        <SealCheck size={20} weight="bold" />
                        <span>Receta Médica Electrónica Emitida</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        Firmada con Firma Electrónica Avanzada (FEA Ley 19.799) y disponible para dispensación en farmacias de Chile.
                      </p>

                      {/* Simulación visual de QR Hospitalario */}
                      <div className="mt-4 inline-flex flex-col items-center justify-center rounded-control border border-slate-300 bg-white p-3 shadow-xs">
                        <QrCode size={96} weight="bold" className="text-slate-900" />
                        <span className="mt-1 font-mono text-[10px] font-bold text-slate-500">
                          ID: {issuedRx.id}
                        </span>
                      </div>

                      <dl className="mt-4 space-y-1 text-left font-mono text-[11px] text-slate-700 bg-white/80 p-2.5 rounded border border-teal-100">
                        <div>
                          <dt className="inline font-bold">Medicamento: </dt>
                          <dd className="inline">{medicationName}</dd>
                        </div>
                        <div>
                          <dt className="inline font-bold">Certificado FEA: </dt>
                          <dd className="inline">{issuedRx.fea_cert_serial}</dd>
                        </div>
                        <div>
                          <dt className="inline font-bold">Validez: </dt>
                          <dd className="inline">{issuedRx.valid_until}</dd>
                        </div>
                      </dl>

                      <div className="mt-4 flex justify-center">
                        <Link
                          href={`/farmacia/validar?id=${encodeURIComponent(issuedRx.id)}`}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-control bg-medical-teal px-4 text-xs font-bold text-white hover:bg-teal-700"
                        >
                          <QrCode size={16} weight="bold" />
                          <span>Abrir Verificación Farmacéutica</span>
                        </Link>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
