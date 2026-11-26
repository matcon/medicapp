'use client';

import Link from 'next/link';

const modules = [
  {
    label: 'Sitio Web Institucional',
    color: 'bg-teal-600',
    desc: 'Landing para dueños de clínica. Propuesta de valor, cómo funciona, solicitar demo.',
    links: [
      { href: '/', text: '/ — Home' },
      { href: '/plataforma', text: '/plataforma' },
    ],
  },
  {
    label: 'Producto Paciente',
    color: 'bg-sky-600',
    desc: 'Agenda pública por clínica (slug). Sin login. Reserva → sala teleconsulta.',
    links: [
      { href: '/agenda/centro-medico-iachi-chillan', text: '/agenda/centro-medico-iachi-chillan' },
      { href: '/teleconsulta/room-demo', text: '/teleconsulta/[roomId]' },
    ],
  },
  {
    label: 'Software de Clínica',
    color: 'bg-violet-600',
    desc: 'Médico, secretaria/admin y operador IACHI. Requiere login según rol.',
    links: [
      { href: '/login/medico', text: '/login/medico → /panel/medico' },
      { href: '/login/admin', text: '/login/admin → /panel/admin' },
      { href: '/login/operador', text: '/login/operador → /panel/operador' },
    ],
  },
];

export default function DevHub() {
  return (
    <div className="min-h-screen bg-slate-950 text-white p-8 font-mono">
      <div className="max-w-3xl mx-auto">
        <p className="text-xs text-slate-400 uppercase tracking-widest mb-1">Medicap / IACHI SpA</p>
        <h1 className="text-2xl font-bold mb-1">Dev Hub</h1>
        <p className="text-sm text-slate-400 mb-8">Acceso rápido a los 3 módulos del MVP. Solo visible en desarrollo.</p>

        <div className="space-y-4">
          {modules.map((mod) => (
            <div key={mod.label} className="rounded-xl border border-white/10 bg-white/5 p-5">
              <div className="flex items-center gap-2 mb-2">
                <span className={`w-2.5 h-2.5 rounded-full ${mod.color}`} />
                <span className="font-bold text-sm">{mod.label}</span>
              </div>
              <p className="text-xs text-slate-400 mb-3">{mod.desc}</p>
              <div className="flex flex-col gap-1">
                {mod.links.map((l) => (
                  <Link
                    key={l.href}
                    href={l.href}
                    className="text-xs text-teal-300 hover:text-white hover:underline"
                  >
                    → {l.text}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-8 rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-4 text-xs text-yellow-200">
          <p className="font-bold mb-1">⚠ Backend requerido</p>
          <p>Corre en WSL: <code className="bg-black/40 px-1 rounded">wsl.exe -d Ubuntu bash /mnt/c/Users/helmu/AppData/Local/Temp/start_backend.sh</code></p>
          <p className="mt-1">Puerto 3000 (Axum) + 3001 (Next.js)</p>
        </div>
      </div>
    </div>
  );
}
