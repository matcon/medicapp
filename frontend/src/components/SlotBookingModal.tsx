'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  CheckCircle,
  Clock,
  CreditCard,
  CurrencyDollar,
  Eraser,
  LockSimple,
  PencilSimpleLine,
  SealCheck,
  ShieldCheck,
  Stethoscope,
  User,
  VideoCamera,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import {
  ApiError,
  DoctorProfile,
  DoctorSlot,
  SlotLockResponse,
  medicAppApi,
} from '@/lib/api';
import { formatRut, normalizeRutForApi, validateRut } from '@/lib/rut';
import { useAuth } from '@/context/AuthContext';

interface SlotBookingModalProps {
  doctor: DoctorProfile;
  initialSlot: DoctorSlot;
  onClose: () => void;
}

type FonasaTramo = 'A' | 'B' | 'C' | 'D' | 'ISAPRE';

function formatSlotTime(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleTimeString('es-CL', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function formatClp(amount: number): string {
  return new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
    maximumFractionDigits: 0,
  }).format(amount);
}

function calculateCopayAmount(basePrice: number, tramo: FonasaTramo): { amount: number; label: string } {
  switch (tramo) {
    case 'A':
      return { amount: 0, label: '100% Gratuidad Universal ($0 copago)' };
    case 'B':
      return { amount: 0, label: '100% Gratuidad en Red Pública MAI ($0 copago)' };
    case 'C':
      return { amount: Math.round(basePrice * 0.1), label: '10% Copago Bonificado Fonasa C' };
    case 'D':
      return { amount: Math.round(basePrice * 0.2), label: '20% Copago Bonificado Fonasa D' };
    case 'ISAPRE':
    default:
      return { amount: basePrice, label: 'Arancel Convenio Isapre / Prestador Particular' };
  }
}

export function SlotBookingModal({
  doctor,
  initialSlot,
  onClose,
}: SlotBookingModalProps) {
  const { user, isAuthenticated, isPatient, isDoctor, loginAsDemoPatient, logout } =
    useAuth();

  // Stepper de 4 pasos
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [slots, setSlots] = useState<DoctorSlot[]>(doctor.next_slots);
  const [selectedSlot, setSelectedSlot] = useState<DoctorSlot>(() => {
    if (initialSlot.available !== false && !initialSlot.simulate_conflict) {
      return initialSlot;
    }
    const firstFree = doctor.next_slots.find(
      (s) => s.available !== false && !s.simulate_conflict
    );
    return firstFree || initialSlot;
  });

  const [patientRut, setPatientRut] = useState<string>(user?.rut || '');
  const [patientEmail, setPatientEmail] = useState<string>(user?.email || '');
  const [modality, setModality] = useState<'TELEMEDICINE' | 'IN_PERSON'>(
    doctor.telemedicine_enabled ? 'TELEMEDICINE' : 'IN_PERSON'
  );
  const [previsionTramo, setPrevisionTramo] = useState<FonasaTramo>('B');

  // Consentimiento y firma digital HTML5 (Ley 19.799)
  const [consentAccepted, setConsentAccepted] = useState<boolean>(true);
  const [hasSignature, setHasSignature] = useState<boolean>(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawingRef = useRef<boolean>(false);

  // Estados de bloqueo y transacción
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [conflictDetected, setConflictDetected] = useState<boolean>(false);
  const [lockData, setLockData] = useState<SlotLockResponse | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(600); // 10 min = 600 seg

  const dialogRef = useRef<HTMLDivElement>(null);
  const basePrice = doctor.copay_amount || 25000;
  const copayCalculation = calculateCopayAmount(basePrice, previsionTramo);

  // Cargar slots frescos del médico y sincronizar en tiempo real
  useEffect(() => {
    if (!doctor.id) return;
    let active = true;

    function refresh() {
      medicAppApi.getDoctorSlots(doctor.id).then((freshSlots) => {
        if (!active || !freshSlots || freshSlots.length === 0) return;
        setSlots(freshSlots);
        setSelectedSlot((current) => {
          const found = freshSlots.find((s) => s.slot_start === current.slot_start);
          if (!found || found.available === false) {
            const firstFree = freshSlots.find((s) => s.available !== false);
            return firstFree || current;
          }
          return current;
        });
      });
    }

    refresh();
    const interval = setInterval(() => {
      if (step === 1 && typeof document !== 'undefined' && document.visibilityState === 'visible') {
        refresh();
      }
    }, 3500);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [doctor.id, step]);

  // Sincronizar datos de usuario
  useEffect(() => {
    if (user && isPatient) {
      setPatientRut(user.rut);
      setPatientEmail(user.email);
    }
  }, [user, isPatient]);

  // Cierre con escape
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    dialogRef.current?.focus();
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Countdown timer para paso 4 (Lock Redis)
  useEffect(() => {
    if (step !== 4 || !lockData) return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [step, lockData]);

  // Manejo de canvas de firma (HTML5)
  const clearSignature = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasSignature(false);
  }, []);

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    isDrawingRef.current = true;
    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0284c7'; // Azul médico
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    ctx.lineTo(x, y);
    ctx.stroke();
    setHasSignature(true);
  };

  const stopDrawing = () => {
    isDrawingRef.current = false;
  };

  // Inicializar canvas al llegar al paso 3
  useEffect(() => {
    if (step === 3 && canvasRef.current) {
      const canvas = canvasRef.current;
      canvas.width = canvas.offsetWidth;
      canvas.height = 140;
    }
  }, [step]);

  // Transición Paso 1 -> Paso 2
  function handleGoToStep2() {
    setErrorMessage(null);
    if (!isAuthenticated || !isPatient) {
      setErrorMessage('Debe identificarse como Paciente para continuar con el agendamiento.');
      return;
    }
    if (!validateRut(patientRut)) {
      setErrorMessage('Ingrese un RUT chileno válido para vincular su ficha médica (Módulo 11).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(patientEmail.trim())) {
      setErrorMessage('Ingrese un correo electrónico válido para recibir su confirmación y enlace.');
      return;
    }
    setStep(2);
  }

  // Transición Paso 2 -> Paso 3
  function handleGoToStep3() {
    setErrorMessage(null);
    setStep(3);
  }

  // Ejecución de Bloqueo Atómico (Paso 3 -> Paso 4)
  async function handleAcquireLock() {
    if (isSubmitting) return;
    setErrorMessage(null);
    setConflictDetected(false);

    if (!consentAccepted) {
      setErrorMessage('Debe marcar la casilla de aceptación del consentimiento informado para continuar.');
      return;
    }

    if (!hasSignature) {
      setErrorMessage('Por favor estampe su firma digital manuscrita en el recuadro inferior (Ley 19.799).');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await medicAppApi.lockSlot(
        {
          provider_id: doctor.id,
          slot_start: selectedSlot.slot_start,
          slot_end: selectedSlot.slot_end,
          patient_rut: normalizeRutForApi(patientRut),
          patient_email: patientEmail.trim(),
          modality,
          copay_amount: copayCalculation.amount,
        },
        { simulateConflict: selectedSlot.simulate_conflict }
      );
      setLockData(response);
      setSecondsLeft(response.ttl_seconds || 600);
      setStep(4);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        logout();
        setErrorMessage(
          'Su sesión ha expirado. Inicie sesión nuevamente o utilice el Acceso Rápido Demo para continuar.'
        );
      } else if (err instanceof ApiError && err.status === 409) {
        setConflictDetected(true);
        const conflictingStart = selectedSlot.slot_start;
        setSlots((prev) =>
          prev.map((s) =>
            s.slot_start === conflictingStart
              ? { ...s, available: false, simulate_conflict: false }
              : s
          )
        );
        const nextFree = slots.find(
          (s) =>
            s.slot_start !== conflictingStart &&
            s.available !== false &&
            !s.simulate_conflict
        );
        if (nextFree) setSelectedSlot(nextFree);

        setErrorMessage(
          `Este horario de las ${formatSlotTime(conflictingStart)} acaba de ser tomado por otro paciente (Disponibilidad en tiempo real - HTTP 409). Hemos actualizado la lista de cupos.`
        );
        setStep(1);
      } else if (err instanceof Error) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('No fue posible reservar el horario. Intente nuevamente.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  // Confirmación de pago / Simulación Webpay
  async function handleConfirmPayment() {
    if (secondsLeft === 0) {
      setErrorMessage('El bloqueo temporal de 10 minutos expiró. Seleccione un nuevo bloque.');
      setStep(1);
      return;
    }
    if (!lockData?.appointment_id) {
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const confirmed = await medicAppApi.confirmDemoPayment(lockData.appointment_id);
      setLockData((prev) =>
        prev
          ? {
              ...prev,
              webrtc_room_token: confirmed.webrtc_room_token || prev.webrtc_room_token,
              status: 'CONFIRMED',
            }
          : prev
      );
    } catch (err) {
      console.warn('Fallback en confirmación de pago:', err);
    } finally {
      setIsSubmitting(false);
    }
  }

  const minutesDisplay = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secondsDisplay = String(secondsLeft % 60).padStart(2, '0');
  const lockProgressPct = Math.max(0, Math.min(100, (secondsLeft / 600) * 100));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-modal-reserva"
        tabIndex={-1}
        className="w-full max-w-2xl rounded-card border border-slate-200 bg-white p-6 shadow-clinical-lg focus:outline-none max-h-[92vh] overflow-y-auto"
      >
        {/* Cabecera del Modal */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-medical-teal mb-1">
              <SealCheck size={16} weight="bold" />
              <span>Reserva de Hora Médica</span>
            </div>
            <h2 id="titulo-modal-reserva" className="text-xl font-extrabold text-slate-900">
              Agendamiento con {doctor.full_name}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 font-medium">
              {doctor.specialty_name} · RNPI: {doctor.rnpi_registration} · {doctor.commune}, Ñuble
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana de reserva"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-control border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue"
          >
            <X size={20} weight="bold" aria-hidden="true" />
          </button>
        </div>

        {/* Stepper de 4 Pasos con Progress Bar Fluido */}
        <div className="mt-5">
          <div className="flex items-center justify-between text-xs font-bold text-slate-600 mb-2">
            <span className={step >= 1 ? 'text-medical-teal' : 'text-slate-400'}>1. Horario</span>
            <span className={step >= 2 ? 'text-medical-teal' : 'text-slate-400'}>2. Previsión</span>
            <span className={step >= 3 ? 'text-medical-teal' : 'text-slate-400'}>3. Consentimiento</span>
            <span className={step >= 4 ? 'text-medical-teal' : 'text-slate-400'}>4. Confirmación y Pago</span>
          </div>
          <div className="stepper-progress-track">
            <div
              className="stepper-progress-fill"
              style={{ width: `${(step / 4) * 100}%` }}
              role="progressbar"
              aria-valuenow={step}
              aria-valuemin={1}
              aria-valuemax={4}
            />
          </div>
        </div>

        {/* Alerta de Error o Conflicto */}
        {errorMessage && (
          <div
            role="alert"
            aria-live="polite"
            className="mt-4 flex items-start gap-3 rounded-control border border-red-200 bg-red-50 p-3.5 text-xs text-red-800"
          >
            <WarningCircle size={20} weight="bold" className="mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
            <div>
              <p className="font-bold">
                {conflictDetected ? 'Horario ya ocupado' : 'Aviso del sistema asistencial'}
              </p>
              <p className="mt-0.5 leading-relaxed">{errorMessage}</p>
            </div>
          </div>
        )}

        {/* ===================== PASO 1: DATOS Y HORARIO ===================== */}
        {step === 1 && (
          <div className="mt-5 space-y-4">
            {!isAuthenticated ? (
              <div className="rounded-control border border-slate-200 bg-slate-50/80 p-5 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-teal-100 text-medical-teal mb-3">
                  <LockSimple size={24} weight="bold" />
                </div>
                <h3 className="text-sm font-bold text-slate-900">
                  Identificación Obligatoria de Paciente
                </h3>
                <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
                  Por normativa clínica (Ley 20.584 y D.S. 41), el agendamiento requiere vincular un paciente autenticado a la ficha médica inmutable.
                </p>
                <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-center">
                  <Link
                    href="/login/paciente?redirect=/directorio"
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-control bg-medical-teal px-5 text-xs font-semibold text-white hover:bg-teal-700 transition-colors"
                  >
                    <User size={16} weight="bold" />
                    Ingresar con ClaveÚnica o RUT
                  </Link>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={async () => {
                      setIsSubmitting(true);
                      setErrorMessage(null);
                      try {
                        await loginAsDemoPatient();
                      } catch {
                        setErrorMessage('No fue posible ingresar con el paciente demo.');
                      } finally {
                        setIsSubmitting(false);
                      }
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-control border border-teal-300 bg-teal-50 px-4 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                  >
                    ⚡ Acceso Rápido Demo (Juan Pérez)
                  </button>
                </div>
              </div>
            ) : !isPatient ? (
              <div className="rounded-control border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
                <p className="font-bold">Sesión Profesional Activa ({isDoctor ? 'Médico RNPI' : 'Oficial DPO'})</p>
                <p className="mt-1">
                  Por normativa sanitaria, debe ingresar desde una cuenta de paciente para reservar horas de atención.
                </p>
                <button
                  type="button"
                  onClick={logout}
                  className="mt-3 rounded border border-amber-300 bg-white px-3 py-1 font-semibold text-amber-900"
                >
                  Cerrar sesión actual
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Paciente Verificado */}
                <div className="flex items-center justify-between rounded-control border border-teal-200 bg-teal-50/60 p-3 text-xs">
                  <div className="flex items-center gap-2 text-medical-teal">
                    <CheckCircle size={18} weight="bold" />
                    <span className="font-bold">
                      Paciente: {user?.first_name} {user?.last_name}
                    </span>
                  </div>
                  <span className="font-mono font-bold text-slate-800">{user?.rut}</span>
                </div>

                {/* Selección de Bloque Horario */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      Selecciona un Bloque Horario Disponible:
                    </label>
                    <span className="text-[11px] text-slate-500 font-mono">
                      Disponibilidad en tiempo real
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {slots.map((slot) => {
                      const isSelected = slot.slot_start === selectedSlot.slot_start;
                      const isAvailable = slot.available !== false && !slot.simulate_conflict;

                      return (
                        <button
                          key={slot.slot_start}
                          type="button"
                          disabled={!isAvailable}
                          onClick={() => {
                            if (!isAvailable) return;
                            setSelectedSlot(slot);
                            setConflictDetected(false);
                            setErrorMessage(null);
                          }}
                          className={`flex min-h-[50px] flex-col items-center justify-center rounded-control border px-2 py-1.5 text-xs font-mono font-semibold tabular-nums transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue ${
                            !isAvailable
                              ? 'border-slate-200 bg-slate-100 text-slate-400 line-through cursor-not-allowed opacity-60'
                              : isSelected
                              ? 'border-medical-teal bg-medical-teal text-white shadow-xs'
                              : 'border-slate-300 bg-white text-slate-800 hover:border-slate-400 hover:bg-slate-50 cursor-pointer'
                          }`}
                        >
                          <span>{formatSlotTime(slot.slot_start)}</span>
                          <span
                            className={`text-[9px] ${
                              !isAvailable
                                ? 'text-red-500 uppercase font-bold'
                                : isSelected
                                ? 'text-teal-100 font-bold'
                                : 'text-emerald-700'
                            }`}
                          >
                            {isAvailable ? 'Disponible' : 'Ocupado'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Modalidad de Atención */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="modal-modality" className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Modalidad de Consulta
                  </label>
                  <select
                    id="modal-modality"
                    value={modality}
                    onChange={(e) => setModality(e.target.value as 'TELEMEDICINE' | 'IN_PERSON')}
                    className="min-h-[44px] rounded-control border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue"
                  >
                    {doctor.telemedicine_enabled && (
                      <option value="TELEMEDICINE">Telemedicina por Videoconsulta (Ley 21.541)</option>
                    )}
                    <option value="IN_PERSON">Consulta Presencial en {doctor.commune}, Ñuble</option>
                  </select>
                </div>

                {/* Botón Siguiente */}
                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={handleGoToStep2}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-control bg-medical-teal px-6 text-sm font-semibold text-white shadow-sm hover:bg-teal-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue"
                  >
                    <span>Continuar a Previsión</span>
                    <ArrowRight size={18} weight="bold" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ===================== PASO 2: PREVISIÓN Y COPAGO ===================== */}
        {step === 2 && (
          <div className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                Selecciona tu Previsión de Salud:
              </label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {(['A', 'B', 'C', 'D', 'ISAPRE'] as FonasaTramo[]).map((tramo) => (
                  <button
                    key={tramo}
                    type="button"
                    onClick={() => setPrevisionTramo(tramo)}
                    className={`flex flex-col items-center justify-center rounded-control border p-3 text-center transition-all ${
                      previsionTramo === tramo
                        ? 'border-medical-teal bg-teal-50 text-medical-teal ring-2 ring-medical-teal font-bold shadow-xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <span className="text-sm font-bold">
                      {tramo === 'ISAPRE' ? 'Isapre' : `Tramo ${tramo}`}
                    </span>
                    <span className="text-[10px] text-slate-500 mt-0.5">
                      {tramo === 'A' || tramo === 'B'
                        ? '100% Gratis'
                        : tramo === 'C'
                        ? '10% Copago'
                        : tramo === 'D'
                        ? '20% Copago'
                        : 'Convenio'}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Desglose de Cálculo de Copago */}
            <div className="rounded-control border border-slate-200 bg-slate-50/80 p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>Arancel Prestador Médico:</span>
                <span className="font-mono font-semibold">{formatClp(basePrice)}</span>
              </div>
              <div className="flex items-center justify-between text-xs text-medical-teal font-semibold">
                <span>Bonificación Fonasa / Cobertura:</span>
                <span>{copayCalculation.label}</span>
              </div>
              <div className="border-t border-slate-200 pt-2 flex items-center justify-between text-sm font-bold text-slate-900">
                <span>Copago Final a Pagar:</span>
                <span className="font-mono text-lg text-medical-teal">
                  {formatClp(copayCalculation.amount)}
                </span>
              </div>
            </div>

            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control border border-slate-200 px-4 text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                <ArrowLeft size={16} weight="bold" />
                <span>Volver a horario</span>
              </button>
              <button
                type="button"
                onClick={handleGoToStep3}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-control bg-medical-teal px-6 text-sm font-semibold text-white shadow-sm hover:bg-teal-700 transition-colors"
              >
                <span>Ir a Consentimiento</span>
                <ArrowRight size={18} weight="bold" />
              </button>
            </div>
          </div>
        )}

        {/* ===================== PASO 3: CONSENTIMIENTO Y FIRMA DIGITAL ===================== */}
        {step === 3 && (
          <div className="mt-5 space-y-4">
            <div className="rounded-control border border-slate-200 bg-slate-50/60 p-4 text-xs text-slate-700 leading-relaxed space-y-2">
              <div className="flex items-center gap-2 text-medical-teal font-bold">
                <ShieldCheck size={18} weight="bold" />
                <span>Consentimiento Informado para Atención de Salud (Ley 20.584 y Ley 21.541)</span>
              </div>
              <p>
                Declaro libre e informadamente aceptar la atención médica telemática/presencial con{' '}
                <strong>{doctor.full_name}</strong>. Comprendo que la teleconsulta es privada y no se graba audio ni video, y autorizo el resguardo legal de mi ficha clínica por 15 años conforme al D.S. 41.
              </p>
            </div>

            <label
              htmlFor="check-consent"
              className="flex items-start gap-3 rounded-control border border-slate-200 bg-white p-3 cursor-pointer text-xs font-semibold text-slate-800"
            >
              <input
                id="check-consent"
                type="checkbox"
                checked={consentAccepted}
                onChange={(e) => setConsentAccepted(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-medical-teal focus:ring-medical-blue"
              />
              <span>Acepto íntegramente las condiciones de atención, telemedicina y custodia de ficha clínica.</span>
            </label>

            {/* Panel de Firma Manuscrita Digital (Canvas HTML5) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <PencilSimpleLine size={16} weight="bold" className="text-medical-teal" />
                  <span>Firma Digital Manuscrita del Paciente (Ley 19.799):</span>
                </label>
                {hasSignature && (
                  <button
                    type="button"
                    onClick={clearSignature}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 hover:text-red-700"
                  >
                    <Eraser size={14} />
                    <span>Borrar firma</span>
                  </button>
                )}
              </div>

              <div className="relative rounded-control border-2 border-dashed border-slate-300 bg-white">
                <canvas
                  ref={canvasRef}
                  onMouseDown={startDrawing}
                  onMouseMove={draw}
                  onMouseUp={stopDrawing}
                  onMouseLeave={stopDrawing}
                  onTouchStart={startDrawing}
                  onTouchMove={draw}
                  onTouchEnd={stopDrawing}
                  className="w-full h-[140px] touch-none cursor-crosshair rounded-control"
                  aria-label="Lienzo de firma manuscrita digital"
                />
                {!hasSignature && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-slate-400">
                    Firme aquí con su dedo o cursor del ratón
                  </div>
                )}
              </div>
              <p className="mt-1 text-[10px] text-slate-400 font-mono text-right">
                Firma digital respaldada conforme a la Ley 19.799
              </p>
            </div>

            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control border border-slate-200 px-4 text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                <ArrowLeft size={16} weight="bold" />
                <span>Volver</span>
              </button>
              <button
                type="button"
                disabled={isSubmitting || !consentAccepted || !hasSignature}
                onClick={handleAcquireLock}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-control bg-medical-teal px-6 text-sm font-semibold text-white shadow-sm hover:bg-teal-700 transition-colors disabled:opacity-50"
              >
                <LockSimple size={18} weight="bold" />
                <span>{isSubmitting ? 'Reservando horario...' : 'Firmar y Reservar Horario'}</span>
              </button>
            </div>
          </div>
        )}

        {/* ===================== PASO 4: BLOQUEO REDIS & PAGO ===================== */}
        {step === 4 && lockData && (
          <div className="mt-5 space-y-4">
            {lockData.status !== 'CONFIRMED' ? (
              <>
                {/* Timer Visual de Bloqueo Redis */}
                <div className="rounded-control border border-amber-300 bg-amber-50/80 p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
                      <Clock size={20} weight="bold" className="text-amber-600 animate-pulse" />
                      <span>Horario Reservado Exclusivamente para Ti</span>
                    </div>
                    <span className="font-mono text-xl font-black tabular-nums text-amber-900">
                      {minutesDisplay}:{secondsDisplay}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-amber-800">
                    Tu cupo está asegurado durante 10 minutos mientras completas el pago.
                  </p>
                  <div className="mt-3 redis-lock-meter">
                    <div
                      className="redis-lock-fill"
                      style={{
                        width: `${lockProgressPct}%`,
                        backgroundColor: secondsLeft > 180 ? '#10b981' : secondsLeft > 60 ? '#f59e0b' : '#ef4444',
                      }}
                    />
                  </div>
                </div>

                <div className="rounded-control border border-slate-200 bg-slate-50/70 p-4 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Horario Reservado:</span>
                    <span className="font-mono font-bold text-slate-800">
                      {formatSlotTime(selectedSlot.slot_start)} - {formatSlotTime(selectedSlot.slot_end)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Modalidad:</span>
                    <span className="font-semibold text-slate-800">
                      {modality === 'TELEMEDICINE' ? 'Telemedicina WebRTC Cifrada' : `Presencial en ${doctor.commune}`}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Copago Fonasa / Previsión:</span>
                    <span className="font-mono font-bold text-medical-teal text-sm">
                      {formatClp(lockData.copay_amount)}
                    </span>
                  </div>
                  <div className="flex justify-between font-mono text-[10px] text-slate-400 pt-1 border-t border-slate-200">
                    <span>Lock ID: {lockData.lock_id.slice(0, 18)}...</span>
                    <span>TTL: {lockData.ttl_seconds}s</span>
                  </div>
                </div>

                <div className="flex justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control border border-slate-200 px-4 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    <span>Cambiar bloque</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting || secondsLeft === 0}
                    onClick={handleConfirmPayment}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-control bg-medical-blue px-6 text-sm font-semibold text-white shadow-sm hover:bg-sky-500 transition-colors disabled:opacity-50"
                  >
                    <CreditCard size={18} weight="bold" />
                    <span>{isSubmitting ? 'Verificando con Webpay...' : 'Pagar en Webpay Plus (Simular Aprobado)'}</span>
                  </button>
                </div>
              </>
            ) : (
              /* ESTADO FINAL: CONFIRMADO */
              <div className="space-y-4">
                <div className="rounded-control border border-teal-300 bg-teal-50 p-5 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-medical-teal text-white mb-2">
                    <CheckCircle size={28} weight="bold" />
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    ¡Cita Médica Confirmada Exitosamente!
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 max-w-sm mx-auto">
                    Su copago ha sido validado y su cupo ha quedado consolidado en estado{' '}
                    <span className="font-bold text-teal-800">CONFIRMED</span> en PostgreSQL con cero colisiones.
                  </p>
                  {modality === 'TELEMEDICINE' && (
                    <div className="mt-4 inline-flex items-center gap-2 rounded bg-white px-3 py-1.5 text-xs font-mono font-bold text-medical-teal border border-teal-200">
                      <span>Token Sala WebRTC:</span>
                      <span className="underline">{lockData.webrtc_room_token || 'room-nuble-2026'}</span>
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[44px] rounded-control border border-slate-200 px-5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Cerrar ventana
                  </button>
                  {modality === 'TELEMEDICINE' ? (
                    <Link
                      href={`/teleconsulta/${lockData.webrtc_room_token || 'room-nuble-2026'}`}
                      onClick={onClose}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-control bg-medical-teal px-5 text-xs font-semibold text-white hover:bg-teal-700"
                    >
                      <VideoCamera size={16} weight="bold" />
                      Ingresar a Sala de Telemedicina
                    </Link>
                  ) : (
                    <Link
                      href="/login/paciente"
                      onClick={onClose}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-control bg-medical-teal px-5 text-xs font-semibold text-white hover:bg-teal-700"
                    >
                      Ver en Mi Portal
                    </Link>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
