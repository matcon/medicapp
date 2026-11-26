'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Buildings, CheckCircle, WarningCircle } from '@phosphor-icons/react';
import { LoginResponse, medicAppApi } from '@/lib/api';
import { formatRut, normalizeRutForApi, validateRut } from '@/lib/rut';
import { useAuth } from '@/context/AuthContext';

export default function OperadorLoginPage() {
  const { login } = useAuth();
  const [rut, setRut] = useState('');
  const [password, setPassword] = useState('');
  const [rutError, setRutError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [session, setSession] = useState<LoginResponse | null>(null);

  function handleRutBlur() {
    if (!rut.trim()) { setRutError(null); return; }
    setRut(formatRut(rut));
    if (!validateRut(rut)) {
      setRutError('El RUT ingresado no supera la verificación Módulo 11.');
    } else {
      setRutError(null);
    }
  }

  function fillDemo() {
    setRut('11.111.111-1');
    setPassword('Operador2026!');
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
        role_hint: 'OPERATOR',
      });
      login(response);
      setSession(response);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No fue posible autenticar las credenciales.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-12 sm:px-6">
      <Link
        href="/login"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-clinical-subtext hover:text-clinical-text mb-6"
      >
        <ArrowLeft size={16} weight="bold" />
        Volver a selección de portales
      </Link>

      <div className="rounded-card border-2 border-primary bg-clinical-surface p-6 sm:p-8 shadow-md">
        <div className="flex items-center gap-3 border-b border-clinical-border pb-5">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-control bg-primary text-white">
            <Buildings size={24} weight="bold" aria-hidden="true" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-content">Portal Operador IACHI</h1>
              <span className="rounded-full bg-primary text-white text-[10px] font-bold px-2 py-0.5 uppercase tracking-wider">
                Interno
              </span>
            </div>
            <p className="text-xs text-clinical-subtext">
              Gestión de instituciones y solicitudes comerciales
            </p>
          </div>
        </div>

        {session ? (
          <div
            aria-live="polite"
            className="mt-6 space-y-4 rounded-control border border-green-300 bg-green-50 p-5"
          >
            <div className="flex items-center gap-2 text-green-800">
              <CheckCircle size={22} weight="bold" aria-hidden="true" />
              <h2 className="text-base font-bold">Sesión autorizada</h2>
            </div>
            <p className="text-sm text-clinical-text">
              Bienvenido, <strong>{session.user.first_name} {session.user.last_name}</strong> (
              <span className="font-mono font-semibold">OPERATOR</span>).
            </p>
            <Link
              href="/panel/operador"
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-control bg-primary px-4 text-sm font-semibold text-white hover:opacity-90"
            >
              Ir al Panel Operador
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="rounded-control bg-blue-50 border border-blue-200 p-3 flex items-center justify-between">
              <div className="text-xs text-blue-900">
                <span className="font-bold">Demo:</span> Operador IACHI SpA
              </div>
              <button
                type="button"
                onClick={fillDemo}
                className="text-xs font-semibold text-blue-900 hover:underline px-2 py-1 rounded bg-white border border-blue-200 shadow-xs"
              >
                Cargar Demo
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-control border border-clinical-danger/30 bg-red-50 p-3.5 text-xs text-clinical-danger"
              >
                <WarningCircle size={18} weight="bold" className="shrink-0 mt-0.5" />
                <p>{formError}</p>
              </div>
            )}

            <div>
              <label htmlFor="rut" className="block text-sm font-medium text-clinical-text">
                RUT operador <span className="text-clinical-danger">*</span>
              </label>
              <input
                id="rut"
                type="text"
                autoComplete="username"
                value={rut}
                onChange={(e) => setRut(e.target.value)}
                onBlur={handleRutBlur}
                placeholder="11.111.111-1"
                className={`mt-1.5 block w-full rounded-control border px-3.5 py-2.5 text-base font-mono transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 ${
                  rutError
                    ? 'border-clinical-danger focus:border-clinical-danger focus:ring-clinical-danger/20'
                    : 'border-clinical-border focus:border-primary focus:ring-primary/20'
                }`}
                required
              />
              {rutError && <p className="mt-1 text-xs text-clinical-danger">{rutError}</p>}
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-clinical-text">
                Contraseña <span className="text-clinical-danger">*</span>
              </label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="mt-1.5 block w-full rounded-control border border-clinical-border px-3.5 py-2.5 text-base focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 focus:ring-offset-2"
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full min-h-[44px] items-center justify-center rounded-control bg-primary px-4 text-base font-semibold text-white transition-transform hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
            >
              {loading ? 'Autenticando...' : 'Acceder al panel operador'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
