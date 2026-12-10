'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Buildings,
  CalendarCheck,
  CheckCircle,
  Clock,
  FileText,
  LockKey,
  SealCheck,
  SlidersHorizontal,
  Stethoscope,
  UserCircle,
  VideoCamera,
  X,
} from '@phosphor-icons/react';
import {
  EnrichedAppointment,
  ProviderScheduleDay,
  findNextPaidTelemedicine,
  isActivePaidTelemedicine,
  medicAppApi,
} from '@/lib/api';
import { DEMO_STORE_EVENT, PAYMENT_METHOD_LABELS } from '@/lib/demoStore';
import { formatRut } from '@/lib/rut';
import { useAuth } from '@/context/AuthContext';
import { ClinicalRecordPanel } from '@/components/ClinicalRecordPanel';

const DAY_NAMES: Record<number, string> = {
  1: 'Lunes',
  2: 'Martes',
  3: 'Miércoles',
  4: 'Jueves',
  5: 'Viernes',
  6: 'Sábado',
};

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-CL', {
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
  }).format(amount || 0);
}

export default function PanelMedicoPage() {
  const {
    user,
    isAuthenticated,
    isDoctor,
    isAdmin,
    institution,
    loginAsDemoDoctor,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<'agenda' | 'horarios'>('agenda');
  const [appointments, setAppointments] = useState<EnrichedAppointment[]>([]);
  const [schedule, setSchedule] = useState<ProviderScheduleDay[]>([]);
  const [selectedAppointment, setSelectedAppointment] = useState<EnrichedAppointment | null>(null);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [providerId, setProviderId] = useState<string>('doc-101');

  async function loadData() {
    const [appts, myDoc] = await Promise.all([
      medicAppApi.listEnrichedAppointments(),
      medicAppApi.getMyDoctorProfile(),
    ]);
    const resolvedProviderId =
      myDoc?.provider_id ||
      appts.find((a) => a.provider_id && a.provider_id.length >= 32)?.provider_id ||
      'doc-101';
    setProviderId(resolvedProviderId);
    const sched = await medicAppApi.getProviderSchedule(resolvedProviderId);
    setAppointments(appts);
    setSchedule(sched);
  }

  useEffect(() => {
    loadData();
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

  // Priorizar pacientes "En sala de espera" al inicio de la cola
  const sortedAppointments = useMemo(() => {
    const rank: Record<string, number> = {
      CHECKED_IN: 0,
      CONFIRMED: 1,
      RESERVED: 2,
      COMPLETED: 3,
      NO_SHOW: 4,
      CANCELLED: 5,
    };
    return [...appointments].sort((a, b) => {
      const diff = (rank[a.status] ?? 9) - (rank[b.status] ?? 9);
      if (diff !== 0) return diff;
      return new Date(a.slot_start).getTime() - new Date(b.slot_start).getTime();
    });
  }, [appointments]);

  const waitingCount = appointments.filter((a) => a.status === 'CHECKED_IN').length;
  const completedCount = appointments.filter((a) => a.status === 'COMPLETED').length;
  const activeDaysCount = schedule.filter((d) => d.active).length;

  async function handleStatusChange(
    appt: EnrichedAppointment,
    nextStatus: 'COMPLETED' | 'NO_SHOW'
  ) {
    const updated = await medicAppApi.updateAppointmentStatus(appt.id, nextStatus);
    setAppointments((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    if (selectedAppointment?.id === updated.id) {
      setSelectedAppointment(updated);
    }
    showToast(
      nextStatus === 'COMPLETED'
        ? `Atención de ${appt.patient_name} marcada como completada.`
        : `Cita de ${appt.patient_name} registrada como inasistencia.`
    );
  }

  function updateScheduleDay(dayOfWeek: number, patch: Partial<ProviderScheduleDay>) {
    setSchedule((prev) =>
      prev.map((d) => (d.day_of_week === dayOfWeek ? { ...d, ...patch } : d))
    );
  }

  async function handleSaveSchedule() {
    setSavingSchedule(true);
    try {
      const saved = await medicAppApi.saveProviderSchedule(providerId, schedule);
      setSchedule(saved);
      showToast('Horarios y bloques disponibles actualizados correctamente.');
    } finally {
      setSavingSchedule(false);
    }
  }

  if (!isAuthenticated || (!isDoctor && !isAdmin)) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-card border border-emerald-200 bg-white p-8 shadow-clinical-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
            <Stethoscope size={28} weight="bold" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">
            Panel Exclusivo para Médicos Acreditados
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Inicia sesión con tu cuenta médica para ver tu agenda del día, atender pacientes en sala de espera, emitir recetas electrónicas y configurar tus bloques horarios.
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={async () => {
                await loginAsDemoDoctor();
                loadData();
              }}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-control bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              Ingresar como Médico Demo (1 Clic)
            </button>
            <Link
              href="/login/medico"
              className="inline-flex min-h-[44px] items-center justify-center rounded-control border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Ir a Portal Médico
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {toast && (
        <div
          role="status"
          className="mb-6 flex items-center justify-between gap-3 rounded-control border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900"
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

      {/* Cabecera del Médico */}
      <div className="flex flex-col gap-4 rounded-card border border-slate-200 bg-white p-6 shadow-clinical-sm md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-0.5 text-xs font-bold text-emerald-800">
              <SealCheck size={14} weight="bold" />
              Médico Acreditado RNPI
            </span>
            <span className="text-xs text-slate-500">{institution.name}</span>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Dr(a). {user?.first_name} {user?.last_name}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Gestiona tu cola de pacientes, registra fichas clínicas bajo normativa D.S. 41 y administra tu disponibilidad semanal.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {!institution.scheduling_only && (() => {
            const activeTele = findNextPaidTelemedicine(appointments);
            if (!activeTele) return null;
            return (
              <Link
                href={`/teleconsulta/${activeTele.webrtc_room_token}?appointmentId=${activeTele.id}`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-control bg-clinical-primary px-5 text-xs font-bold text-white shadow-sm hover:bg-clinical-primary-hover active:scale-[0.98] transition-all"
              >
                <VideoCamera size={18} weight="bold" />
                Sala de Videoconsulta Activa
              </Link>
            );
          })()}
          <Link
            href="/farmacia/validar"
            className="inline-flex min-h-[42px] items-center gap-2 rounded-control border border-slate-300 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <FileText size={16} weight="bold" />
            Verificar Recetas
          </Link>
        </div>
      </div>

      {/* Tarjeta de Videollamada: solo visible cuando existe una cita comprada, confirmada y vigente */}
      {!institution.scheduling_only && (() => {
        const nextTele = findNextPaidTelemedicine(appointments);
        if (!nextTele) return null;
        return (
          <div className="mt-6 overflow-hidden rounded-card border-2 border-emerald-200 bg-clinical-surface p-6 text-clinical-text shadow-clinical-md">
            <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-800">
                    <span className="h-2 w-2 rounded-full bg-emerald-600 animate-pulse" />
                    TELECONSULTA PAGADA Y CONFIRMADA
                  </span>
                  <span className="rounded-full border border-slate-200 bg-clinical-muted px-2.5 py-0.5 text-xs font-semibold text-clinical-subtext">
                    Box Virtual Cifrado (Ley 21.541)
                  </span>
                </div>

                <h2 className="text-xl sm:text-2xl font-black text-clinical-text tracking-tight flex items-center gap-2.5">
                  <VideoCamera size={28} weight="fill" className="text-clinical-primary" aria-hidden="true" />
                  <span>Videoconsulta Activa: {nextTele.patient_name}</span>
                </h2>

                <p className="text-sm text-clinical-subtext max-w-2xl leading-relaxed">
                  El paciente <strong className="text-clinical-text">{nextTele.patient_name} (RUT {nextTele.patient_rut})</strong> tiene cita pagada y confirmada para el bloque{' '}
                  <strong className="font-mono text-clinical-text">
                    {new Date(nextTele.slot_start).toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' })}
                  </strong>.
                </p>

                <div className="flex flex-wrap items-center gap-4 pt-1 font-mono text-xs text-clinical-subtext">
                  <span className="flex items-center gap-1.5">
                    <Clock size={16} className="text-clinical-primary" aria-hidden="true" />
                    Pago Validado · Telemedicina
                  </span>
                  <span className="flex items-center gap-1.5">
                    <LockKey size={16} className="text-clinical-accent" aria-hidden="true" />
                    Sala Cifrada: {nextTele.webrtc_room_token}
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row md:flex-col gap-2.5 shrink-0">
                <Link
                  href={`/teleconsulta/${nextTele.webrtc_room_token}?appointmentId=${nextTele.id}`}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-control bg-clinical-primary px-6 text-sm font-bold text-white shadow-sm hover:bg-clinical-primary-hover active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent focus-visible:ring-offset-2"
                >
                  <VideoCamera size={20} weight="bold" aria-hidden="true" />
                  <span>Iniciar Videollamada</span>
                </Link>
                <p className="text-xs text-center text-clinical-subtext">
                  Apertura de box con ficha clínica y receta FEA
                </p>
              </div>
            </div>
          </div>
        );
      })()}

      {/* KPIs del Turno */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-card border border-amber-200 bg-amber-50/50 p-5 shadow-xs">
          <p className="text-xs font-semibold text-amber-900">En sala de espera</p>
          <p className="mt-2 font-mono text-2xl font-extrabold text-amber-900">{waitingCount}</p>
          <p className="mt-1 text-xs text-amber-800">Confirmados en recepción</p>
        </div>
        <div className="rounded-card border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Pacientes agendados</p>
          <p className="mt-2 font-mono text-2xl font-extrabold text-slate-900">
            {appointments.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Presenciales y telemedicina</p>
        </div>
        <div className="rounded-card border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Atenciones completadas</p>
          <p className="mt-2 font-mono text-2xl font-extrabold text-emerald-700">
            {completedCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">Con ficha clínica resguardada</p>
        </div>
        <div className="rounded-card border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Días de atención activos</p>
          <p className="mt-2 font-mono text-2xl font-extrabold text-medical-teal">
            {activeDaysCount} días/sem
          </p>
          <p className="mt-1 text-xs text-slate-500">Bloques de 30 minutos</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('agenda')}
          className={`inline-flex min-h-[42px] items-center gap-2 rounded-control px-4 text-sm font-bold transition-all ${
            activeTab === 'agenda'
              ? 'bg-emerald-700 text-white shadow-xs'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <CalendarCheck size={18} weight="bold" />
          Agenda del Día ({appointments.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('horarios')}
          className={`inline-flex min-h-[42px] items-center gap-2 rounded-control px-4 text-sm font-bold transition-all ${
            activeTab === 'horarios'
              ? 'bg-emerald-700 text-white shadow-xs'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <SlidersHorizontal size={18} weight="bold" />
          Configurar Mis Bloques y Horarios
        </button>
      </div>

      {/* ===================== TAB 1: AGENDA DEL DÍA ===================== */}
      {activeTab === 'agenda' && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className={selectedAppointment ? 'lg:col-span-7 space-y-3' : 'lg:col-span-12 space-y-3'}>
            {sortedAppointments.map((appt) => {
              const isWaiting = appt.status === 'CHECKED_IN';
              const isSelected = selectedAppointment?.id === appt.id;
              return (
                <div
                  key={appt.id}
                  className={`rounded-card border p-5 transition-all ${
                    isSelected
                      ? 'border-emerald-500 bg-emerald-50/30 ring-1 ring-emerald-500'
                      : isWaiting
                      ? 'border-amber-300 bg-amber-50/30 shadow-clinical-sm'
                      : 'border-slate-200 bg-white shadow-xs'
                  }`}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 font-mono text-sm font-extrabold text-slate-900">
                          <Clock size={14} className="text-medical-teal" />
                          {formatTime(appt.slot_start)} - {formatTime(appt.slot_end)}
                        </span>
                        {isWaiting && (
                          <span className="rounded-full bg-amber-100 border border-amber-300 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                            En sala de espera
                          </span>
                        )}
                        {appt.status === 'COMPLETED' && (
                          <span className="rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-xs font-bold text-sky-800">
                            Atendida
                          </span>
                        )}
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

                      <p className="mt-2 flex items-center gap-1.5 text-base font-bold text-slate-900">
                        <UserCircle size={18} className="text-slate-400" />
                        {appt.patient_name}
                        <span className="font-mono text-xs font-normal text-slate-500">
                          ({formatRut(appt.patient_rut)})
                        </span>
                      </p>

                      <p className="mt-1 text-xs text-slate-600">
                        Pago:{' '}
                        <strong
                          className={
                            appt.payment_status === 'PAID' ? 'text-emerald-700' : 'text-amber-700'
                          }
                        >
                          {appt.payment_status === 'PAID' ? 'Verificado' : 'Pendiente'}
                        </strong>{' '}
                        ({PAYMENT_METHOD_LABELS[appt.payment_method] || appt.payment_method} ·{' '}
                        {formatClp(appt.copay_amount)})
                        {appt.payment_receipt_number ? ` · Folio ${appt.payment_receipt_number}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedAppointment(appt)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-control bg-emerald-700 px-3.5 text-xs font-bold text-white hover:bg-emerald-800"
                      >
                        <FileText size={15} weight="bold" />
                        Atender / Ficha Clínica
                      </button>

                      {appt.modality === 'TELEMEDICINE' && !institution.scheduling_only && isActivePaidTelemedicine(appt) && (
                        <Link
                          href={`/teleconsulta/${appt.webrtc_room_token}?appointmentId=${appt.id}`}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control bg-clinical-primary px-4 text-xs font-bold text-white shadow-xs hover:bg-clinical-primary-hover active:scale-[0.98] transition-all"
                        >
                          <VideoCamera size={16} weight="bold" />
                          Iniciar Videoconsulta
                        </Link>
                      )}

                      {appt.status !== 'COMPLETED' && appt.status !== 'NO_SHOW' && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(appt, 'NO_SHOW')}
                          className="inline-flex min-h-[38px] items-center rounded-control border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                        >
                          No asistió
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Panel lateral de Ficha Clínica + Receta FEA para atención presencial directa */}
          {selectedAppointment && (
            <div className="lg:col-span-5 space-y-3">
              <div className="flex items-center justify-between rounded-control border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-950">
                <div>
                  <p className="font-bold">Atendiendo a: {selectedAppointment.patient_name}</p>
                  <p className="font-mono text-[11px] text-emerald-800">
                    RUT {formatRut(selectedAppointment.patient_rut)} ·{' '}
                    {selectedAppointment.modality === 'IN_PERSON'
                      ? 'Consulta Presencial'
                      : 'Telemedicina'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedAppointment(null)}
                  className="rounded p-1 text-emerald-800 hover:bg-emerald-100"
                >
                  <X size={16} />
                </button>
              </div>

              <ClinicalRecordPanel
                appointmentId={selectedAppointment.id}
                patientId={selectedAppointment.patient_id}
                onRecordSealed={() => handleStatusChange(selectedAppointment, 'COMPLETED')}
              />
            </div>
          )}
        </div>
      )}

      {/* ===================== TAB 2: CONFIGURACIÓN DE HORARIOS ===================== */}
      {activeTab === 'horarios' && (
        <div className="mt-6 rounded-card border border-slate-200 bg-white p-6 shadow-clinical-sm">
          <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Disponibilidad Semanal de Bloques
              </h2>
              <p className="text-xs text-slate-500">
                Define tus días, horarios y modalidad de atención. Los cambios se reflejan en el directorio y en recepción.
              </p>
            </div>
            <button
              type="button"
              disabled={savingSchedule}
              onClick={handleSaveSchedule}
              className="inline-flex min-h-[42px] items-center justify-center rounded-control bg-emerald-700 px-5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {savingSchedule ? 'Guardando...' : 'Guardar Horarios'}
            </button>
          </div>

          <div className="mt-4 divide-y divide-slate-100">
            {schedule.map((day) => (
              <div
                key={day.day_of_week}
                className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <label className="inline-flex items-center gap-3 min-w-[140px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={day.active}
                    onChange={(e) =>
                      updateScheduleDay(day.day_of_week, { active: e.target.checked })
                    }
                    className="h-4 w-4 rounded text-emerald-600"
                  />
                  <span className={`text-sm font-bold ${day.active ? 'text-slate-900' : 'text-slate-400'}`}>
                    {DAY_NAMES[day.day_of_week] || `Día ${day.day_of_week}`}
                  </span>
                </label>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="text-slate-500">Desde</span>
                    <input
                      type="time"
                      disabled={!day.active}
                      value={day.start_time}
                      onChange={(e) =>
                        updateScheduleDay(day.day_of_week, { start_time: e.target.value })
                      }
                      className="rounded-control border border-slate-300 px-2.5 py-1.5 font-mono text-xs disabled:bg-slate-100"
                    />
                  </div>

                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="text-slate-500">Hasta</span>
                    <input
                      type="time"
                      disabled={!day.active}
                      value={day.end_time}
                      onChange={(e) =>
                        updateScheduleDay(day.day_of_week, { end_time: e.target.value })
                      }
                      className="rounded-control border border-slate-300 px-2.5 py-1.5 font-mono text-xs disabled:bg-slate-100"
                    />
                  </div>

                  <select
                    disabled={!day.active}
                    value={day.slot_minutes}
                    onChange={(e) =>
                      updateScheduleDay(day.day_of_week, { slot_minutes: Number(e.target.value) })
                    }
                    className="rounded-control border border-slate-300 px-2.5 py-1.5 text-xs disabled:bg-slate-100"
                  >
                    <option value={20}>Bloques de 20 min</option>
                    <option value={30}>Bloques de 30 min</option>
                    <option value={45}>Bloques de 45 min</option>
                  </select>

                  <select
                    disabled={!day.active}
                    value={institution.scheduling_only ? 'IN_PERSON' : day.modality}
                    onChange={(e) =>
                      updateScheduleDay(day.day_of_week, {
                        modality: e.target.value as ProviderScheduleDay['modality'],
                      })
                    }
                    className="rounded-control border border-slate-300 px-2.5 py-1.5 text-xs disabled:bg-slate-100"
                  >
                    <option value="IN_PERSON">Solo Presencial</option>
                    {!institution.scheduling_only && (
                      <>
                        <option value="TELEMEDICINE">Solo Telemedicina</option>
                        <option value="BOTH">Presencial y Telemedicina</option>
                      </>
                    )}
                  </select>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
