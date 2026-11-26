'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Buildings, ChartBar, Wrench } from '@phosphor-icons/react';
import { useAuth } from '@/context/AuthContext';

type OpType = 'comercial' | 'tecnico';

const OP_OPTIONS: { id: OpType; label: string; desc: string; icon: React.ReactNode; color: string }[] = [
  {
    id: 'comercial',
    label: 'Operador Comercial',
    desc: 'Ve las solicitudes de demo del website y gestiona la cartera de clínicas activas.',
    icon: <ChartBar size={22} weight="duotone" />,
    color: 'border-indigo-400 bg-indigo-50 text-indigo-700',
  },
  {
    id: 'tecnico',
    label: 'Operador Técnico',
    desc: 'Atiende los reclamos técnicos y de servicio que levantan las clínicas SaaS.',
    icon: <Wrench size={22} weight="duotone" />,
    color: 'border-violet-400 bg-violet-50 text-violet-700',
  },
];

export default function IachiLoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [selected, setSelected] = useState<OpType | null>(null);
  const [loading, setLoading] = useState(false);

  function handleLogin() {
    if (!selected) return;
    setLoading(true);
    login({
      access_token: 'demo.jwt.solo-front',
      token_type: 'Bearer',
      expires_in: 86400,
      requires_2fa: false,
      user: {
        id: selected === 'comercial' ? 'usr-op-comercial' : 'usr-op-tecnico',
        first_name: selected === 'comercial' ? 'Helmut' : 'Pedro Matías',
        last_name: selected === 'comercial' ? 'Schweitzer' : 'Contreras Lagos',
        email: selected === 'comercial' ? 'hschweitzer@iachi.cl' : 'pcontreras@iachi.cl',
        rut: selected === 'comercial' ? '12.345.678-9' : '98.765.432-1',
        role: 'OPERATOR',
        sub_role: selected,
        is_2fa_enabled: false,
      },
      demo_mode: true,
    });
    // Store sub_role for the panel to read
    localStorage.setItem('iachi_op_type', selected);
    router.push('/panel/operador');
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2.5 rounded-xl bg-indigo-600">
              <Buildings size={22} weight="bold" className="text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">IACHI SpA</h1>
              <p className="text-xs text-slate-500">Panel interno de operaciones</p>
            </div>
          </div>

          <div className="mb-5 p-3 rounded-xl bg-indigo-50 border border-indigo-200">
            <p className="text-xs font-bold text-indigo-800">Módulo Admin — modo demo</p>
            <p className="text-xs text-indigo-700 mt-0.5">Simula el panel interno de IACHI SpA. Selecciona tu rol de operador.</p>
          </div>

          <div className="grid gap-2 mb-6">
            {OP_OPTIONS.map((op) => (
              <button
                key={op.id}
                onClick={() => setSelected(op.id)}
                className={`flex items-center gap-3 p-3.5 rounded-xl border-2 text-left transition-all ${
                  selected === op.id
                    ? `${op.color} ring-2 ring-offset-1 ring-current`
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <span className={`p-1.5 rounded-lg ${selected === op.id ? '' : 'bg-slate-100 text-slate-500'}`}>
                  {op.icon}
                </span>
                <div>
                  <p className="text-sm font-semibold text-slate-900">{op.label}</p>
                  <p className="text-xs text-slate-500">{op.desc}</p>
                </div>
              </button>
            ))}
          </div>

          <button
            onClick={handleLogin}
            disabled={!selected || loading}
            className="w-full py-3 rounded-xl bg-indigo-600 text-white font-semibold text-sm hover:bg-indigo-700 transition-colors disabled:opacity-40"
          >
            {loading ? 'Ingresando…' : 'Ingresar →'}
          </button>
        </div>
      </div>
    </div>
  );
}
