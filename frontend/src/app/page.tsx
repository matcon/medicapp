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
    detail: 'Pago anticipado atómico y recordatorios multicanal 24h / 2h.',
    badge: 'Impacto Asistencial',
    accent: 'border-l-medical-teal',
  },
  {
    value: '0 Colisiones',
    label: 'Agendamiento Atómico Concurrente',
    detail: 'Lock distribuido Redis 10 min + índice parcial PostgreSQL 15.',
    badge: 'ACID Strict',
    accent: 'border-l-medical-blue',
  },
  {
    value: '15 Años WORM',
    label: 'Custodia Inmutable D.S. 41',
    detail: 'MinIO S3 Object Lock Compliance y cifrado AES-256-GCM.',
    badge: 'Legalidad Sanitaria',
    accent: 'border-l-purple-600',
  },
  {
    value: '61.8 ms',
    label: 'Latencia API p99 Verificada',
    detail: '1.000 req/s sostenidos en microservicio Rust Axum (< 150 MB RAM).',
    badge: 'Alta Eficiencia',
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
    title: 'Bloqueo Atómico de 10 Minutos',
    subtitle: 'Reserva Temporal Anti-Colisión',
    description:
      'Tu cupo queda protegido de forma exclusiva en Redis con candado distribuido mientras autorizas el copago en Flow o Webpay Plus sin solapamientos.',
    icon: CalendarCheck,
    tag: 'Redis Distributed Lock',
  },
  {
    step: '03',
    title: 'Teleconsulta Cifrada y Receta FEA',
    subtitle: 'P2P WebRTC y HL7 FHIR R4',
    description:
      'Ingresas directo desde el navegador con cifrado DTLS-SRTP de punto a punto y recibes tu receta médica electrónica firmada con FEA (Ley 19.799) y QR verificable.',
    icon: VideoCamera,
    tag: 'Interoperabilidad FHIR',
  },
];

const COMPLIANCE_ITEMS = [
  {
    law: 'Ley 21.719',
    scope: 'Protección de Datos Personales',
    authority: 'Agencia de Protección de Datos',
    detail:
      'Portal ARCO+P con SLA de 15 días hábiles, registro auditado de transferencias y principio de minimización clínica.',
    badge: 'Privacidad por Diseño',
    cert: 'SHA256: 7a8f...91c4',
  },
  {
    law: 'Ley 20.584 y D.S. 41',
    scope: 'Derechos del Paciente y Ficha Clínica',
    authority: 'Ministerio de Salud (MINSAL)',
    detail:
      'Consentimiento informado previo con hash SHA-256, cifrado en reposo AES-256-GCM y retención WORM inmutable por 15 años.',
    badge: 'Custodia Sanitaria',
    cert: 'WORM Compliance',
  },
  {
    law: 'Ley 21.541',
    scope: 'Telemedicina y Salud Digital',
    authority: 'Superintendencia de Salud',
    detail:
      'Habilitación obligatoria de prestadores en el RNPI, estándar WebRTC sin grabación de video ni audio en servidores.',
    badge: 'Secreto Médico',
    cert: 'DTLS-SRTP E2EE',
  },
  {
    law: 'Ley 19.799',
    scope: 'Firma Electrónica Avanzada (FEA)',
    authority: 'Entidad Acreditadora MINECON',
    detail:
      'Recetas en Denominación Común Internacional (DCI) firmadas mediante HSM con certificado X.509 PKCS#7 y código único de dispensación.',
    badge: 'Validez Legal Plena',
    cert: 'PKCS#7 X.509',
  },
  {
    law: 'Ley 21.663',
    scope: 'Ley Marco de Ciberseguridad',
    authority: 'ANCI / CSIRT de Salud',
    detail:
      'Bitácora forense de eventos inmutable, autenticación multifactor 2FA/TOTP y arquitectura Zero Trust endurecida en Podman Rootless.',
    badge: 'Seguridad Crítica',
    cert: 'Zero Trust Hardened',
  },
];

export default function HomePage() {
  return (
    <div className="relative">
      {/* Hero Section — "Clinical Luxury" */}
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
                  sin colisiones ni esperas.
                </span>
              </h1>

              <p className="mt-5 max-w-[56ch] text-lg text-slate-600 leading-relaxed">
                Agendamiento atómico con candado distribuido en Redis, telemedicina cifrada punto a punto WebRTC y ficha clínica inmutable certificada bajo el D.S. 41 del MINSAL para centros de salud y especialistas de Ñuble.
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
                  href="/teleconsulta/room-nuble-2026"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-control border border-sky-200 bg-sky-50/70 px-4 text-sm font-semibold text-medical-blue hover:bg-sky-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue"
                  title="Acceso directo a la sala de telemedicina"
                >
                  <VideoCamera size={18} weight="bold" aria-hidden="true" />
                  <span className="hidden sm:inline">Sala WebRTC</span>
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
                  <span>Cifrado DTLS-SRTP E2EE</span>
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
                      Telemetría y Rendimiento Asistencial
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
                  <span>Núcleo: Rust Axum + PostgreSQL 15 + Redis 7</span>
                  <span className="text-emerald-700 font-bold">100% Uptime</span>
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
                Cumplimiento normativo estricto desde el código fuente
              </h2>
              <p className="mt-3 text-base text-slate-600 leading-relaxed">
                MedicApp fue construida para superar las exigencias sanitarias chilenas. Cada registro clínico, receta médica y consentimiento informado cuenta con hash verificable, firma electrónica avanzada y custodia forense inmutable.
              </p>

              <div className="mt-6 space-y-3">
                <div className="flex items-center gap-2.5 text-xs text-slate-700">
                  <CheckCircle size={18} weight="bold" className="text-emerald-600" />
                  <span>Soporte nativo de codificación DEIS y terminología CIE-10</span>
                </div>
                <div className="flex items-center gap-2.5 text-xs text-slate-700">
                  <CheckCircle size={18} weight="bold" className="text-emerald-600" />
                  <span>Interoperabilidad HL7 FHIR R4 para recetas y diagnósticos</span>
                </div>
                <div className="flex items-center gap-2.5 text-xs text-slate-700">
                  <CheckCircle size={18} weight="bold" className="text-emerald-600" />
                  <span>Zero Trust y cifrado AES-256-GCM en almacenamiento WORM</span>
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
                  <span>Portales Clínicos 2FA</span>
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
        <div className="flex flex-col items-start justify-between gap-6 rounded-card border border-slate-200 bg-gradient-to-r from-teal-900 via-slate-900 to-sky-950 p-8 text-white shadow-clinical-lg md:flex-row md:items-center">
          <div className="max-w-[62ch]">
            <span className="inline-block rounded-full bg-teal-800/80 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-teal-200 border border-teal-700/50">
              Red de Salud Ñuble Conectada
            </span>
            <h2 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Agenda tu consulta o valida recetas al instante
            </h2>
            <p className="mt-2 text-sm text-slate-300 leading-relaxed">
              Sin descargas obligatorias de software ni aplicaciones invasivas. Cumplimiento garantizado para pacientes y médicos en Chillán, Bulnes, San Carlos y toda la región.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              href="/directorio"
              className="inline-flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-control bg-medical-blue px-6 text-sm font-semibold text-white shadow-sm hover:bg-sky-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              Agendar consulta
            </Link>
            <Link
              href="/teleconsulta/room-nuble-2026"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-control border border-slate-600 bg-white/10 px-5 text-sm font-semibold text-white backdrop-blur-xs hover:bg-white/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <FileLock size={18} weight="bold" aria-hidden="true" />
              <span>Sala WebRTC</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
