'use client';

import Link from 'next/link';
import { ArrowRight, CalendarBlank, Stethoscope, VideoCamera, Buildings } from '@phosphor-icons/react';

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col">
      {/* Hero */}
      <section className="flex-1 flex items-center border-b border-slate-200 bg-white/70">
        <div className="mx-auto max-w-4xl px-6 py-20 text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-teal-800 mb-6">
            <Buildings size={14} /> Plataforma SaaS para clínicas · Chile
          </span>
          <h1 className="text-5xl font-extrabold leading-tight text-slate-900 sm:text-6xl">
            Medicap
          </h1>
          <p className="mt-4 text-xl text-slate-600 max-w-2xl mx-auto">
            Plataforma integral de agendamiento atómico, telemedicina cifrada E2EE y gestión de ficha clínica digital para centros médicos privados en Chile.
          </p>
          <div className="mt-10 flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              href="/plataforma"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-8 py-4 text-base font-semibold text-white hover:bg-teal-800 transition-colors"
            >
              Agenda tu demo <ArrowRight size={18} />
            </Link>
            <Link
              href="/demo"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-8 py-4 text-base font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Ver demo del sistema
            </Link>
          </div>
        </div>
      </section>

      {/* 3 módulos — descripción visual */}
      <section className="bg-slate-50 border-b border-slate-200 py-16">
        <div className="mx-auto max-w-5xl px-6">
          <p className="text-center text-xs font-bold uppercase tracking-widest text-teal-700 mb-10">
            Un sistema, tres experiencias
          </p>
          <div className="grid gap-6 md:grid-cols-3">
            {[
              {
                icon: <CalendarBlank size={28} weight="duotone" className="text-teal-600" />,
                title: 'Agendamiento atómico',
                desc: 'El paciente reserva en línea con concurrencia garantizada. Cero doble agenda, confirmación inmediata y recordatorio automático.',
                href: '/agenda/centro-medico-iachi-chillan',
                label: 'Ver agenda demo →',
                color: 'border-teal-200',
              },
              {
                icon: <Stethoscope size={28} weight="duotone" className="text-emerald-600" />,
                title: 'Ficha clínica digital',
                desc: 'Ficha interoperable, receta electrónica con FEA y custodia inmutable 15 años según D.S. 41 y Ley 20.584.',
                href: '/login',
                label: 'Acceder al software →',
                color: 'border-emerald-200',
              },
              {
                icon: <VideoCamera size={28} weight="duotone" className="text-sky-600" />,
                title: 'Telemedicina WebRTC E2EE',
                desc: 'Videoconsulta cifrada extremo a extremo. Cumplimiento Ley 21.541. Sin instalación — funciona desde el navegador.',
                href: '/teleconsulta/room-demo-2026',
                label: 'Ver sala demo →',
                color: 'border-sky-200',
              },
            ].map((m) => (
              <div key={m.title} className={`bg-white rounded-2xl border-2 ${m.color} p-6 flex flex-col gap-4`}>
                <div>{m.icon}</div>
                <div className="flex-1">
                  <h2 className="text-lg font-bold text-slate-900">{m.title}</h2>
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

      {/* Contexto del problema — datos EB4 */}
      <section className="bg-white border-b border-slate-200 py-14">
        <div className="mx-auto max-w-4xl px-6 text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-4">Por qué Medicap</p>
          <h2 className="text-2xl font-extrabold text-slate-900 mb-8">El ecosistema sanitario chileno tiene brechas críticas</h2>
          <div className="grid gap-6 sm:grid-cols-3">
            {[
              { stat: '+2,5M', label: 'personas en listas de espera No GES', src: 'MINSAL, Glosa N° 06' },
              { stat: '28%', label: 'tasa de inasistencia ambulatoria (no-show)', src: 'MINSAL 2022' },
              { stat: '59,7%', label: 'de especialistas concentrados en la RM', src: 'Superintendencia de Salud 2024' },
            ].map((s) => (
              <div key={s.stat} className="p-6 bg-slate-50 rounded-2xl border border-slate-200">
                <p className="text-4xl font-black text-teal-700">{s.stat}</p>
                <p className="mt-2 text-sm font-medium text-slate-700">{s.label}</p>
                <p className="mt-1 text-xs text-slate-400">{s.src}</p>
              </div>
            ))}
          </div>
          <p className="mt-8 text-sm text-slate-500 max-w-2xl mx-auto">
            Medicap moderniza la atención ambulatoria y la telemedicina mediante agendamiento atómico concurrente, videoconsultas E2EE y gestión de ficha clínica digital interoperable — con cumplimiento irrestricto del marco jurídico chileno.
          </p>
        </div>
      </section>

      {/* Footer minimal */}
      <footer className="bg-white border-t border-slate-200 py-6">
        <div className="mx-auto max-w-5xl px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-sm text-slate-500">
          <span>© 2026 Medicap — Proyecto de Título INACAP</span>
          <div className="flex gap-6">
            <Link href="/plataforma" className="hover:text-slate-800">Para clínicas</Link>
            <Link href="/demo" className="hover:text-slate-800">Demo</Link>
            <Link href="/iachi" className="hover:text-slate-800">Admin IACHI</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
