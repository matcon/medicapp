'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Buildings,
  CheckCircle,
  WarningCircle,
} from '@phosphor-icons/react';
import { LoginResponse, medicAppApi } from '@/lib/api';
import { formatRut, normalizeRutForApi, validateRut } from '@/lib/rut';
import { useAuth } from '@/context/AuthContext';

export default function RecepcionLoginPage() {
  const router = useRouter();
  const { user, isAuthenticated, isReceptionist, login, logout } = useAuth();
  const [rut, setRut] = useState('');
  const [password, setPassword] = useState('');
  const [rutError, setRutError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [session, setSession] = useState<LoginResponse | null>(null);

  function handleRutBlur() {
    if (!rut.trim()) {
      setRutError(null);
      return;
    }
    setRut(formatRut(rut));
    if (!validateRut(rut)) {
      setRutError('El RUT ingresado no es válido.');
    } else {
      setRutError(null);
    }
  }

  function fillDemo() {
    setRut('16.901.234-5');
    setPassword('MedicApp2026!');
    setRutError(null);
    setFormError(null);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (loading) return;

    setFormError(null);
    if (!validateRut(rut)) {
      setRutError('Ingrese un RUT válido antes de continuar.');
      return;
    }
    if (password.length < 8) {
      setFormError('La contraseña debe tener al menos 8 caracteres.');
      return;
    }

    setLoading(true);
    try {
      const response = await medicAppApi.login({
        rut: normalizeRutForApi(rut),
        password,
        role_hint: 'RECEPTIONIST',
      });
      login(response);
      setSession(response);
      router.push('/panel/recepcion');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'No fue posible iniciar sesión en Recepción.'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-12 sm:px-6">
      <Link
        href="/login"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 mb-6"
      >
        <ArrowLeft size={16} weight="bold" />
        Volver a selección de portales
      </Link>

      <div className="rounded-card border-2 border-amber-300/70 bg-white p-6 sm:p-8 shadow-clinical-sm">
        <div className="flex items-center gap-3 border-b border-slate-200 pb-5">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-control bg-amber-50 text-amber-700">
            <Buildings size={24} weight="bold" aria-hidden="true" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900">Portal Recepción / Secretaría</h1>
              <span className="rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold px-2 py-0.5 uppercase">
                Institucional
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Agenda presencial, gestión de pacientes, cobro en mesón y cierre de caja
            </p>
          </div>
        </div>

        {session || (isAuthenticated && isReceptionist && user) ? (
          <div
            aria-live="polite"
            className="mt-6 space-y-4 rounded-control border border-amber-300 bg-amber-50 p-5"
          >
            <div className="flex items-center gap-2 text-amber-900">
              <CheckCircle size={22} weight="bold" aria-hidden="true" />
              <h2 className="text-base font-bold">Sesión de Recepción Activa</h2>
            </div>
            <p className="text-sm text-slate-700">
              Bienvenida,{' '}
              <strong>
                {(session?.user || user)?.first_name} {(session?.user || user)?.last_name}
              </strong>{' '}
              (Centro Médico IACHI Chillán).
            </p>
            <div className="flex flex-col gap-2 pt-2">
              <Link
                href="/panel/recepcion"
                className="inline-flex min-h-[44px] items-center justify-center rounded-control bg-amber-600 px-4 text-sm font-semibold text-white hover:bg-amber-700"
              >
                Abrir Panel de Recepción y Agenda
              </Link>
              <button
                type="button"
                onClick={() => {
                  setSession(null);
                  logout();
                }}
                className="text-xs text-slate-500 hover:text-red-700 text-center mt-2 font-medium"
              >
                Cerrar sesión
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="rounded-control bg-amber-50/80 border border-amber-200 p-3 flex items-center justify-between gap-2">
              <div className="text-xs text-amber-950">
                <span className="font-bold">Acceso Demo:</span> Sofía Morales (Secretaría)
              </div>
              <button
                type="button"
                onClick={fillDemo}
                className="text-xs font-semibold text-amber-800 hover:underline px-2.5 py-1 rounded bg-white border border-amber-300 shadow-xs shrink-0"
              >
                Cargar Demo (1 Clic)
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-control border border-red-200 bg-red-50 p-3.5 text-xs text-red-800"
              >
                <WarningCircle size={18} weight="bold" className="shrink-0 mt-0.5" />
                <p>{formError}</p>
              </div>
            )}

            <div>
              <label htmlFor="rut" className="block text-sm font-medium text-slate-800">
                RUT Personal de Recepción <span className="text-red-600">*</span>
              </label>
              <input
                id="rut"
                type="text"
                autoComplete="username"
                value={rut}
                onChange={(e) => setRut(e.target.value)}
                onBlur={handleRutBlur}
                placeholder="16.901.234-5"
                className={`mt-1.5 block w-full rounded-control border px-3.5 py-2.5 text-base font-mono transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 ${
                  rutError
                    ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
                    : 'border-slate-300 focus:border-amber-600 focus:ring-amber-200'
                }`}
                required
              />
              {rutError && <p className="mt-1 text-xs text-red-600">{rutError}</p>}
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-slate-800">
                Contraseña <span className="text-red-600">*</span>
              </label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="mt-1.5 block w-full rounded-control border border-slate-300 px-3.5 py-2.5 text-base focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-200 focus:ring-offset-2"
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full min-h-[44px] items-center justify-center rounded-control bg-amber-600 px-4 text-base font-semibold text-white transition-all hover:bg-amber-700 active:scale-[0.98] disabled:opacity-50"
            >
              {loading ? 'Ingresando...' : 'Ingresar a Panel de Recepción'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
