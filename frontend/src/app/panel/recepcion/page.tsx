'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Bank,
  Buildings,
  CalendarCheck,
  CheckCircle,
  Clock,
  CreditCard,
  CurrencyDollar,
  Money,
  Printer,
  Receipt,
  Stethoscope,
  UserPlus,
  Users,
  VideoCamera,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import {
  DoctorProfile,
  DoctorSlot,
  EnrichedAppointment,
  PaymentMethod,
  Specialty,
  WaitlistCandidate,
  medicAppApi,
} from '@/lib/api';
import { DoctorAvatar } from '@/components/DoctorAvatar';
import { DEMO_STORE_EVENT, PAYMENT_METHOD_LABELS } from '@/lib/demoStore';
import { formatRut, normalizeRutForApi, validateRut } from '@/lib/rut';
import { useAuth } from '@/context/AuthContext';

const IN_PERSON_PAYMENT_METHODS: {
  value: PaymentMethod;
  label: string;
  short: string;
  hint: string;
}[] = [
  { value: 'CASH', label: 'Efectivo', short: 'Efectivo', hint: 'Pago directo en caja' },
  { value: 'DEBIT_CARD', label: 'Tarjeta Débito', short: 'Débito', hint: 'Terminal POS presencial' },
  { value: 'CREDIT_CARD', label: 'Tarjeta Crédito', short: 'Crédito', hint: 'Terminal POS / cuotas' },
  { value: 'TRANSFER', label: 'Transferencia', short: 'Transferencia', hint: 'Comprobante bancario' },
  { value: 'FONASA_BONO', label: 'Bono Fonasa / Isapre', short: 'Bono', hint: 'Folio de bono salud' },
];

function formatClp(amount: number): string {
  return new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-CL', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('es-CL', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function statusBadge(status: EnrichedAppointment['status']): { label: string; cls: string } {
  switch (status) {
    case 'CHECKED_IN':
      return {
        label: 'En sala de espera',
        cls: 'bg-amber-100 text-amber-900 border-amber-300',
      };
    case 'CONFIRMED':
      return {
        label: 'Confirmada',
        cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      };
    case 'COMPLETED':
      return {
        label: 'Atendida',
        cls: 'bg-sky-50 text-sky-800 border-sky-200',
      };
    case 'NO_SHOW':
      return {
        label: 'No asistió',
        cls: 'bg-rose-50 text-rose-800 border-rose-200',
      };
    case 'CANCELLED':
      return {
        label: 'Cancelada',
        cls: 'bg-slate-100 text-slate-600 border-slate-200',
      };
    default:
      return {
        label: 'Reservada',
        cls: 'bg-slate-100 text-slate-700 border-slate-300',
      };
  }
}

export default function PanelRecepcionPage() {
  const {
    user,
    isAuthenticated,
    isReceptionist,
    isAdmin,
    institution,
    toggleSchedulingOnly,
    loginAsDemoReceptionist,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<'bloques' | 'agenda' | 'caja' | 'waitlist'>('bloques');
  const [doctors, setDoctors] = useState<DoctorProfile[]>([]);
  const [specialties, setSpecialties] = useState<Specialty[]>([]);
  const [appointments, setAppointments] = useState<EnrichedAppointment[]>([]);
  const [waitlist, setWaitlist] = useState<WaitlistCandidate[]>([]);
  const [selectedSpecialty, setSelectedSpecialty] = useState('');
  const [loading, setLoading] = useState(true);
  const [switchingMode, setSwitchingMode] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Modal de agendamiento presencial
  const [bookingTarget, setBookingTarget] = useState<{
    doctor: DoctorProfile;
    slot: DoctorSlot;
  } | null>(null);
  const [patientRut, setPatientRut] = useState('');
  const [patientFirstName, setPatientFirstName] = useState('');
  const [patientLastName, setPatientLastName] = useState('');
  const [patientEmail, setPatientEmail] = useState('');
  const [modality, setModality] = useState<'IN_PERSON' | 'TELEMEDICINE'>('IN_PERSON');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [receiptNumber, setReceiptNumber] = useState('');
  const [paymentNotes, setPaymentNotes] = useState('');
  const [markPaid, setMarkPaid] = useState(true);
  const [markCheckedIn, setMarkCheckedIn] = useState(true);
  const [modalError, setModalError] = useState<string | null>(null);
  const [savingBooking, setSavingBooking] = useState(false);

  // Modal de cobro pendiente en mesón
  const [paymentTarget, setPaymentTarget] = useState<EnrichedAppointment | null>(null);
  const [payModalMethod, setPayModalMethod] = useState<PaymentMethod>('DEBIT_CARD');
  const [payModalReceipt, setPayModalReceipt] = useState('');
  const [payModalNotes, setPayModalNotes] = useState('');
  const [savingPayment, setSavingPayment] = useState(false);

  // Modal de constancia de pago
  const [receiptPreview, setReceiptPreview] = useState<EnrichedAppointment | null>(null);

  async function loadAll() {
    setLoading(true);
    try {
      const [spList, docList, apptList, wlList] = await Promise.all([
        medicAppApi.listSpecialties(),
        medicAppApi.listDoctors(),
        medicAppApi.listEnrichedAppointments(),
        medicAppApi.listWaitlist(),
      ]);
      setSpecialties(spList);
      setDoctors(docList);
      setAppointments(apptList);
      setWaitlist(wlList);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
    const onSync = () => {
      medicAppApi.listEnrichedAppointments().then(setAppointments).catch(() => {});
    };
    window.addEventListener(DEMO_STORE_EVENT, onSync);
    return () => window.removeEventListener(DEMO_STORE_EVENT, onSync);
  }, []);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  }

  const filteredDoctors = useMemo(() => {
    if (!selectedSpecialty) return doctors;
    return doctors.filter((d) => d.specialty_id === selectedSpecialty);
  }, [doctors, selectedSpecialty]);

  const paidAppointments = useMemo(
    () => appointments.filter((a) => a.payment_status === 'PAID'),
    [appointments]
  );

  const cashSummary = useMemo(() => {
    const totals: Record<string, { count: number; amount: number }> = {
      CASH: { count: 0, amount: 0 },
      DEBIT_CARD: { count: 0, amount: 0 },
      CREDIT_CARD: { count: 0, amount: 0 },
      TRANSFER: { count: 0, amount: 0 },
      FONASA_BONO: { count: 0, amount: 0 },
      FLOW: { count: 0, amount: 0 },
    };
    let grandTotal = 0;
    for (const appt of paidAppointments) {
      const key = totals[appt.payment_method] ? appt.payment_method : 'FLOW';
      totals[key].count += 1;
      totals[key].amount += Number(appt.copay_amount || 0);
      grandTotal += Number(appt.copay_amount || 0);
    }
    return { totals, grandTotal };
  }, [paidAppointments]);

  const waitingCount = appointments.filter((a) => a.status === 'CHECKED_IN').length;

  async function handleSwitchInstitutionMode(nextSchedulingOnly: boolean) {
    setSwitchingMode(true);
    try {
      await toggleSchedulingOnly(nextSchedulingOnly);
      if (nextSchedulingOnly) setModality('IN_PERSON');
      showToast(
        nextSchedulingOnly
          ? 'Institución cambiada a Modo Solo Agendamiento Presencial.'
          : 'Institución cambiada a Suite Completa (Presencial + Telemedicina).'
      );
    } finally {
      setSwitchingMode(false);
    }
  }

  function openBookingModal(doctor: DoctorProfile, slot: DoctorSlot) {
    setBookingTarget({ doctor, slot });
    setPatientRut('');
    setPatientFirstName('');
    setPatientLastName('');
    setPatientEmail('');
    setModality('IN_PERSON');
    setPaymentMethod('CASH');
    setReceiptNumber('');
    setPaymentNotes('');
    setMarkPaid(true);
    setMarkCheckedIn(true);
    setModalError(null);
  }

  async function handleCreateInPersonBooking(e: React.FormEvent) {
    e.preventDefault();
    if (!bookingTarget || savingBooking) return;
    setModalError(null);

    if (!validateRut(patientRut)) {
      setModalError('Ingrese un RUT chileno válido para el paciente.');
      return;
    }
    if (!patientFirstName.trim() || !patientLastName.trim()) {
      setModalError('Ingrese el nombre y apellido del paciente.');
      return;
    }

    setSavingBooking(true);
    try {
      const created = await medicAppApi.createInPersonBooking({
        provider_id: bookingTarget.doctor.id,
        provider_name: bookingTarget.doctor.full_name,
        provider_rnpi: bookingTarget.doctor.rnpi_registration,
        specialty_name: bookingTarget.doctor.specialty_name,
        slot_start: bookingTarget.slot.slot_start,
        slot_end: bookingTarget.slot.slot_end,
        patient_rut: normalizeRutForApi(patientRut),
        patient_first_name: patientFirstName.trim(),
        patient_last_name: patientLastName.trim(),
        patient_email: patientEmail.trim() || undefined,
        modality: institution.scheduling_only ? 'IN_PERSON' : modality,
        copay_amount: bookingTarget.doctor.copay_amount || 25000,
        payment_method: paymentMethod,
        payment_receipt_number: receiptNumber.trim() || undefined,
        payment_notes: paymentNotes.trim() || undefined,
        mark_paid: markPaid,
        mark_checked_in: markCheckedIn,
      });

      setAppointments((prev) => [created, ...prev]);
      setBookingTarget(null);
      setReceiptPreview(created);
      setActiveTab('agenda');
      showToast(
        `Hora registrada para ${created.patient_name} (${PAYMENT_METHOD_LABELS[created.payment_method]}).`
      );
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'No fue posible registrar la hora.');
    } finally {
      setSavingBooking(false);
    }
  }

  async function handleCheckIn(appt: EnrichedAppointment) {
    const updated = await medicAppApi.updateAppointmentStatus(appt.id, 'CHECKED_IN');
    setAppointments((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    showToast(`${appt.patient_name} pasó a "En sala de espera" en el Panel Médico.`);
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!paymentTarget || savingPayment) return;
    setSavingPayment(true);
    try {
      const updated = await medicAppApi.recordInPersonPayment(paymentTarget.id, {
        payment_method: payModalMethod,
        payment_receipt_number: payModalReceipt.trim() || undefined,
        payment_notes: payModalNotes.trim() || undefined,
      });
      setAppointments((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      setPaymentTarget(null);
      setReceiptPreview(updated);
      showToast(`Pago registrado (${PAYMENT_METHOD_LABELS[updated.payment_method]}).`);
    } finally {
      setSavingPayment(false);
    }
  }

  if (!isAuthenticated || (!isReceptionist && !isAdmin)) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-card border border-amber-200 bg-white p-8 shadow-clinical-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-50 text-amber-700">
            <Buildings size={28} weight="bold" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">
            Acceso Exclusivo de Recepción / Secretaría
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Inicia sesión con un perfil institucional para gestionar bloques médicos, agendar pacientes en mesón y registrar pagos presenciales.
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={async () => {
                await loginAsDemoReceptionist();
                loadAll();
              }}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-control bg-amber-800 px-5 text-sm font-semibold text-white hover:bg-amber-900"
            >
              Ingresar como Secretaría Demo (1 Clic)
            </button>
            <Link
              href="/login/recepcion"
              className="inline-flex min-h-[44px] items-center justify-center rounded-control border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Ir a Portal Recepción
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Toast de confirmación */}
      {toast && (
        <div
          role="status"
          className="mb-6 flex items-center justify-between gap-3 rounded-control border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900 shadow-xs"
        >
          <span className="flex items-center gap-2">
            <CheckCircle size={18} weight="bold" className="text-emerald-600" />
            {toast}
          </span>
          <button type="button" onClick={() => setToast(null)} className="text-emerald-700">
            <X size={16} />
          </button>
        </div>
      )}

      {/* Cabecera Institucional + Switch de Modelo de Operación */}
      <div className="flex flex-col gap-5 rounded-card border border-slate-200 bg-white p-6 shadow-clinical-sm lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-0.5 text-xs font-bold text-amber-800">
              <Buildings size={14} weight="bold" />
              {institution.name}
            </span>
            <span className="text-xs text-slate-500">
              Operadora: <strong className="text-slate-700">{user?.first_name} {user?.last_name}</strong>
            </span>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Panel de Recepción y Agendamiento Presencial
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Consulta bloques médicos disponibles, registra pacientes en mesón y emite constancias de pago en efectivo o tarjeta.
          </p>
        </div>

        {/* Selector en vivo: Solo Agendamiento vs Suite Completa */}
        <div className="rounded-control border border-slate-200 bg-slate-50 p-3.5 shrink-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-2">
            Modalidad contratada por la institución:
          </p>
          <div className="inline-flex rounded-control bg-slate-200/80 p-1">
            <button
              type="button"
              disabled={switchingMode}
              onClick={() => handleSwitchInstitutionMode(true)}
              className={`rounded-control px-3 py-1.5 text-xs font-bold transition-all ${
                institution.scheduling_only
                  ? 'bg-amber-800 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              Solo Agendamiento
            </button>
            <button
              type="button"
              disabled={switchingMode}
              onClick={() => handleSwitchInstitutionMode(false)}
              className={`rounded-control px-3 py-1.5 text-xs font-bold transition-all ${
                !institution.scheduling_only
                  ? 'bg-medical-teal text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              Suite + Telemedicina
            </button>
          </div>
        </div>
      </div>

      {/* KPIs del Turno */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-card border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Citas registradas hoy</span>
            <CalendarCheck size={18} className="text-medical-teal" />
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold text-slate-900">
            {appointments.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {appointments.filter((a) => a.modality === 'IN_PERSON').length} presenciales ·{' '}
            {appointments.filter((a) => a.modality === 'TELEMEDICINE').length} telemedicina
          </p>
        </div>

        <div className="rounded-card border border-amber-200 bg-amber-50/40 p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-amber-900">
            <span>En sala de espera</span>
            <Users size={18} className="text-amber-700" />
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold text-amber-900">{waitingCount}</p>
          <p className="mt-1 text-xs text-amber-800">Visibles al instante para el médico</p>
        </div>

        <div className="rounded-card border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Recaudación en mesón y online</span>
            <CurrencyDollar size={18} className="text-emerald-600" />
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold text-emerald-700">
            {formatClp(cashSummary.grandTotal)}
          </p>
          <p className="mt-1 text-xs text-slate-500">{paidAppointments.length} pagos confirmados</p>
        </div>

        <div className="rounded-card border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Efectivo vs. Tarjetas</span>
            <CreditCard size={18} className="text-medical-blue" />
          </div>
          <p className="mt-2 font-mono text-sm font-bold text-slate-900">
            Efectivo: {formatClp(cashSummary.totals.CASH.amount)}
          </p>
          <p className="mt-1 font-mono text-sm font-bold text-medical-blue">
            Tarjetas:{' '}
            {formatClp(
              cashSummary.totals.DEBIT_CARD.amount + cashSummary.totals.CREDIT_CARD.amount
            )}
          </p>
        </div>
      </div>

      {/* Tabs de Navegación del Mesón */}
      <div className="mt-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('bloques')}
          className={`inline-flex min-h-[42px] items-center gap-2 rounded-control px-4 text-sm font-bold transition-all ${
            activeTab === 'bloques'
              ? 'bg-medical-teal text-white shadow-xs'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Clock size={18} weight="bold" />
          Bloques Disponibles por Médico
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('agenda')}
          className={`inline-flex min-h-[42px] items-center gap-2 rounded-control px-4 text-sm font-bold transition-all ${
            activeTab === 'agenda'
              ? 'bg-medical-teal text-white shadow-xs'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <UserPlus size={18} weight="bold" />
          Pacientes del Día y Check-in ({appointments.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('caja')}
          className={`inline-flex min-h-[42px] items-center gap-2 rounded-control px-4 text-sm font-bold transition-all ${
            activeTab === 'caja'
              ? 'bg-medical-teal text-white shadow-xs'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Receipt size={18} weight="bold" />
          Caja Diaria y Constancias
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('waitlist')}
          className={`inline-flex min-h-[42px] items-center gap-2 rounded-control px-4 text-sm font-bold transition-all ${
            activeTab === 'waitlist'
              ? 'bg-medical-teal text-white shadow-xs'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Users size={18} weight="bold" />
          Lista de Espera & Control NSP ({waitlist.length})
        </button>
      </div>

      {activeTab === 'waitlist' && (
        <div className="mt-6 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-card border border-rose-200 bg-rose-50/60 p-4">
              <p className="text-xs font-bold uppercase text-rose-800">Línea Base Regional NSP</p>
              <p className="mt-1 font-mono text-2xl font-extrabold text-rose-900">28,0%</p>
              <p className="text-xs text-rose-700">Horas perdidas sin confirmación previa</p>
            </div>
            <div className="rounded-card border border-emerald-200 bg-emerald-50/60 p-4">
              <p className="text-xs font-bold uppercase text-emerald-800">Tasa NSP Piloto MedicApp</p>
              <p className="mt-1 font-mono text-2xl font-extrabold text-emerald-900">7,4%</p>
              <p className="text-xs text-emerald-700">Recordatorio 24h WhatsApp + Lista de Espera</p>
            </div>
            <div className="rounded-card border border-teal-200 bg-teal-50/60 p-4">
              <p className="text-xs font-bold uppercase text-teal-800">Candidatos Priorizados Ñuble</p>
              <p className="mt-1 font-mono text-2xl font-extrabold text-teal-900">{waitlist.length}</p>
              <p className="text-xs text-teal-700">Listos para reasignación inmediata de cupos</p>
            </div>
          </div>

          <div className="overflow-hidden rounded-card border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-100 px-5 py-4">
              <h2 className="text-base font-bold text-slate-900">
                Cola Inteligente de Lista de Espera Rural (Prioridad Clínica)
              </h2>
              <p className="text-xs text-slate-500">
                Al liberarse una hora por inasistencia anticipada, el sistema propone automáticamente al paciente de mayor puntaje.
              </p>
            </div>
            <div className="divide-y divide-slate-100">
              {waitlist.map((cand) => (
                <div
                  key={cand.id}
                  className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 font-mono text-xs font-bold text-teal-900">
                        Score {cand.priority_score}/100
                      </span>
                      <span className="font-bold text-sm text-slate-900">{cand.patient_name}</span>
                      <span className="font-mono text-xs text-slate-500">{cand.patient_rut}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      <strong>{cand.specialty_name}</strong> · Comuna: {cand.commune} · Contacto:{' '}
                      <span className="font-mono">{cand.contact_phone}</span> · Modalidad:{' '}
                      {cand.modality}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setWaitlist((prev) =>
                        prev.map((w) =>
                          w.id === cand.id ? { ...w, status: 'ASSIGNED' } : w
                        )
                      );
                      showToast(
                        `Cupo liberado asignado a ${cand.patient_name} (${cand.commune}) con notificación WhatsApp enviada.`
                      );
                    }}
                    disabled={cand.status === 'ASSIGNED'}
                    className="inline-flex min-h-[40px] items-center justify-center rounded-control bg-medical-teal px-4 text-xs font-bold text-white hover:bg-teal-700 disabled:bg-slate-200 disabled:text-slate-600"
                  >
                    {cand.status === 'ASSIGNED'
                      ? 'Cupo Reasignado'
                      : 'Reasignar Cupo Liberado'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ===================== TAB 1: BLOQUES POR MÉDICO ===================== */}
      {activeTab === 'bloques' && (
        <div className="mt-6 space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-600">
              Selecciona un bloque disponible para registrar al paciente en mesón y dejar constancia de pago.
            </p>
            <select
              value={selectedSpecialty}
              onChange={(e) => setSelectedSpecialty(e.target.value)}
              className="min-h-[42px] rounded-control border border-slate-300 bg-white px-3 text-sm text-slate-800"
            >
              <option value="">Todas las especialidades</option>
              {specialties.map((sp) => (
                <option key={sp.id} value={sp.id}>
                  {sp.name}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-44 animate-pulse rounded-card bg-slate-100" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {filteredDoctors.map((doc) => (
                <article
                  key={doc.id}
                  className="rounded-card border border-slate-200 bg-white p-5 shadow-clinical-sm transition-all hover:border-slate-300"
                >
                  <div className="flex items-start gap-3.5">
                    <DoctorAvatar
                      fullName={doc.full_name}
                      specialtyName={doc.specialty_name}
                      avatarUrl={doc.avatar_url}
                      size="md"
                      telemedicineEnabled={doc.telemedicine_enabled}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h2 className="text-base font-bold text-slate-900 leading-snug">{doc.full_name}</h2>
                          <p className="text-xs font-semibold text-medical-teal">
                            {doc.specialty_name} · {doc.commune}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                            {doc.rnpi_registration}
                          </span>
                          <p className="mt-0.5 font-mono text-sm font-bold text-slate-900">
                            {formatClp(doc.copay_amount)}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 border-t border-slate-100 pt-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                      Horarios de hoy (clic para agendar en mesón):
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {doc.next_slots.map((slot) => {
                        const takenInSession = appointments.some(
                          (a) =>
                            a.provider_id === doc.id &&
                            a.slot_start === slot.slot_start &&
                            a.status !== 'CANCELLED'
                        );
                        const free = slot.available !== false && !slot.simulate_conflict && !takenInSession;
                        return (
                          <button
                            key={slot.slot_start}
                            type="button"
                            disabled={!free}
                            onClick={() => free && openBookingModal(doc, slot)}
                            className={`inline-flex min-h-[40px] min-w-[88px] items-center justify-center gap-1.5 rounded-control border px-3 font-mono text-xs font-bold transition-all ${
                              free
                                ? 'border-teal-300 bg-teal-50/70 text-medical-teal hover:bg-medical-teal hover:text-white cursor-pointer'
                                : 'border-slate-200 bg-slate-100 text-slate-600 line-through cursor-not-allowed'
                            }`}
                          >
                            <CalendarCheck size={14} weight="bold" />
                            {formatTime(slot.slot_start)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===================== TAB 2: PACIENTES DEL DÍA Y CHECK-IN ===================== */}
      {activeTab === 'agenda' && (
        <div className="mt-6 space-y-3">
          {appointments.map((appt) => {
            const st = statusBadge(appt.status);
            return (
              <div
                key={appt.id}
                className="flex flex-col gap-4 rounded-card border border-slate-200 bg-white p-5 shadow-xs lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-extrabold text-slate-900">
                      {formatDateTime(appt.slot_start)}
                    </span>
                    <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${st.cls}`}>
                      {st.label}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                      {appt.modality === 'TELEMEDICINE' ? (
                        <>
                          <VideoCamera size={13} weight="bold" className="text-medical-blue" />
                          Telemedicina
                        </>
                      ) : (
                        <>
                          <Buildings size={13} weight="bold" className="text-amber-700" />
                          Presencial
                        </>
                      )}
                    </span>
                  </div>

                  <p className="text-base font-bold text-slate-900">
                    {appt.patient_name}{' '}
                    <span className="font-mono text-xs font-normal text-slate-500">
                      ({formatRut(appt.patient_rut)})
                    </span>
                  </p>
                  <p className="text-xs text-slate-600 flex items-center gap-1.5">
                    <Stethoscope size={14} className="text-medical-teal" />
                    <strong>{appt.provider_name}</strong> · {appt.specialty_name}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {/* Estado de Pago */}
                  <div className="rounded-control border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-bold ${
                          appt.payment_status === 'PAID' ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {appt.payment_status === 'PAID' ? 'Pagado' : 'Pendiente de pago'}
                      </span>
                      <span className="font-mono font-bold text-slate-900">
                        {formatClp(appt.copay_amount)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      {PAYMENT_METHOD_LABELS[appt.payment_method] || appt.payment_method}
                      {appt.payment_receipt_number ? ` · N° ${appt.payment_receipt_number}` : ''}
                    </p>
                  </div>

                  {/* Acciones de Mesón */}
                  <div className="flex flex-wrap gap-2">
                    {appt.payment_status !== 'PAID' && (
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentTarget(appt);
                          setPayModalMethod('DEBIT_CARD');
                          setPayModalReceipt('');
                          setPayModalNotes('');
                        }}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-control bg-emerald-700 px-3.5 text-xs font-bold text-white hover:bg-emerald-800"
                      >
                        <Money size={15} weight="bold" />
                        Registrar Pago
                      </button>
                    )}

                    {(appt.status === 'CONFIRMED' || appt.status === 'RESERVED') && (
                      <button
                        type="button"
                        onClick={() => handleCheckIn(appt)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control bg-amber-800 px-3.5 text-xs font-bold text-white hover:bg-amber-900"
                      >
                        <CheckCircle size={15} weight="bold" />
                        Marcar Llegada
                      </button>
                    )}

                    {appt.payment_status === 'PAID' && (
                      <button
                        type="button"
                        onClick={() => setReceiptPreview(appt)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-control border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Receipt size={15} weight="bold" />
                        Constancia
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ===================== TAB 3: CAJA DIARIA Y CONSTANCIAS ===================== */}
      {activeTab === 'caja' && (
        <div className="mt-6 space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {IN_PERSON_PAYMENT_METHODS.map((m) => {
              const data = cashSummary.totals[m.value] || { count: 0, amount: 0 };
              return (
                <div
                  key={m.value}
                  className="rounded-card border border-slate-200 bg-white p-4 shadow-xs"
                >
                  <p className="text-xs font-bold text-slate-600">{m.label}</p>
                  <p className="mt-1.5 font-mono text-xl font-extrabold text-slate-900">
                    {formatClp(data.amount)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {data.count} {data.count === 1 ? 'pago registrado' : 'pagos registrados'}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="rounded-card border border-slate-200 bg-white overflow-hidden shadow-clinical-sm">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Detalle de Comprobantes del Turno
                </h2>
                <p className="text-xs text-slate-500">
                  Registro con constancia de método de pago y folio de respaldo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-control border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <Printer size={16} weight="bold" />
                Imprimir Cierre de Caja
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Paciente</th>
                    <th className="px-4 py-3">Médico</th>
                    <th className="px-4 py-3">Método de Pago</th>
                    <th className="px-4 py-3">Comprobante / Folio</th>
                    <th className="px-4 py-3 text-right">Monto</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paidAppointments.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{a.patient_name}</p>
                        <p className="font-mono text-xs text-slate-500">{formatRut(a.patient_rut)}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{a.provider_name}</td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                          {PAYMENT_METHOD_LABELS[a.payment_method] || a.payment_method}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        {a.payment_receipt_number || 'Sin folio'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                        {formatClp(a.copay_amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================== MODAL: AGENDAMIENTO PRESENCIAL + PAGO ===================== */}
      {bookingTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          role="presentation"
        >
          <div className="w-full max-w-xl rounded-card border border-slate-200 bg-white p-6 shadow-clinical-lg max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-amber-700">
                  Agendamiento en Mesón
                </p>
                <h2 className="text-lg font-extrabold text-slate-900">
                  {bookingTarget.doctor.full_name} · {formatTime(bookingTarget.slot.slot_start)} hrs
                </h2>
                <p className="text-xs text-slate-500">
                  {bookingTarget.doctor.specialty_name} · Valor consulta:{' '}
                  <strong>{formatClp(bookingTarget.doctor.copay_amount)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBookingTarget(null)}
                className="rounded-control p-2 text-slate-500 hover:bg-slate-100"
              >
                <X size={20} weight="bold" />
              </button>
            </div>

            <form onSubmit={handleCreateInPersonBooking} className="mt-4 space-y-4">
              {modalError && (
                <div className="flex items-start gap-2 rounded-control border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                  <WarningCircle size={18} weight="bold" className="shrink-0 mt-0.5" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    RUT del Paciente *
                  </label>
                  <input
                    type="text"
                    required
                    value={patientRut}
                    onChange={(e) => setPatientRut(e.target.value)}
                    onBlur={() => patientRut && setPatientRut(formatRut(patientRut))}
                    placeholder="18.293.847-5"
                    className="mt-1 w-full rounded-control border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Correo (opcional)
                  </label>
                  <input
                    type="email"
                    value={patientEmail}
                    onChange={(e) => setPatientEmail(e.target.value)}
                    placeholder="paciente@correo.cl"
                    className="mt-1 w-full rounded-control border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700">Nombres *</label>
                  <input
                    type="text"
                    required
                    value={patientFirstName}
                    onChange={(e) => setPatientFirstName(e.target.value)}
                    placeholder="Ej. Claudio Andrés"
                    className="mt-1 w-full rounded-control border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">Apellidos *</label>
                  <input
                    type="text"
                    required
                    value={patientLastName}
                    onChange={(e) => setPatientLastName(e.target.value)}
                    placeholder="Ej. Riquelme Torres"
                    className="mt-1 w-full rounded-control border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {!institution.scheduling_only && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Modalidad de atención
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setModality('IN_PERSON')}
                      className={`rounded-control border py-2 text-xs font-bold ${
                        modality === 'IN_PERSON'
                          ? 'border-amber-500 bg-amber-50 text-amber-900'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      Presencial en Box
                    </button>
                    <button
                      type="button"
                      onClick={() => setModality('TELEMEDICINE')}
                      className={`rounded-control border py-2 text-xs font-bold ${
                        modality === 'TELEMEDICINE'
                          ? 'border-medical-teal bg-teal-50 text-medical-teal'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      Telemedicina
                    </button>
                  </div>
                </div>
              )}

              {/* Selección de Método de Pago en Mesón */}
              <div className="rounded-control border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <Bank size={15} weight="bold" className="text-emerald-700" />
                    Constancia de Método de Pago
                  </span>
                  <span className="font-mono text-sm font-extrabold text-emerald-700">
                    {formatClp(bookingTarget.doctor.copay_amount)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {IN_PERSON_PAYMENT_METHODS.map((m) => (
                    <button
                      key={m.value}
                      type="button"
                      onClick={() => setPaymentMethod(m.value)}
                      className={`rounded-control border px-2.5 py-2 text-left text-xs transition-all ${
                        paymentMethod === m.value
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-900 font-bold ring-1 ring-emerald-600'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <p className="leading-tight">{m.short}</p>
                      <p className="text-[10px] font-normal text-slate-500">{m.hint}</p>
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      N° Boleta / Voucher / Bono
                    </label>
                    <input
                      type="text"
                      value={receiptNumber}
                      onChange={(e) => setReceiptNumber(e.target.value)}
                      placeholder="Ej. POS-99214 o REC-0045"
                      className="mt-1 w-full rounded-control border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Observación de caja
                    </label>
                    <input
                      type="text"
                      value={paymentNotes}
                      onChange={(e) => setPaymentNotes(e.target.value)}
                      placeholder="Ej. Pago exacto en efectivo"
                      className="mt-1 w-full rounded-control border border-slate-300 bg-white px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-4 pt-1 text-xs font-semibold text-slate-700">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={markPaid}
                      onChange={(e) => setMarkPaid(e.target.checked)}
                      className="h-4 w-4 rounded text-emerald-600"
                    />
                    Marcar como pagado ahora
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={markCheckedIn}
                      onChange={(e) => setMarkCheckedIn(e.target.checked)}
                      className="h-4 w-4 rounded text-amber-600"
                    />
                    Pasar directo a sala de espera
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBookingTarget(null)}
                  className="rounded-control border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingBooking}
                  className="rounded-control bg-medical-teal px-5 py-2 text-sm font-bold text-white hover:bg-teal-700 disabled:opacity-50"
                >
                  {savingBooking ? 'Guardando...' : 'Confirmar Hora y Emitir Constancia'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================== MODAL: COBRO PENDIENTE EN MESÓN ===================== */}
      {paymentTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          role="presentation"
        >
          <div className="w-full max-w-md rounded-card border border-slate-200 bg-white p-6 shadow-clinical-lg">
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Registrar Pago en Mesón</h2>
                <p className="text-xs text-slate-500">
                  {paymentTarget.patient_name} · {formatClp(paymentTarget.copay_amount)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPaymentTarget(null)}
                className="rounded p-1 text-slate-500 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleRecordPayment} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-2">
                {IN_PERSON_PAYMENT_METHODS.map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() => setPayModalMethod(m.value)}
                    className={`rounded-control border px-3 py-2 text-left text-xs font-semibold ${
                      payModalMethod === m.value
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  N° Voucher / Boleta / Folio
                </label>
                <input
                  type="text"
                  value={payModalReceipt}
                  onChange={(e) => setPayModalReceipt(e.target.value)}
                  placeholder="Ej. POS-TBK-10421"
                  className="mt-1 w-full rounded-control border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">Observación</label>
                <input
                  type="text"
                  value={payModalNotes}
                  onChange={(e) => setPayModalNotes(e.target.value)}
                  placeholder="Opcional"
                  className="mt-1 w-full rounded-control border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentTarget(null)}
                  className="rounded-control border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingPayment}
                  className="rounded-control bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800"
                >
                  {savingPayment ? 'Registrando...' : 'Confirmar Pago'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================== MODAL: CONSTANCIA DE PAGO ===================== */}
      {receiptPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          role="presentation"
        >
          <div className="w-full max-w-md rounded-card border border-slate-200 bg-white p-6 shadow-clinical-lg">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2 text-emerald-700">
                <CheckCircle size={22} weight="fill" />
                <h2 className="text-base font-extrabold text-slate-900">
                  Constancia de Atención y Pago
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setReceiptPreview(null)}
                className="rounded p-1 text-slate-500 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 text-xs text-slate-700">
              <div className="flex justify-between">
                <span className="text-slate-500">Establecimiento:</span>
                <strong className="text-slate-900">{institution.name}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Paciente:</span>
                <strong className="text-slate-900">{receiptPreview.patient_name}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">RUT:</span>
                <span className="font-mono font-semibold">
                  {formatRut(receiptPreview.patient_rut)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Profesional:</span>
                <strong>{receiptPreview.provider_name}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Horario:</span>
                <span className="font-mono">{formatDateTime(receiptPreview.slot_start)}</span>
              </div>
              <div className="border-t border-slate-200 pt-2.5 flex justify-between">
                <span className="text-slate-500">Método de pago:</span>
                <strong className="text-emerald-800">
                  {PAYMENT_METHOD_LABELS[receiptPreview.payment_method] ||
                    receiptPreview.payment_method}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">N° Comprobante / Folio:</span>
                <span className="font-mono font-bold">
                  {receiptPreview.payment_receipt_number || 'Emitido en mesón'}
                </span>
              </div>
              <div className="flex justify-between text-sm font-extrabold text-slate-900 pt-1">
                <span>Total Pagado:</span>
                <span className="font-mono text-emerald-700">
                  {formatClp(receiptPreview.copay_amount)}
                </span>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-control border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <Printer size={15} weight="bold" />
                Imprimir
              </button>
              <button
                type="button"
                onClick={() => setReceiptPreview(null)}
                className="rounded-control bg-medical-teal px-4 py-2 text-xs font-bold text-white hover:bg-teal-700"
              >
                Listo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
