'use client';

import Link from 'next/link';
import { ArrowRight, CalendarBlank, ShieldCheck, Stethoscope, VideoCamera, Buildings, CheckCircle, Lock } from '@phosphor-icons/react';

const CLIENTS = [
  { name: 'Centro Médico IACHI Chillán', commune: 'Chillán, Ñuble', active: true },
  { name: 'Centro Traumatológico de Ñuble', commune: 'Chillán, Ñuble', active: true },
  { name: 'Clínica Los Andes Chillán', commune: 'Chillán, Ñuble', active: true },
];

const COMPLIANCE = [
  { law: 'Ley 20.584 + D.S. 41', desc: 'Custodia inmutable de ficha clínica por 15 años' },
  { law: 'Ley 21.719', desc: 'Protección de datos personales y derechos ARCO+P' },
  { law: 'Ley 21.541', desc: 'Telemedicina sincrónica con consentimiento informado' },
  { law: 'Ley 19.799', desc: 'Firma Electrónica Avanzada en recetas digitales' },
  { law: 'Ley 21.663', desc: 'Ley Marco de Ciberseguridad — cifrado E2EE' },
];

export default function WebsitePage() {
  return (
    <div className="min-h-screen flex flex-col bg-white">

      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-gradient-to-br from-teal-900 via-teal-800 to-teal-700 text-white">
        <div className="absolute inset-0 opacity-10 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-white via-transparent to-transparent pointer-events-none" />
        <div className="relative mx-auto max-w-5xl px-6 py-20 sm:py-28">
          <span className="inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-teal-800/50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-teal-200 mb-6">
            <Buildings size={12} /> SaaS para clínicas · Región de Ñuble · Chile
          </span>
          <h1 className="text-4xl font-black leading-tight sm:text-6xl max-w-3xl">
            El sistema de gestión clínica que tu centro médico necesita
          </h1>
          <p className="mt-5 text-lg text-teal-100 max-w-2xl leading-relaxed">
            Agenda online con cero doble-cita, videoconsultas cifradas E2EE y ficha clínica digital interoperable. Cumplimiento normativo chileno total.
          </p>
          <div className="mt-10 flex flex-col sm:flex-row gap-4">
            <Link
              href="/plataforma"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-8 py-4 text-base font-bold text-teal-900 hover:bg-teal-50 transition-colors shadow-lg"
            >
              Agenda una hora con nuestro equipo <ArrowRight size={18} />
            </Link>
            <Link
              href="/agenda/centro-medico-iachi-chillan"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-teal-400/50 bg-transparent px-8 py-4 text-base font-semibold text-white hover:bg-teal-700 transition-colors"
            >
              Ver demo funcional del sistema
            </Link>
          </div>
        </div>
      </section>

      {/* ── Tres capacidades ─────────────────────────────────────────────── */}
      <section className="bg-slate-50 border-b border-slate-200 py-16">
        <div className="mx-auto max-w-5xl px-6">
          <p className="text-center text-xs font-bold uppercase tracking-widest text-teal-700 mb-3">
            Lo que ofrecemos
          </p>
          <h2 className="text-center text-2xl font-extrabold text-slate-900 mb-10">
            Un sistema, tres experiencias integradas
          </h2>
          <div className="grid gap-6 md:grid-cols-3">
            {[
              {
                icon: <CalendarBlank size={28} weight="duotone" className="text-teal-600" />,
                title: 'Agendamiento atómico',
                desc: 'El paciente reserva en línea con concurrencia garantizada. Cero doble agenda, confirmación inmediata. Compatible con FONASA e ISAPRE.',
                href: '/agenda/centro-medico-iachi-chillan',
                label: 'Ver agenda demo →',
                color: 'border-teal-200 hover:border-teal-400',
              },
              {
                icon: <Stethoscope size={28} weight="duotone" className="text-emerald-600" />,
                title: 'Ficha clínica digital',
                desc: 'Ficha interoperable, receta electrónica con FEA y custodia inmutable 15 años según D.S. 41 y Ley 20.584. 100% paperless.',
                href: '/login',
                label: 'Acceder al sistema →',
                color: 'border-emerald-200 hover:border-emerald-400',
              },
              {
                icon: <VideoCamera size={28} weight="duotone" className="text-sky-600" />,
                title: 'Telemedicina WebRTC E2EE',
                desc: 'Videoconsulta cifrada extremo a extremo. Cumple Ley 21.541. Sin instalación — el médico y el paciente se conectan desde el navegador.',
                href: '/teleconsulta/room-demo-2026',
                label: 'Ver sala demo →',
                color: 'border-sky-200 hover:border-sky-400',
              },
            ].map((m) => (
              <div key={m.title} className={`bg-white rounded-2xl border-2 ${m.color} p-6 flex flex-col gap-4 transition-colors`}>
                <div>{m.icon}</div>
                <div className="flex-1">
                  <h3 className="text-lg font-bold text-slate-900">{m.title}</h3>
                  <p className="mt-1 text-sm text-slate-600 leading-relaxed">{m.desc}</p>
                </div>
                <Link href={m.href} className="text-sm font-semibold text-teal-700 hover:underline">
                  {m.label}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Clínicas que confían ──────────────────────────────────────────── */}
      <section className="bg-white border-b border-slate-200 py-14">
        <div className="mx-auto max-w-4xl px-6 text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-6">Clínicas que confían en Medicap</p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            {CLIENTS.map((c) => (
              <div key={c.name} className="flex-1 max-w-xs mx-auto sm:mx-0 p-5 rounded-2xl border border-slate-200 bg-slate-50 text-left">
                <div className="flex items-center gap-2 mb-2">
                  <Buildings size={18} className="text-teal-600" />
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                    <CheckCircle size={11} weight="fill" /> Activa
                  </span>
                </div>
                <p className="text-sm font-bold text-slate-900">{c.name}</p>
                <p className="text-xs text-slate-500">{c.commune}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Estadísticas del problema ────────────────────────────────────── */}
      <section className="bg-teal-900 text-white py-16">
        <div className="mx-auto max-w-4xl px-6 text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-teal-300 mb-4">Por qué digitalizar tu clínica ahora</p>
          <h2 className="text-2xl font-extrabold mb-10">El ecosistema sanitario chileno tiene brechas críticas</h2>
          <div className="grid gap-6 sm:grid-cols-3 mb-10">
            {[
              { stat: '+2,5M', label: 'personas en listas de espera No GES', src: 'MINSAL, Glosa N° 06' },
              { stat: '28%', label: 'tasa de inasistencia ambulatoria (no-show)', src: 'MINSAL 2022' },
              { stat: '59,7%', label: 'de especialistas concentrados en la RM', src: 'Superintendencia de Salud 2024' },
            ].map((s) => (
              <div key={s.stat} className="p-6 bg-teal-800/60 rounded-2xl border border-teal-600/30">
                <p className="text-4xl font-black text-white">{s.stat}</p>
                <p className="mt-2 text-sm font-medium text-teal-100">{s.label}</p>
                <p className="mt-1 text-xs text-teal-400">{s.src}</p>
              </div>
            ))}
          </div>
          <p className="text-sm text-teal-200 max-w-2xl mx-auto">
            Medicap moderniza la atención ambulatoria en la Región de Ñuble y más allá — reduciendo no-shows, eliminando filas y conectando a pacientes con especialistas sin importar la distancia.
          </p>
        </div>
      </section>

      {/* ── Seguridad y cumplimiento ─────────────────────────────────────── */}
      <section className="bg-white border-b border-slate-200 py-16">
        <div className="mx-auto max-w-4xl px-6">
          <div className="flex flex-col md:flex-row gap-10 items-start">
            <div className="md:w-2/5">
              <div className="flex items-center gap-2 mb-4">
                <div className="p-2.5 rounded-xl bg-slate-900">
                  <Lock size={20} weight="bold" className="text-white" />
                </div>
                <p className="text-xs font-bold uppercase tracking-widest text-slate-400">Seguridad</p>
              </div>
              <h2 className="text-2xl font-extrabold text-slate-900 mb-3">
                La seguridad es lo primero
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Construido desde cero con Zero Trust networking, cifrado E2EE en teleconsultas y auditoría forense de cada acción. Soberanía total de los datos de tus pacientes.
              </p>
            </div>
            <div className="md:w-3/5 space-y-3">
              {COMPLIANCE.map((c) => (
                <div key={c.law} className="flex items-start gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <ShieldCheck size={18} weight="fill" className="text-teal-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="text-xs font-bold text-teal-800 font-mono">{c.law}</span>
                    <p className="text-sm text-slate-700 mt-0.5">{c.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── CTA final ────────────────────────────────────────────────────── */}
      <section className="bg-slate-50 border-b border-slate-200 py-16">
        <div className="mx-auto max-w-2xl px-6 text-center">
          <h2 className="text-2xl font-extrabold text-slate-900 mb-3">¿Listo para digitalizar tu clínica?</h2>
          <p className="text-sm text-slate-600 mb-8">
            Agenda una llamada de 30 minutos con nuestro equipo. Sin compromiso — te mostramos el sistema funcionando en vivo.
          </p>
          <Link
            href="/plataforma"
            className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-10 py-4 text-base font-bold text-white hover:bg-teal-800 transition-colors shadow-lg"
          >
            Agenda tu demo <ArrowRight size={18} />
          </Link>
        </div>
      </section>

      {/* ── Footer ───────────────────────────────────────────────────────── */}
      <footer className="bg-slate-900 text-slate-400 py-8">
        <div className="mx-auto max-w-5xl px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm">
          <div>
            <p className="font-bold text-white">Medicap</p>
            <p className="text-xs mt-0.5">Proyecto de Título INACAP · Helmut Schweitzer · TIHI84 Chillán 2026</p>
          </div>
          <div className="flex gap-6 text-xs">
            <Link href="/plataforma" className="hover:text-white transition-colors">Contacto</Link>
            <Link href="/privacidad/arco" className="hover:text-white transition-colors">Privacidad (Ley 21.719)</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
