'use client';

import Link from 'next/link';

const MODULES = [
  {
    id: 'A',
    label: 'Website',
    color: 'bg-teal-600',
    ring: 'ring-teal-300',
    href: '/website',
    desc: 'Sitio público Medicap',
  },
  {
    id: 'B',
    label: 'Admin',
    color: 'bg-indigo-600',
    ring: 'ring-indigo-300',
    href: '/iachi',
    desc: 'Panel interno IACHI SpA',
  },
  {
    id: 'C',
    label: 'SaaS',
    color: 'bg-emerald-600',
    ring: 'ring-emerald-300',
    href: '/login',
    desc: 'Software clínica IACHI Chillán',
  },
];

export default function DemoPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 px-6">
      <p className="mb-2 text-xs font-bold uppercase tracking-widest text-slate-400">
        Prototipo funcional · Proyecto de Título INACAP 2026
      </p>
      <h1 className="mb-10 text-2xl font-extrabold text-slate-800">Medicap — Navegador de módulos</h1>

      <div className="flex flex-col sm:flex-row gap-6 w-full max-w-2xl">
        {MODULES.map((m) => (
          <Link
            key={m.id}
            href={m.href}
            className={`flex-1 flex flex-col items-center justify-center gap-3 rounded-2xl ${m.color} ${m.ring} ring-0 hover:ring-4 p-10 text-white transition-all shadow-lg hover:shadow-xl hover:-translate-y-1`}
          >
            <span className="text-5xl font-black tracking-tight">{m.label}</span>
            <span className="text-sm opacity-80 font-medium text-center">{m.desc}</span>
          </Link>
        ))}
      </div>

      <p className="mt-10 text-xs text-slate-400">
        Helmut Schweitzer · TIHI84-001D Chillán · Noviembre 2026
      </p>
    </div>
  );
}
