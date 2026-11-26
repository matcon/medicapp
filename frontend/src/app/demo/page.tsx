'use client';

import Link from 'next/link';
import { ArrowRight, Globe, Buildings, Stethoscope } from '@phosphor-icons/react';

const MODULES = [
  {
    id: 'A',
    icon: <Globe size={28} weight="duotone" className="text-teal-600" />,
    color: 'border-teal-500 bg-teal-50',
    badge: 'Módulo A',
    badgeColor: 'bg-teal-700',
    title: 'Website Medicap',
    desc: 'Sitio público donde una clínica interesada conoce el producto y solicita una demostración.',
    flows: [
      { label: 'Landing principal', href: '/' },
      { label: 'Formulario solicitar demo', href: '/plataforma' },
    ],
  },
  {
    id: 'B',
    icon: <Buildings size={28} weight="duotone" className="text-indigo-600" />,
    color: 'border-indigo-500 bg-indigo-50',
    badge: 'Módulo B',
    badgeColor: 'bg-indigo-700',
    title: 'Admin IACHI',
    desc: 'Panel interno de IACHI SpA. Recibe solicitudes de demo, crea instancias de la clínica e invita al administrador.',
    flows: [
      { label: 'Login operador IACHI', href: '/iachi' },
      { label: 'Panel operador (solicitudes + clínicas)', href: '/panel/operador' },
      { label: 'Activar cuenta por invitación', href: '/invitacion?token=demo-inv-001' },
    ],
    creds: { label: 'Demo credentials', rut: '11.111.111-1', pass: 'Operador2026!' },
  },
  {
    id: 'C',
    icon: <Stethoscope size={28} weight="duotone" className="text-emerald-600" />,
    color: 'border-emerald-500 bg-emerald-50',
    badge: 'Módulo C',
    badgeColor: 'bg-emerald-700',
    title: 'Software Clínica — IACHI Chillán',
    desc: 'El software que usa la clínica contratada. Agenda pública para pacientes, panel de médico, recepción y administración.',
    sections: [
      {
        heading: 'Paciente (sin login)',
        flows: [
          { label: 'Agenda pública → reservar hora → link teleconsulta', href: '/agenda/centro-medico-iachi-chillan' },
          { label: 'Sala teleconsulta (demo)', href: '/teleconsulta/room-demo-2026' },
        ],
      },
      {
        heading: 'Staff clínica (con login)',
        flows: [
          { label: 'Login clínica', href: '/login' },
          { label: 'Panel médico', href: '/panel/medico' },
          { label: 'Panel recepción', href: '/panel/recepcion' },
          { label: 'Panel admin clínica', href: '/panel/admin' },
        ],
        creds: [
          { rol: 'Médico', rut: '15.892.410-2', pass: 'Medico2026!' },
          { rol: 'Recepción', rut: '16.901.234-5', pass: 'Recepcion2026!' },
          { rol: 'Admin', rut: '12.345.678-5', pass: 'Admin2026!' },
        ],
      },
    ],
  },
];

export default function DemoPage() {
  return (
    <div className="min-h-screen bg-slate-50">
      <div className="mx-auto max-w-4xl px-6 py-14">
        {/* Header */}
        <div className="mb-10 text-center">
          <span className="inline-block rounded-full bg-slate-900 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white mb-4">
            Prototipo funcional · Proyecto de Título INACAP 2026
          </span>
          <h1 className="text-3xl font-extrabold text-slate-900">Navegador de flujos — Medicap</h1>
          <p className="mt-2 text-slate-600 max-w-xl mx-auto text-sm">
            Tres módulos independientes. Haz clic en cualquier flujo para entrar directamente.
            Todo funciona en modo <strong>OFFLINE</strong> — sin backend.
          </p>
        </div>

        <div className="space-y-6">
          {MODULES.map((mod) => (
            <div key={mod.id} className={`rounded-2xl border-2 ${mod.color} overflow-hidden`}>
              {/* Module header */}
              <div className="px-6 py-4 flex items-center gap-4 border-b border-current/10">
                <div className="p-2 bg-white rounded-xl shadow-sm">{mod.icon}</div>
                <div className="flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-xs font-bold text-white px-2 py-0.5 rounded-full ${mod.badgeColor}`}>
                      {mod.badge}
                    </span>
                    <h2 className="text-lg font-bold text-slate-900">{mod.title}</h2>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 max-w-lg">{mod.desc}</p>
                </div>
              </div>

              {/* Flows */}
              <div className="px-6 py-4 bg-white/60">
                {'flows' in mod && mod.flows && (
                  <div className="space-y-2">
                    {mod.flows.map((f) => (
                      <Link
                        key={f.href}
                        href={f.href}
                        className="flex items-center justify-between p-3 rounded-xl bg-white border border-slate-200 hover:border-teal-400 hover:shadow-sm transition-all group"
                      >
                        <span className="text-sm font-medium text-slate-800">{f.label}</span>
                        <ArrowRight size={16} className="text-slate-400 group-hover:text-teal-600 transition-colors" />
                      </Link>
                    ))}
                  </div>
                )}

                {'sections' in mod && mod.sections && (
                  <div className="space-y-5">
                    {mod.sections.map((sec) => (
                      <div key={sec.heading}>
                        <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">{sec.heading}</p>
                        <div className="space-y-2">
                          {sec.flows.map((f) => (
                            <Link
                              key={f.href}
                              href={f.href}
                              className="flex items-center justify-between p-3 rounded-xl bg-white border border-slate-200 hover:border-emerald-400 hover:shadow-sm transition-all group"
                            >
                              <span className="text-sm font-medium text-slate-800">{f.label}</span>
                              <ArrowRight size={16} className="text-slate-400 group-hover:text-emerald-600 transition-colors" />
                            </Link>
                          ))}
                        </div>
                        {'creds' in sec && sec.creds && (
                          <div className="mt-3 p-3 rounded-xl bg-slate-100 border border-slate-200">
                            <p className="text-xs font-bold text-slate-500 mb-2">Credenciales demo (modo offline — cualquier contraseña)</p>
                            <div className="grid gap-1">
                              {sec.creds.map((c) => (
                                <div key={c.rol} className="flex items-center gap-3 text-xs text-slate-700">
                                  <span className="w-20 font-semibold">{c.rol}</span>
                                  <span className="font-mono">{c.rut}</span>
                                  <span className="text-slate-400">/</span>
                                  <span className="font-mono">{c.pass}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {'creds' in mod && mod.creds && (
                  <div className="mt-3 p-3 rounded-xl bg-slate-100 border border-slate-200">
                    <p className="text-xs font-bold text-slate-500 mb-1">{mod.creds.label}</p>
                    <p className="text-xs font-mono text-slate-700">
                      RUT: {mod.creds.rut} &nbsp;/&nbsp; Pass: {mod.creds.pass}
                    </p>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        <p className="mt-10 text-center text-xs text-slate-400">
          Medicap · Proyecto de Título · Helmut Schweitzer · INACAP 2026
        </p>
      </div>
    </div>
  );
}
