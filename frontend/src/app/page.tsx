'use client';

import Link from 'next/link';
import {
  ArrowRight,
  CalendarCheck,
  CheckCircle,
  FileLock,
  LockKey,
  Pulse,
  QrCode,
  SealCheck,
  ShieldCheck,
  Stethoscope,
  VideoCamera,
} from '@phosphor-icons/react';

const METRICS = [
  {
    value: '28% → 11.2%',
    label: 'Reducción de Inasistencia (No-Show)',
    detail: 'Confirmación anticipada y recordatorios automáticos antes de la cita.',
    badge: 'Impacto Asistencial',
    accent: 'border-l-medical-teal',
  },
  {
    value: 'Sin Cruces',
    label: 'Reserva de Horas sin Solapamientos',
    detail: 'Cada bloque horario queda reservado de forma exclusiva mientras confirmas.',
    badge: 'Agenda Segura',
    accent: 'border-l-medical-blue',
  },
  {
    value: '15 Años',
    label: 'Resguardo Clínico Legal (D.S. 41)',
    detail: 'Resguardo inalterable y confidencial de la ficha clínica según normativa MINSAL.',
    badge: 'Legalidad Sanitaria',
    accent: 'border-l-purple-600',
  },
  {
    value: '< 1 Minuto',
    label: 'Agendamiento Rápido y Fluido',
    detail: 'Experiencia ágil para pacientes, médicos y recepción en clínicas de Ñuble.',
    badge: 'Experiencia Ágil',
    accent: 'border-l-emerald-600',
  },
];

const STEPS = [
  {
    step: '01',
    title: 'Búsqueda por Especialidad DEIS',
    subtitle: 'Filtro por Comuna y RNPI',
    description:
      'Accede al registro de especialistas acreditados en Chillán, San Carlos y la Región de Ñuble con verificación automática en la Superintendencia de Salud.',
    icon: Stethoscope,
    tag: 'Directorio Oficial DEIS',
  },
  {
    step: '02',
    title: 'Reserva Exclusiva por 10 Minutos',
    subtitle: 'Cupo Asegurado Mientras Confirmas',
    description:
      'Tu horario queda reservado exclusivamente para ti mientras confirmas tu copago online o en recepción presencial.',
    icon: CalendarCheck,
    tag: 'Reserva Garantizada',
  },
  {
    step: '03',
    title: 'Atención Presencial o Telemedicina y Receta Digital',
    subtitle: 'Videoconsulta Privada y Receta Válida en Farmacias',
    description:
      'Atiéndete presencialmente o por videoconsulta privada desde el navegador y recibe tu receta electrónica con Firma Electrónica Avanzada (Ley 19.799) y código QR.',
    icon: VideoCamera,
    tag: 'Receta con Código QR',
  },
];

const COMPLIANCE_ITEMS = [
  {
    law: 'Ley 21.719',
    scope: 'Protección de Datos Personales',
    authority: 'Agencia de Protección de Datos',
    detail:
      'Portal de derechos ARCO+P con respuesta en máximo 15 días hábiles y control transparente de tus datos.',
    badge: 'Privacidad por Diseño',
    cert: 'Ley Vigente',
  },
  {
    law: 'Ley 20.584 y D.S. 41',
    scope: 'Derechos del Paciente y Ficha Clínica',
    authority: 'Ministerio de Salud (MINSAL)',
    detail:
      'Consentimiento informado digital previo y resguardo confidencial e inalterable de la ficha clínica por 15 años.',
    badge: 'Custodia Sanitaria',
    cert: 'Resguardo 15 Años',
  },
  {
    law: 'Ley 21.541',
    scope: 'Telemedicina y Salud Digital',
    authority: 'Superintendencia de Salud',
    detail:
      'Médicos acreditados en el RNPI y videoconsultas privadas sin grabación de audio ni video.',
    badge: 'Secreto Médico',
    cert: 'Videoconsulta Privada',
  },
  {
    law: 'Ley 19.799',
    scope: 'Firma Electrónica Avanzada (FEA)',
    authority: 'Entidad Acreditadora MINECON',
    detail:
      'Recetas emitidas con principio activo oficial (DCI), Firma Electrónica Avanzada y código QR verificable en farmacias.',
    badge: 'Validez Legal Plena',
    cert: 'Firma Avanzada',
  },
  {
    law: 'Ley 21.663',
    scope: 'Ley Marco de Ciberseguridad',
    authority: 'ANCI / CSIRT de Salud',
    detail:
      'Registro auditable de accesos clínicos, verificación en dos pasos para médicos y protección avanzada de la información.',
    badge: 'Seguridad Crítica',
    cert: 'Seguridad Clínica',
  },
];

export default function HomePage() {
  return (
    <div className="relative">
      {/* Hero Section - Clinical Light */}
      <section className="relative overflow-hidden border-b border-slate-200/80 bg-gradient-to-b from-white/70 via-white/40 to-transparent backdrop-blur-[2px] py-16 sm:py-24">
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            {/* Columna Izquierda: Mensaje Central */}
            <div className="lg:col-span-7">
              {/* Badge de Acreditación Oficial */}
              <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50/80 px-3 py-1 text-xs font-semibold text-medical-teal shadow-xs">
                <span className="badge-rnpi-dot" aria-hidden="true">
                  <span />
                  <span />
                </span>
                <span>Plataforma de Salud Digital · Región de Ñuble · IACHI SpA</span>
              </div>

              <h1 className="mt-5 text-[clamp(2.1rem,4vw+0.75rem,3.5rem)] font-extrabold leading-[1.12] tracking-tight text-slate-900">
                Atención clínica de excelencia, <br className="hidden sm:inline" />
                <span className="bg-gradient-to-r from-medical-teal via-teal-700 to-medical-blue bg-clip-text text-transparent">
                  sin esperas ni cruces de horas.
                </span>
              </h1>

              <p className="mt-5 max-w-[56ch] text-lg text-slate-600 leading-relaxed">
                Plataforma integral para clínicas, médicos y pacientes de Ñuble: agendamiento presencial y online, gestión de recepción y caja, telemedicina privada y ficha clínica conforme a la normativa del MINSAL.
              </p>

              {/* Botones de Acción Rápida con Estilo Clinical Luxury */}
              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                <Link
                  href="/directorio"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-control bg-gradient-to-r from-medical-teal to-teal-700 px-6 text-base font-semibold text-white shadow-md shadow-teal-900/10 transition-all duration-150 hover:from-teal-700 hover:to-teal-800 hover:shadow-lg active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue focus-visible:ring-offset-2"
                >
                  <Stethoscope size={20} weight="bold" aria-hidden="true" />
                  <span>Buscar Especialista RNPI</span>
                  <ArrowRight size={18} weight="bold" aria-hidden="true" />
                </Link>

                <Link
                  href="/farmacia/validar"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-control border border-slate-300 bg-white px-5 text-base font-semibold text-slate-700 shadow-xs transition-colors duration-150 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue focus-visible:ring-offset-2"
                >
                  <QrCode size={20} weight="bold" aria-hidden="true" />
                  <span>Validar Receta Electrónica</span>
                </Link>

                <Link
                  href="/login"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-control border border-sky-200 bg-sky-50/70 px-4 text-sm font-semibold text-medical-blue hover:bg-sky-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue"
                  title="Acceder a Portales de Paciente, Recepción y Médico"
                >
                  <VideoCamera size={18} weight="bold" aria-hidden="true" />
                  <span className="hidden sm:inline">Portales Clínicos</span>
                </Link>
              </div>

              {/* Chips de Garantías Regulatorias */}
              <div className="mt-8 flex flex-wrap items-center gap-3 text-xs text-slate-500 font-medium">
                <span className="inline-flex items-center gap-1.5 text-slate-700">
                  <SealCheck size={16} weight="bold" className="text-emerald-600" />
                  <span>Superintendencia de Salud RNPI</span>
                </span>
                <span className="text-slate-300">•</span>
                <span className="inline-flex items-center gap-1.5 text-slate-700">
                  <ShieldCheck size={16} weight="bold" className="text-medical-teal" />
                  <span>Copago Fonasa Nivel A, B, C y D</span>
                </span>
                <span className="text-slate-300">•</span>
                <span className="inline-flex items-center gap-1.5 text-slate-700">
                  <LockKey size={16} weight="bold" className="text-medical-blue" />
                  <span>Cifrado Videoconsulta Privada</span>
                </span>
              </div>
            </div>

            {/* Columna Derecha: Tarjetas de Telemetría Clínica en Vivo */}
            <div className="lg:col-span-5">
              <div className="rounded-card border border-slate-200 bg-white/90 p-5 shadow-clinical-md backdrop-blur-xs">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2 text-slate-900">
                    <Pulse size={18} weight="bold" className="text-medical-teal animate-pulse" />
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      Indicadores de Gestión Clínica
                    </h2>
                  </div>
                  <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                    En Vivo
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {METRICS.map((metric) => (
                    <div
                      key={metric.label}
                      className={`rounded-control border border-slate-200 bg-slate-50/70 p-4 transition-all duration-150 hover:bg-white hover:shadow-clinical-sm border-l-4 ${metric.accent}`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xl font-bold tabular-nums text-slate-900">
                          {metric.value}
                        </span>
                        <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-tight">
                          {metric.badge}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs font-bold text-slate-800 leading-snug">
                        {metric.label}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500 leading-normal">
                        {metric.detail}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="mt-4 rounded-control border border-teal-200/80 bg-teal-50/50 p-2.5 text-[11px] text-teal-900 flex items-center justify-between font-mono">
                  <span>Modalidad: Solo Agendamiento o Suite Completa</span>
                  <span className="text-emerald-700 font-bold">Listo para Clínicas</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Flujo de Atención en 3 Etapas (Linear Style) */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-[65ch]">
          <p className="text-xs font-bold uppercase tracking-wider text-medical-teal">
            Experiencia Simplificada
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Atención médica de nivel internacional en tres etapas
          </h2>
          <p className="mt-3 text-base text-slate-600">
            Diseñado para reducir la fricción asistencial: de 14 minutos de llamada telefónica tradicional a menos de 45 segundos en plataforma digital, desde cualquier comuna de Ñuble.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
          {STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <article
                key={step.title}
                className="group relative flex flex-col justify-between rounded-card border border-slate-200 bg-white p-6 shadow-clinical-sm transition-all duration-200 hover:-translate-y-1 hover:border-slate-300 hover:shadow-clinical-md"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-12 w-12 items-center justify-center rounded-control bg-slate-100 text-medical-teal transition-colors group-hover:bg-teal-50 group-hover:text-teal-700">
                      <Icon size={24} weight="bold" aria-hidden="true" />
                    </span>
                    <span className="font-mono text-2xl font-black text-slate-200 group-hover:text-slate-300">
                      {step.step}
                    </span>
                  </div>

                  <span className="mt-4 inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-600">
                    {step.tag}
                  </span>

                  <h3 className="mt-3 text-lg font-bold text-slate-900 leading-snug">
                    {step.title}
                  </h3>
                  <p className="mt-1 text-xs font-semibold text-medical-teal">
                    {step.subtitle}
                  </p>
                  <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                    {step.description}
                  </p>
                </div>

                <div className="mt-6 border-t border-slate-100 pt-3 text-[11px] font-semibold text-slate-400 group-hover:text-medical-teal flex items-center justify-between">
                  <span>Paso obligatorio del flujo</span>
                  <ArrowRight size={14} weight="bold" className="transition-transform group-hover:translate-x-1" />
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Matriz de Cumplimiento Legal Chileno (Auditoría Clínica) */}
      <section className="border-y border-slate-200/80 bg-white/80 backdrop-blur-xs py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1 text-xs font-bold text-medical-blue border border-sky-200">
                <ShieldCheck size={16} weight="bold" />
                <span>Garantía Sanitaria y Jurídica</span>
              </span>
              <h2 className="mt-4 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                Cumplimiento estricto de la normativa sanitaria chilena
              </h2>
              <p className="mt-3 text-base text-slate-600 leading-relaxed">
                MedicApp está diseñada para responder a las exigencias legales del sector salud en Chile. Cada ficha clínica, receta electrónica y consentimiento informado cuenta con respaldo legal verificable.
              </p>

              <div className="mt-6 space-y-3">
                <div className="flex items-center gap-2.5 text-xs text-slate-700">
                  <CheckCircle size={18} weight="bold" className="text-emerald-600" />
                  <span>Soporte nativo de codificación DEIS y terminología CIE-10</span>
                </div>
                <div className="flex items-center gap-2.5 text-xs text-slate-700">
                  <CheckCircle size={18} weight="bold" className="text-emerald-600" />
                  <span>Receta médica electrónica verificable con código QR en farmacias</span>
                </div>
                <div className="flex items-center gap-2.5 text-xs text-slate-700">
                  <CheckCircle size={18} weight="bold" className="text-emerald-600" />
                  <span>Resguardo confidencial e inalterable de la ficha clínica por 15 años</span>
                </div>
              </div>

              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  href="/privacidad/arco"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-control border border-slate-300 bg-slate-50 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue"
                >
                  <LockKey size={18} weight="bold" aria-hidden="true" />
                  <span>Portal ARCO+P (Ley 21.719)</span>
                </Link>
                <Link
                  href="/login"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-control bg-medical-teal px-4 text-sm font-semibold text-white hover:bg-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue"
                >
                  <ShieldCheck size={18} weight="bold" aria-hidden="true" />
                  <span>Portales de Acceso</span>
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
              {COMPLIANCE_ITEMS.map((item) => (
                <article
                  key={item.law}
                  className="rounded-card border border-slate-200 bg-slate-50/60 p-5 shadow-xs transition-all hover:bg-white hover:shadow-clinical-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-medical-teal">
                      {item.law}
                    </span>
                    <span className="rounded-full bg-slate-200/80 px-2 py-0.5 font-mono text-[9px] font-semibold text-slate-600">
                      {item.cert}
                    </span>
                  </div>
                  <h3 className="mt-2 text-sm font-bold text-slate-900 leading-snug">
                    {item.scope}
                  </h3>
                  <p className="mt-0.5 text-[11px] font-medium text-slate-500">
                    Regula: {item.authority}
                  </p>
                  <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                    {item.detail}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* CTA Final */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-6 rounded-card border border-teal-200 bg-clinical-surface p-8 text-clinical-text shadow-clinical-md md:flex-row md:items-center">
          <div className="max-w-[62ch]">
            <span className="inline-block rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-clinical-primary">
              Red de Salud Ñuble Conectada
            </span>
            <h2 className="mt-3 text-2xl font-bold tracking-tight text-clinical-text sm:text-3xl">
              Agenda tu consulta o valida recetas al instante
            </h2>
            <p className="mt-2 text-base text-clinical-subtext leading-relaxed">
              Sin descargas obligatorias de software ni aplicaciones invasivas. Cumplimiento garantizado para pacientes y médicos en Chillán, Bulnes, San Carlos y toda la región.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              href="/directorio"
              className="inline-flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-control bg-clinical-primary px-6 text-sm font-semibold text-white shadow-sm hover:bg-clinical-primary-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent focus-visible:ring-offset-2"
            >
              Agendar hora
            </Link>
            <Link
              href="/login"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-control border border-clinical-border bg-clinical-muted px-5 text-sm font-semibold text-clinical-text hover:bg-slate-200/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent focus-visible:ring-offset-2"
            >
              <FileLock size={18} weight="bold" aria-hidden="true" />
              <span>Portales Clínicos</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
