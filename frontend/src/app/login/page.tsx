'use client';

import Link from 'next/link';
import {
  ArrowRight,
  FirstAidKit,
  LockKey,
  ShieldCheck,
  Stethoscope,
  User,
  WarningCircle,
} from '@phosphor-icons/react';

export default function LoginHubPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      {/* Encabezado Institucional de Seguridad */}
      <div className="text-center">
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-control bg-clinical-muted text-clinical-primary mb-3">
          <ShieldCheck size={28} weight="bold" aria-hidden="true" />
        </span>
        <h1 className="text-3xl font-bold tracking-tight text-clinical-text sm:text-4xl">
          Portales de Acceso Clínico Segregado
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-base text-clinical-subtext">
          Conforme a la <strong className="text-clinical-text">Ley 20.584</strong>,{' '}
          <strong className="text-clinical-text">Ley 21.719</strong> y{' '}
          <strong className="text-clinical-text">Ley 21.541</strong>, los accesos a MedicApp se encuentran
          estrictamente desacoplados por perfil de responsabilidad para proteger la confidencialidad de datos sensibles de salud.
        </p>
      </div>

      {/* Grid de 3 Portales Segregados */}
      <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
        {/* 1. Portal Pacientes */}
        <div className="flex flex-col justify-between rounded-card border-2 border-clinical-border bg-clinical-surface p-6 transition-all hover:border-clinical-primary hover:shadow-md">
          <div>
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-control bg-teal-50 text-clinical-primary">
              <User size={22} weight="bold" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-xl font-bold text-clinical-text">Portal Pacientes</h2>
            <p className="mt-2 text-sm text-clinical-subtext">
              Para usuarios y familias de la Región de Ñuble. Agendamiento de horas, telemedicina inmediata y ejercicio de derechos ARCO+P.
            </p>
            <div className="mt-4 space-y-1.5 text-xs text-clinical-muted-dark border-t border-clinical-border pt-3">
              <p className="flex items-center gap-1.5 font-medium text-slate-700">
                <span className="h-1.5 w-1.5 rounded-full bg-clinical-primary"></span>
                Autenticación RUT Módulo 11
              </p>
              <p className="flex items-center gap-1.5 font-medium text-slate-700">
                <span className="h-1.5 w-1.5 rounded-full bg-clinical-primary"></span>
                Cifrado en tránsito TLS 1.3
              </p>
            </div>
          </div>
          <div className="mt-6 pt-2">
            <Link
              href="/login/paciente"
              className="inline-flex w-full min-h-[44px] items-center justify-center gap-2 rounded-control bg-clinical-primary px-4 text-sm font-semibold text-white transition-transform hover:bg-clinical-primary-hover active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent focus-visible:ring-offset-2"
            >
              Ingresar como Paciente
              <ArrowRight size={16} weight="bold" />
            </Link>
          </div>
        </div>

        {/* 2. Portal Prestadores Médicos RNPI */}
        <div className="flex flex-col justify-between rounded-card border-2 border-clinical-primary/40 bg-clinical-surface p-6 shadow-sm transition-all hover:border-clinical-primary hover:shadow-md relative">
          <div className="absolute -top-3 right-4 rounded-full bg-clinical-primary px-2.5 py-0.5 text-xs font-bold text-white uppercase tracking-wider">
            2FA Mandatorio
          </div>
          <div>
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-control bg-emerald-50 text-emerald-700">
              <Stethoscope size={22} weight="bold" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-xl font-bold text-clinical-text">Médicos RNPI</h2>
            <p className="mt-2 text-sm text-clinical-subtext">
              Exclusivo para facultativos inscritos en la Superintendencia de Salud. Ficha clínica WORM y emisión de recetas HL7 FHIR con FEA.
            </p>
            <div className="mt-4 space-y-1.5 text-xs text-clinical-muted-dark border-t border-clinical-border pt-3">
              <p className="flex items-center gap-1.5 font-medium text-slate-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-600"></span>
                Segundo factor 2FA TOTP (RFC 6238)
              </p>
              <p className="flex items-center gap-1.5 font-medium text-slate-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-600"></span>
                Firma Electrónica Avanzada (Ley 19.799)
              </p>
            </div>
          </div>
          <div className="mt-6 pt-2">
            <Link
              href="/login/medico"
              className="inline-flex w-full min-h-[44px] items-center justify-center gap-2 rounded-control bg-emerald-700 px-4 text-sm font-semibold text-white transition-transform hover:bg-emerald-800 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent focus-visible:ring-offset-2"
            >
              Ingresar como Médico
              <ArrowRight size={16} weight="bold" />
            </Link>
          </div>
        </div>

        {/* 3. Portal Auditoría & DPO */}
        <div className="flex flex-col justify-between rounded-card border-2 border-clinical-border bg-clinical-surface p-6 transition-all hover:border-slate-800 hover:shadow-md">
          <div>
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-control bg-blue-50 text-clinical-accent">
              <LockKey size={22} weight="bold" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-xl font-bold text-clinical-text">Auditoría / DPO</h2>
            <p className="mt-2 text-sm text-clinical-subtext">
              Oficial de Protección de Datos y administradores clínicos. Gestión de trazabilidad ANCI/CSIRT y resolución formal ARCO+P.
            </p>
            <div className="mt-4 space-y-1.5 text-xs text-clinical-muted-dark border-t border-clinical-border pt-3">
              <p className="flex items-center gap-1.5 font-medium text-slate-700">
                <span className="h-1.5 w-1.5 rounded-full bg-clinical-accent"></span>
                Logs inmutables SHA-256 (Ley 21.663)
              </p>
              <p className="flex items-center gap-1.5 font-medium text-slate-700">
                <span className="h-1.5 w-1.5 rounded-full bg-clinical-accent"></span>
                Custodia WORM 15 años (D.S. 41)
              </p>
            </div>
          </div>
          <div className="mt-6 pt-2">
            <Link
              href="/login/admin"
              className="inline-flex w-full min-h-[44px] items-center justify-center gap-2 rounded-control bg-slate-900 px-4 text-sm font-semibold text-white transition-transform hover:bg-slate-800 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent focus-visible:ring-offset-2"
            >
              Portal Auditoría DPO
              <ArrowRight size={16} weight="bold" />
            </Link>
          </div>
        </div>
      </div>

      {/* Nota de advertencia de Ciberseguridad */}
      <div className="mt-10 rounded-control border border-amber-300 bg-amber-50/80 p-4 text-xs text-amber-900 flex items-start gap-3">
        <WarningCircle size={20} weight="bold" className="shrink-0 text-amber-700 mt-0.5" />
        <div>
          <p className="font-bold">Aviso Legal y de Ciberseguridad (Ley 21.663 ANCI / Ley 21.719)</p>
          <p className="mt-0.5 text-amber-800">
            Cualquier intento de acceso no autorizado, elusión de 2FA o manipulación de registros clínicos es registrado de forma inmutable bajo sellado criptográfico SHA-256 e informado automáticamente a la Agencia Nacional de Ciberseguridad (ANCI).
          </p>
        </div>
      </div>
    </div>
  );
}
