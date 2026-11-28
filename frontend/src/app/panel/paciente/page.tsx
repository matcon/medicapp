'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Buildings,
  CalendarCheck,
  CheckCircle,
  LockKey,
  QrCode,
  Receipt,
  Stethoscope,
  User,
  VideoCamera,
} from '@phosphor-icons/react';
import { EnrichedAppointment, medicAppApi } from '@/lib/api';
import { DEMO_STORE_EVENT, PAYMENT_METHOD_LABELS } from '@/lib/demoStore';
import { formatRut } from '@/lib/rut';
import { useAuth } from '@/context/AuthContext';

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('es-CL', {
    day: '2-digit',
    month: 'short',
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

export default function PanelPacientePage() {
  const { user, isAuthenticated, isPatient, institution, loginAsDemoPatient } = useAuth();
  const [appointments, setAppointments] = useState<EnrichedAppointment[]>([]);

  async function loadAppointments() {
    const all = await medicAppApi.listEnrichedAppointments();
    if (user?.rut) {
      const cleanUserRut = user.rut.replace(/\./g, '').toUpperCase();
      const mine = all.filter(
        (a) => a.patient_rut.replace(/\./g, '').toUpperCase() === cleanUserRut
      );
      setAppointments(mine.length > 0 ? mine : all.slice(0, 2));
    } else {
      setAppointments(all.slice(0, 2));
    }
  }

  useEffect(() => {
    loadAppointments();
    const onSync = () => loadAppointments();
    window.addEventListener(DEMO_STORE_EVENT, onSync);
    return () => window.removeEventListener(DEMO_STORE_EVENT, onSync);
  }, [user]);

  if (!isAuthenticated || !isPatient) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-card border border-teal-200 bg-white p-8 shadow-clinical-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-teal-50 text-medical-teal">
            <User size={28} weight="bold" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">Mi Portal de Paciente</h1>
          <p className="mt-2 text-sm text-slate-600">
            Inicia sesión para consultar tus horas reservadas, comprobantes de pago y acceso a tus consultas.
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={async () => {
                await loginAsDemoPatient();
              }}
              className="inline-flex min-h-[44px] items-center justify-center rounded-control bg-medical-teal px-5 text-sm font-semibold text-white hover:bg-teal-700"
            >
              Ingresar como Paciente Demo (1 Clic)
            </button>
            <Link
              href="/login/paciente"
              className="inline-flex min-h-[44px] items-center justify-center rounded-control border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Iniciar Sesión con RUT
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 rounded-card border border-slate-200 bg-white p-6 shadow-clinical-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-medical-teal">
            Portal del Paciente
          </p>
          <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
            Hola, {user?.first_name} {user?.last_name}
          </h1>
          <p className="text-xs text-slate-500 font-mono">
            RUT {formatRut(user?.rut || '')} · {user?.email}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/directorio"
            className="inline-flex min-h-[42px] items-center gap-2 rounded-control bg-medical-teal px-4 text-xs font-bold text-white hover:bg-teal-700"
          >
            <CalendarCheck size={16} weight="bold" />
            Agendar Nueva Hora
          </Link>
          <Link
            href="/farmacia/validar"
            className="inline-flex min-h-[42px] items-center gap-2 rounded-control border border-slate-300 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <QrCode size={16} weight="bold" />
            Mis Recetas
          </Link>
          <Link
            href="/privacidad/arco"
            className="inline-flex min-h-[42px] items-center gap-2 rounded-control border border-slate-300 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <LockKey size={16} weight="bold" />
            Mis Datos (Ley 21.719)
          </Link>
        </div>
      </div>

      {/* Banner Destacado de Videollamada Médica en Vivo */}
      {!institution.scheduling_only && (() => {
        const nextTele = appointments.find(
          (a) => a.modality === 'TELEMEDICINE' && a.status !== 'CANCELLED' && a.status !== 'COMPLETED'
        );
        const targetRoom = nextTele?.webrtc_room_token || 'room-nuble-2026';
        const targetApptId = nextTele?.id || 'd1111111-1111-4111-8111-111111111111';
        const doctorName = nextTele?.provider_name || 'Dr. Matías Contreras Lagos';
        const doctorRnpi = nextTele?.provider_rnpi || 'RNPI-778924';
        const specialty = nextTele?.specialty_name || 'Medicina General y Telemedicina';
        return (
          <div className="mt-6 overflow-hidden rounded-card border-2 border-teal-200 bg-clinical-surface p-6 text-clinical-text shadow-clinical-md">
            <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-800">
                    <span className="h-2 w-2 rounded-full bg-emerald-600 animate-pulse" />
                    SALA DE TELEMEDICINA ACTIVA
                  </span>
                  <span className="rounded-full border border-slate-200 bg-clinical-muted px-2.5 py-0.5 text-xs font-semibold text-clinical-subtext">
                    Videoconsulta Privada (Ley 21.541)
                  </span>
                </div>

                <h2 className="text-xl sm:text-2xl font-black text-clinical-text tracking-tight flex items-center gap-2.5">
                  <VideoCamera size={28} weight="fill" className="text-clinical-primary" aria-hidden="true" />
                  <span>Videoconsulta con {doctorName}</span>
                </h2>

                <p className="text-sm text-clinical-subtext max-w-2xl leading-relaxed">
                  Su médico tratante <strong className="text-clinical-text">{doctorName} ({doctorRnpi})</strong> tiene su box virtual disponible para atención inmediata por telemedicina. Conéctese para realizar la videoconsulta y recibir su receta electrónica con FEA.
                </p>

                <div className="flex flex-wrap items-center gap-4 pt-1 font-mono text-xs text-clinical-subtext">
                  <span className="flex items-center gap-1.5">
                    <Stethoscope size={16} className="text-clinical-primary" aria-hidden="true" />
                    {specialty}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <LockKey size={16} className="text-clinical-accent" aria-hidden="true" />
                    Sala Cifrada: {targetRoom}
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row md:flex-col gap-2.5 shrink-0">
                <Link
                  href={`/teleconsulta/${targetRoom}?appointmentId=${targetApptId}`}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-control bg-clinical-primary px-6 text-sm font-bold text-white shadow-sm hover:bg-clinical-primary-hover active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent focus-visible:ring-offset-2"
                >
                  <VideoCamera size={20} weight="bold" aria-hidden="true" />
                  <span>Entrar a Videollamada</span>
                </Link>
                <p className="text-xs text-center text-clinical-subtext">
                  Cámara y micrófono cifrados de punto a punto
                </p>
              </div>
            </div>
          </div>
        );
      })()}

      <h2 className="mt-8 text-lg font-bold text-slate-900">Mis Horas Médicas y Comprobantes</h2>

      <div className="mt-4 space-y-4">
        {appointments.map((appt) => (
          <div
            key={appt.id}
            className="flex flex-col gap-4 rounded-card border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm font-extrabold text-slate-900">
                  {formatDateTime(appt.slot_start)}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                  <CheckCircle size={13} weight="bold" />
                  {appt.status === 'CHECKED_IN'
                    ? 'En sala de espera'
                    : appt.status === 'COMPLETED'
                    ? 'Atendida'
                    : 'Confirmada'}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                  {appt.modality === 'TELEMEDICINE' ? (
                    <>
                      <VideoCamera size={13} className="text-medical-blue" />
                      Telemedicina
                    </>
                  ) : (
                    <>
                      <Buildings size={13} className="text-amber-700" />
                      Presencial
                    </>
                  )}
                </span>
              </div>

              <p className="flex items-center gap-1.5 text-base font-bold text-slate-900">
                <Stethoscope size={16} className="text-medical-teal" />
                {appt.provider_name}
                <span className="text-xs font-normal text-slate-500">· {appt.specialty_name}</span>
              </p>

              <p className="flex items-center gap-1.5 text-xs text-slate-600">
                <Receipt size={14} className="text-emerald-600" />
                {PAYMENT_METHOD_LABELS[appt.payment_method] || appt.payment_method} ·{' '}
                <strong>{formatClp(appt.copay_amount)}</strong>
                {appt.payment_receipt_number ? ` · Comprobante ${appt.payment_receipt_number}` : ''}
              </p>
            </div>

            <div>
              {appt.modality === 'TELEMEDICINE' && !institution.scheduling_only ? (
                <Link
                  href={`/teleconsulta/${appt.webrtc_room_token || 'room-nuble-2026'}?appointmentId=${appt.id}`}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-control bg-clinical-primary px-5 text-xs font-bold text-white shadow-sm hover:bg-clinical-primary-hover active:scale-95 transition-all"
                >
                  <VideoCamera size={18} weight="bold" className="animate-pulse" />
                  Iniciar / Entrar a Videoconsulta
                </Link>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-control bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700">
                  <Buildings size={14} />
                  Presentarse en {institution.name}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
