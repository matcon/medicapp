'use client';

import Link from 'next/link';
import { ArrowRight, Buildings, CalendarCheck, ClipboardText, Stethoscope, VideoCamera } from '@phosphor-icons/react';

const capabilities = [
  { Icon: CalendarCheck, title: 'Agenda y recepción', text: 'Disponibilidad médica, reserva de horas y atención en mesón en un mismo recorrido.' },
  { Icon: VideoCamera, title: 'Atención presencial y remota', text: 'Coordina consultas presenciales y teleconsultas desde la plataforma.' },
  { Icon: ClipboardText, title: 'Continuidad clínica', text: 'Ficha clínica y recetas vinculadas a la atención, con acceso según el rol.' },
];

const steps = [
  { number: '01', title: 'La clínica organiza', text: 'Define modalidad de atención, profesionales y horarios.' },
  { number: '02', title: 'El paciente reserva', text: 'Busca un profesional, elige una hora y confirma su cita.' },
  { number: '03', title: 'El equipo atiende', text: 'Recepción y médicos trabajan con la agenda y la información clínica.' },
];

export default function HomePage() {
  return (
    <div>
      <section className="border-b border-slate-200 bg-white/70">
        <div className="mx-auto grid max-w-7xl gap-12 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-2 lg:items-center lg:px-8">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-teal-800"><Buildings size={16} aria-hidden="true" /> Plataforma para clínicas</p>
            <h1 className="mt-6 max-w-[15ch] text-4xl font-extrabold leading-tight text-slate-950 sm:text-5xl lg:text-6xl">Tu clínica, conectada en cada atención.</h1>
            <p className="mt-6 max-w-[58ch] text-lg leading-relaxed text-slate-600">Medicap reúne agenda, recepción, telemedicina y gestión clínica en una plataforma para centros de salud privados. Tu equipo atiende; tus pacientes encuentran una experiencia más clara.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/plataforma" className="inline-flex min-h-12 items-center gap-2 rounded-control bg-teal-700 px-6 font-semibold text-white hover:bg-teal-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700">Explorar la plataforma <ArrowRight size={18} aria-hidden="true" /></Link>
              <Link href="/login" className="inline-flex min-h-12 items-center rounded-control border border-slate-300 bg-white px-6 font-semibold text-slate-800 hover:bg-slate-50">Ingresar al software</Link>
            </div>
            <p className="mt-5 text-sm text-slate-500">Para clínicas, profesionales, equipos de recepción y pacientes.</p>
          </div>
          <div className="rounded-[2rem] border border-slate-200 bg-slate-900 p-6 text-white shadow-2xl sm:p-8">
            <div className="flex items-center justify-between border-b border-white/15 pb-4"><span className="font-bold">Medicap</span><span className="rounded-full bg-teal-500/20 px-3 py-1 text-xs text-teal-200">Vista conceptual</span></div>
            <div className="mt-6 rounded-2xl bg-white p-5 text-slate-900">
              <div className="flex items-center gap-3"><span className="rounded-xl bg-teal-100 p-2 text-teal-700"><CalendarCheck size={24} aria-hidden="true" /></span><div><p className="text-sm font-bold">Agenda de la clínica</p><p className="text-xs text-slate-500">Profesionales · horarios · citas</p></div></div>
              <div className="mt-5 grid grid-cols-3 gap-2 text-center text-xs"><span className="rounded-lg bg-teal-50 px-2 py-3 text-teal-800">Disponibilidad</span><span className="rounded-lg bg-sky-50 px-2 py-3 text-sky-800">Recepción</span><span className="rounded-lg bg-violet-50 px-2 py-3 text-violet-800">Atención</span></div>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2"><div className="rounded-2xl border border-white/15 bg-white/10 p-5"><Stethoscope size={24} className="text-teal-200" aria-hidden="true" /><p className="mt-3 text-sm font-bold">Equipo médico</p><p className="mt-1 text-xs text-slate-300">Agenda y registro de la consulta.</p></div><div className="rounded-2xl border border-white/15 bg-white/10 p-5"><Buildings size={24} className="text-sky-200" aria-hidden="true" /><p className="mt-3 text-sm font-bold">Recepción</p><p className="mt-1 text-xs text-slate-300">Coordinación de pacientes y citas.</p></div></div>
            <p className="mt-5 text-xs text-slate-400">Representación ilustrativa; no muestra datos de pacientes reales.</p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8" aria-labelledby="capacidades-titulo">
        <p className="text-sm font-bold uppercase tracking-widest text-teal-700">Una plataforma, varios momentos</p>
        <div className="mt-3 flex flex-col justify-between gap-5 md:flex-row md:items-end"><h2 id="capacidades-titulo" className="max-w-[18ch] text-3xl font-bold text-slate-950 sm:text-4xl">El recorrido clínico en un mismo lugar</h2><Link href="/plataforma" className="inline-flex items-center gap-2 font-semibold text-teal-800 hover:underline">Ver las capacidades <ArrowRight size={18} aria-hidden="true" /></Link></div>
        <div className="mt-9 grid gap-5 md:grid-cols-3">{capabilities.map(({ Icon, title, text }) => <article key={title} className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm"><span className="inline-flex rounded-xl bg-teal-50 p-3 text-teal-700"><Icon size={25} aria-hidden="true" /></span><h3 className="mt-5 text-xl font-bold text-slate-900">{title}</h3><p className="mt-3 text-sm leading-relaxed text-slate-600">{text}</p></article>)}</div>
      </section>

      <section id="como-funciona" className="border-y border-slate-200 bg-white/70 py-16" aria-labelledby="como-titulo"><div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8"><p className="text-sm font-bold uppercase tracking-widest text-teal-700">Cómo funciona</p><h2 id="como-titulo" className="mt-3 max-w-[24ch] text-3xl font-bold text-slate-950 sm:text-4xl">De la primera reserva al cierre de la atención</h2><div className="mt-9 grid gap-5 md:grid-cols-3">{steps.map((step) => <div key={step.number} className="border-t-2 border-teal-600 pt-5"><span className="text-sm font-bold text-teal-700">{step.number}</span><h3 className="mt-3 text-xl font-bold text-slate-900">{step.title}</h3><p className="mt-2 text-sm leading-relaxed text-slate-600">{step.text}</p></div>)}</div></div></section>

      <section id="demo" className="mx-auto grid max-w-7xl gap-8 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:items-center lg:px-8" aria-labelledby="demo-titulo"><div><p className="text-sm font-bold uppercase tracking-widest text-teal-700">Conoce el software</p><h2 id="demo-titulo" className="mt-3 text-3xl font-bold text-slate-950 sm:text-4xl">Explora los portales de Medicap</h2><p className="mt-4 max-w-[56ch] text-slate-600">Recorre las experiencias de paciente, recepción y médico en la demostración disponible. Cada portal muestra una parte del servicio que usaría una clínica.</p><Link href="/login" className="mt-7 inline-flex min-h-12 items-center gap-2 rounded-control bg-teal-700 px-6 font-semibold text-white hover:bg-teal-800">Ver portales de demostración <ArrowRight size={18} aria-hidden="true" /></Link></div><div className="grid gap-3">{[['Recepción', 'Agenda, pacientes y atención en mesón.'], ['Médicos', 'Agenda y registro de la consulta.'], ['Pacientes', 'Reserva y seguimiento de citas.']].map(([title, text]) => <div key={title} className="rounded-xl border border-slate-200 bg-white p-5"><p className="font-semibold text-slate-900">{title}</p><p className="mt-1 text-sm text-slate-600">{text}</p></div>)}</div></section>
    </div>
  );
}
