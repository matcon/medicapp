'use client';

import Link from 'next/link';
import {
  ArrowRight,
  Buildings,
  FirstAidKit,
  LockKey,
  ShieldCheck,
  Stethoscope,
  User,
} from '@phosphor-icons/react';

export default function LoginHubPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      {/* Encabezado Institucional */}
      <div className="text-center">
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-control bg-teal-50 text-medical-teal mb-3 border border-teal-200">
          <ShieldCheck size={28} weight="bold" aria-hidden="true" />
        </span>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          Portales de Acceso MedicApp
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-base text-slate-600">
          Selecciona tu perfil de acceso. Cada portal está separado según tu rol para resguardar la privacidad de los datos clínicos conforme a la normativa sanitaria chilena (Leyes 20.584, 21.541 y 21.719).
        </p>
      </div>

      {/* Grid de 5 Portales por Rol RBAC */}
      <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {/* 1. Portal Pacientes */}
        <div className="flex flex-col justify-between rounded-card border-2 border-slate-200 bg-white p-6 shadow-clinical-sm transition-all hover:border-medical-teal hover:shadow-clinical-md">
          <div>
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-control bg-teal-50 text-medical-teal">
              <User size={22} weight="bold" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-slate-900">Portal Pacientes</h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Reserva horas presenciales o por telemedicina, revisa tus citas y accede a tus recetas y comprobantes.
            </p>
            <div className="mt-4 space-y-1.5 text-xs text-slate-600 border-t border-slate-100 pt-3">
              <p className="flex items-center gap-1.5 font-medium">
                <span className="h-1.5 w-1.5 rounded-full bg-medical-teal" />
                Ingreso con RUT o ClaveÚnica OIDC
              </p>
              <p className="flex items-center gap-1.5 font-medium">
                <span className="h-1.5 w-1.5 rounded-full bg-medical-teal" />
                Mis horas y recetas digitales
              </p>
            </div>
          </div>
          <div className="mt-6 pt-2">
            <Link
              href="/login/paciente"
              className="inline-flex w-full min-h-[44px] items-center justify-center gap-2 rounded-control bg-medical-teal px-4 text-sm font-semibold text-white transition-all hover:bg-teal-700 active:scale-[0.98]"
            >
              Ingresar
              <ArrowRight size={16} weight="bold" />
            </Link>
          </div>
        </div>

        {/* 2. Portal Recepción / Institución (B2B) */}
        <div className="relative flex flex-col justify-between rounded-card border-2 border-amber-300/80 bg-white p-6 shadow-clinical-sm transition-all hover:border-amber-500 hover:shadow-clinical-md">
          <div className="absolute -top-3 right-4 rounded-full bg-amber-800 px-2.5 py-0.5 text-[10px] font-bold text-white uppercase tracking-wider">
            Clínicas y Centros
          </div>
          <div>
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-control bg-amber-50 text-amber-700">
              <Buildings size={22} weight="bold" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-slate-900">Recepción / Secretaría</h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Agendamiento presencial en mesón, consulta de bloques médicos, cobro en efectivo o tarjeta y control de sala de espera.
            </p>
            <div className="mt-4 space-y-1.5 text-xs text-slate-600 border-t border-slate-100 pt-3">
              <p className="flex items-center gap-1.5 font-medium">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-600" />
                Modo Solo Agendamiento o Suite
              </p>
              <p className="flex items-center gap-1.5 font-medium">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-600" />
                Constancia de pago y caja diaria
              </p>
            </div>
          </div>
          <div className="mt-6 pt-2">
            <Link
              href="/login/recepcion"
              className="inline-flex w-full min-h-[44px] items-center justify-center gap-2 rounded-control bg-amber-800 px-4 text-sm font-semibold text-white transition-all hover:bg-amber-900 active:scale-[0.98]"
            >
              Portal Recepción
              <ArrowRight size={16} weight="bold" />
            </Link>
          </div>
        </div>

        {/* 3. Portal Prestadores Médicos RNPI */}
        <div className="relative flex flex-col justify-between rounded-card border-2 border-emerald-200 bg-white p-6 shadow-clinical-sm transition-all hover:border-emerald-600 hover:shadow-clinical-md">
          <div className="absolute -top-3 right-4 rounded-full bg-emerald-700 px-2.5 py-0.5 text-[10px] font-bold text-white uppercase tracking-wider">
            Acreditado RNPI
          </div>
          <div>
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-control bg-emerald-50 text-emerald-700">
              <Stethoscope size={22} weight="bold" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-slate-900">Panel Médico</h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Agenda del día, pacientes en sala de espera, configuración de horarios, ficha clínica y receta con Firma Electrónica.
            </p>
            <div className="mt-4 space-y-1.5 text-xs text-slate-600 border-t border-slate-100 pt-3">
              <p className="flex items-center gap-1.5 font-medium">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                Acceso protegido en 2 pasos
              </p>
              <p className="flex items-center gap-1.5 font-medium">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                Receta Electrónica (Ley 19.799)
              </p>
            </div>
          </div>
          <div className="mt-6 pt-2">
            <Link
              href="/login/medico"
              className="inline-flex w-full min-h-[44px] items-center justify-center gap-2 rounded-control bg-emerald-700 px-4 text-sm font-semibold text-white transition-all hover:bg-emerald-800 active:scale-[0.98]"
            >
              Portal Médico
              <ArrowRight size={16} weight="bold" />
            </Link>
          </div>
        </div>

        {/* 4. Portal Farmacia (Químico Farmacéutico — UC-08) */}
        <div className="relative flex flex-col justify-between rounded-card border-2 border-indigo-200 bg-white p-6 shadow-clinical-sm transition-all hover:border-indigo-700 hover:shadow-clinical-md">
          <div className="absolute -top-3 right-4 rounded-full bg-indigo-700 px-2.5 py-0.5 text-[10px] font-bold text-white uppercase tracking-wider">
            Dispensación QR
          </div>
          <div>
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-control bg-indigo-50 text-indigo-700">
              <FirstAidKit size={22} weight="bold" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-slate-900">Portal Farmacia</h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Validación criptográfica de Receta Electrónica FEA por código QR y registro nominativo de dispensación única.
            </p>
            <div className="mt-4 space-y-1.5 text-xs text-slate-600 border-t border-slate-100 pt-3">
              <p className="flex items-center gap-1.5 font-medium">
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-700" />
                Rol RBAC Químico Farmacéutico
              </p>
              <p className="flex items-center gap-1.5 font-medium">
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-700" />
                Anti-doble dispensación (D.S. 58)
              </p>
            </div>
          </div>
          <div className="mt-6 pt-2">
            <Link
              href="/login/farmacia"
              className="inline-flex w-full min-h-[44px] items-center justify-center gap-2 rounded-control bg-indigo-700 px-4 text-sm font-semibold text-white transition-all hover:bg-indigo-800 active:scale-[0.98]"
            >
              Portal Farmacia
              <ArrowRight size={16} weight="bold" />
            </Link>
          </div>
        </div>

        {/* 5. Portal Administración & Privacidad */}
        <div className="flex flex-col justify-between rounded-card border-2 border-slate-200 bg-white p-6 shadow-clinical-sm transition-all hover:border-slate-800 hover:shadow-clinical-md">
          <div>
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-control bg-slate-100 text-slate-800">
              <LockKey size={22} weight="bold" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-slate-900">Privacidad y Auditoría</h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Encargado de Protección de Datos y dirección clínica. Seguimiento de solicitudes ARCO+P y registro de trazabilidad.
            </p>
            <div className="mt-4 space-y-1.5 text-xs text-slate-600 border-t border-slate-100 pt-3">
              <p className="flex items-center gap-1.5 font-medium">
                <span className="h-1.5 w-1.5 rounded-full bg-slate-800" />
                Cumplimiento Ley 21.719
              </p>
              <p className="flex items-center gap-1.5 font-medium">
                <span className="h-1.5 w-1.5 rounded-full bg-slate-800" />
                Resguardo legal de 15 años (D.S. 41)
              </p>
            </div>
          </div>
          <div className="mt-6 pt-2">
            <Link
              href="/login/admin"
              className="inline-flex w-full min-h-[44px] items-center justify-center gap-2 rounded-control bg-slate-900 px-4 text-sm font-semibold text-white transition-all hover:bg-slate-800 active:scale-[0.98]"
            >
              Portal Auditoría
              <ArrowRight size={16} weight="bold" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
