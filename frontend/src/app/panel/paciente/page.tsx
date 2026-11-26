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

      {/* Journey del paciente */}
      <div className="mt-6 rounded-2xl border border-teal-200 bg-teal-50/60 p-6">
        <p className="text-xs font-bold uppercase tracking-widest text-teal-700 mb-4">Cómo funciona tu consulta por telemedicina</p>
        <div className="grid gap-4 sm:grid-cols-4">
          {[
            { step: '1', title: 'Agendas en línea', desc: 'Elige médico, especialidad y hora disponible en la agenda pública. Sin llamar, sin esperar.', href: '/agenda/centro-medico-iachi-chillan', action: 'Ir a la agenda →' },
            { step: '2', title: 'Recibes el link', desc: 'Te llega un correo de confirmación con el link único de tu videoconsulta y los datos del médico.' },
            { step: '3', title: 'Haces clic en la fecha', desc: 'El día de tu hora, abres el link del correo. No necesitas instalar nada — funciona desde el navegador.' },
            { step: '4', title: 'Atención en video seguro', desc: 'Ingresas a la sala con tu médico. La llamada es cifrada E2EE (Ley 21.541). Puedes recibir tu receta digital al finalizar.', href: '/teleconsulta/room-demo-2026', action: 'Ver sala demo →' },
          ].map((s) => (
            <div key={s.step} className="bg-white rounded-xl border border-teal-200 p-4 flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-teal-700 text-xs font-black text-white shrink-0">{s.step}</span>
                <p className="text-sm font-bold text-slate-900">{s.title}</p>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{s.desc}</p>
              {s.href && s.action && (
                <Link href={s.href} className="text-xs font-semibold text-teal-700 hover:underline mt-auto">{s.action}</Link>
              )}
            </div>
          ))}
        </div>
      </div>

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
                  href={`/teleconsulta/${appt.webrtc_room_token || 'room-nuble-2026'}`}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-control bg-medical-blue px-4 text-xs font-bold text-white hover:bg-sky-600"
                >
                  <VideoCamera size={16} weight="bold" />
                  Ingresar a Videoconsulta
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
