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
            Agenda online, telemedicina y software de recepción para centros médicos privados.
          </p>
          <div className="mt-10 flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              href="/plataforma"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-8 py-4 text-base font-semibold text-white hover:bg-teal-800 transition-colors"
            >
              Solicitar demostración <ArrowRight size={18} />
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
                title: 'Agenda pública',
                desc: 'El paciente busca un profesional, elige una hora y recibe el link de su teleconsulta.',
                href: '/agenda/centro-medico-iachi-chillan',
                label: 'Ver agenda demo →',
                color: 'border-teal-200',
              },
              {
                icon: <Stethoscope size={28} weight="duotone" className="text-emerald-600" />,
                title: 'Software clínica',
                desc: 'Panel para médicos, recepción y administración de la clínica instanciada.',
                href: '/login',
                label: 'Acceder al software →',
                color: 'border-emerald-200',
              },
              {
                icon: <VideoCamera size={28} weight="duotone" className="text-sky-600" />,
                title: 'Telemedicina',
                desc: 'Sala de videollamada integrada al sistema. El médico y el paciente se conectan desde el link.',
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
