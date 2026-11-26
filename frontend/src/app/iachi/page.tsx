'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Buildings, ArrowLeft, WarningCircle } from '@phosphor-icons/react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';

export default function IachiLoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleDemoLogin() {
    setLoading(true);
    setError('');
    try {
      // En modo solo-front, login directo sin backend
      login({
        access_token: 'demo.jwt.solo-front',
        token_type: 'Bearer',
        expires_in: 86400,
        requires_2fa: false,
        user: {
          id: 'usr-op-001',
          first_name: 'Operador',
          last_name: 'IACHI',
          email: 'operador@iachi.cl',
          rut: '11111111-1',
          role: 'OPERATOR',
          is_2fa_enabled: false,
        },
        demo_mode: true,
      });
      router.push('/panel/operador');
    } catch {
      setError('Error en login demo');
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 mb-6"
        >
          <ArrowLeft size={14} /> Volver al inicio
        </Link>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-8">
          {/* Logo + título */}
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2.5 rounded-xl bg-indigo-600">
              <Buildings size={22} weight="bold" className="text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">IACHI SpA</h1>
              <p className="text-xs text-slate-500">Panel interno de operaciones</p>
            </div>
          </div>

          <p className="text-sm text-slate-600 mb-6">
            Acceso exclusivo para el equipo operador de <strong>IACHI SpA</strong>.
            Desde aquí se gestionan las solicitudes de demo y las instancias del software.
          </p>

          {/* Credenciales demo */}
          <div className="mb-5 p-3 rounded-xl bg-indigo-50 border border-indigo-200">
            <p className="text-xs font-bold text-indigo-800 mb-1">Demo — modo offline</p>
            <p className="text-xs text-indigo-700 font-mono">RUT: 11.111.111-1</p>
            <p className="text-xs text-indigo-700 font-mono">Pass: Operador2026!</p>
          </div>

          {error && (
            <p className="mb-4 text-xs text-red-600 flex items-center gap-1">
              <WarningCircle size={13} /> {error}
            </p>
          )}

          <button
            onClick={handleDemoLogin}
            disabled={loading}
            className="w-full py-3 rounded-xl bg-indigo-600 text-white font-semibold text-sm hover:bg-indigo-700 transition-colors disabled:opacity-60"
          >
            {loading ? 'Ingresando…' : 'Ingresar como operador demo'}
          </button>

          <p className="mt-4 text-center text-xs text-slate-400">
            ¿Eres una clínica?{' '}
            <Link href="/plataforma" className="text-teal-700 hover:underline font-medium">
              Solicita una demo aquí
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
