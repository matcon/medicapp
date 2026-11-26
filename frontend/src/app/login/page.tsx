'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Stethoscope, User, Buildings, LockKey } from '@phosphor-icons/react';
import { useAuth } from '@/context/AuthContext';

type Role = 'medico' | 'recepcion' | 'admin' | 'paciente';

const ROLES: { id: Role; label: string; desc: string; icon: React.ReactNode; color: string; ring: string; dest: string }[] = [
  {
    id: 'medico',
    label: 'Médico',
    desc: 'Agenda del día, teleconsultas y ficha clínica',
    icon: <Stethoscope size={22} weight="duotone" />,
    color: 'border-emerald-400 bg-emerald-50 text-emerald-700',
    ring: 'ring-emerald-400',
    dest: '/panel/medico',
  },
  {
    id: 'recepcion',
    label: 'Recepción',
    desc: 'Agenda presencial, pagos y sala de espera',
    icon: <Buildings size={22} weight="duotone" />,
    color: 'border-amber-400 bg-amber-50 text-amber-700',
    ring: 'ring-amber-400',
    dest: '/panel/recepcion',
  },
  {
    id: 'admin',
    label: 'Admin clínica',
    desc: 'Configuración de la clínica e invitación de personal',
    icon: <LockKey size={22} weight="duotone" />,
    color: 'border-indigo-400 bg-indigo-50 text-indigo-700',
    ring: 'ring-indigo-400',
    dest: '/panel/admin',
  },
  {
    id: 'paciente',
    label: 'Paciente',
    desc: 'Mis citas, recetas y teleconsultas',
    icon: <User size={22} weight="duotone" />,
    color: 'border-teal-400 bg-teal-50 text-teal-700',
    ring: 'ring-teal-400',
    dest: '/panel/paciente',
  },
];

const DEMO_USERS: Record<Role, { id: string; first_name: string; last_name: string; email: string; rut: string; role: 'DOCTOR' | 'RECEPTIONIST' | 'ADMIN' | 'PATIENT' }> = {
  medico:    { id: 'usr-doc-101', first_name: 'Dra. Marcela', last_name: 'Gonzalez Rojas',  email: 'mgonzalez@iachi.cl',  rut: '15892410-2', role: 'DOCTOR'       },
  recepcion: { id: 'usr-rec-101', first_name: 'Sofía',        last_name: 'Morales Vera',    email: 'recepcion@iachi.cl', rut: '16901234-5', role: 'RECEPTIONIST'  },
  admin:     { id: 'usr-adm-001', first_name: 'Pedro M.',     last_name: 'Contreras Lagos', email: 'dpo@iachi.cl',       rut: '12345678-5', role: 'ADMIN'         },
  paciente:  { id: 'usr-pac-001', first_name: 'Juan',         last_name: 'Pérez Morales',   email: 'juan@nuble.cl',      rut: '18293847-5', role: 'PATIENT'       },
};

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [selected, setSelected] = useState<Role | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleLogin() {
    if (!selected) return;
    setLoading(true);
    const u = DEMO_USERS[selected];
    login({
      access_token: 'demo.jwt.solo-front',
      token_type: 'Bearer',
      expires_in: 86400,
      requires_2fa: false,
      user: { ...u, is_2fa_enabled: false },
      demo_mode: true,
    });
    router.push(ROLES.find(r => r.id === selected)!.dest);
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="w-full max-w-md">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 mb-6">
          <ArrowLeft size={14} /> Volver
        </Link>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-8">
          <div className="mb-1 text-xs font-bold uppercase tracking-widest text-slate-400">Software clínica</div>
          <h1 className="text-xl font-bold text-slate-900 mb-1">Centro Médico IACHI Chillán</h1>
          <p className="text-sm text-slate-500 mb-6">Selecciona tu rol para ingresar</p>

          {/* Demo badge */}
          <div className="mb-5 p-3 rounded-xl bg-blue-50 border border-blue-200">
            <p className="text-xs font-bold text-blue-800">Modo demo — sin backend</p>
            <p className="text-xs text-blue-700 mt-0.5">Selecciona un rol y haz clic en "Ingresar". Las credenciales no importan.</p>
          </div>

          {/* Role selector */}
          <div className="grid gap-2 mb-6">
            {ROLES.map((r) => (
              <button
                key={r.id}
                onClick={() => setSelected(r.id)}
                className={`flex items-center gap-3 p-3.5 rounded-xl border-2 text-left transition-all ${
                  selected === r.id
                    ? `${r.color} ring-2 ${r.ring}`
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <span className={`p-1.5 rounded-lg ${selected === r.id ? '' : 'bg-slate-100 text-slate-500'}`}>
                  {r.icon}
                </span>
                <div>
                  <p className="text-sm font-semibold text-slate-900">{r.label}</p>
                  <p className="text-xs text-slate-500">{r.desc}</p>
                </div>
              </button>
            ))}
          </div>

          <button
            onClick={handleLogin}
            disabled={!selected || loading}
            className="w-full py-3 rounded-xl bg-teal-700 text-white font-semibold text-sm hover:bg-teal-800 transition-colors disabled:opacity-40"
          >
            {loading ? 'Ingresando…' : 'Ingresar →'}
          </button>

          <div className="mt-4 text-center text-xs text-slate-400">
            ¿Paciente sin cuenta?{' '}
            <Link href="/agenda/centro-medico-iachi-chillan" className="text-teal-700 hover:underline font-medium">
              Reserva una hora aquí
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
