'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle,
  LockKey,
  ShieldCheck,
  User,
  WarningCircle,
} from '@phosphor-icons/react';
import { LoginResponse, medicAppApi } from '@/lib/api';
import { formatRut, normalizeRutForApi, validateRut } from '@/lib/rut';
import { useAuth } from '@/context/AuthContext';

export default function PacienteLoginPage() {
  const router = useRouter();
  const { user, isAuthenticated, isPatient, login, logout } = useAuth();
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
      setRutError('El RUT ingresado no supera la verificación Módulo 11.');
    } else {
      setRutError(null);
    }
  }

  function fillDemo() {
    setRut('18.293.847-5');
    setPassword('MedicApp2026!');
    setRutError(null);
    setFormError(null);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (loading) return;

    setFormError(null);
    if (!validateRut(rut)) {
      setRutError('Ingrese un RUT chileno válido antes de continuar.');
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
        role_hint: 'PATIENT',
      });
      login(response);
      setSession(response);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'No fue posible autenticar su cuenta de paciente.'
      );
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

      <div className="rounded-card border border-clinical-border bg-clinical-surface p-6 sm:p-8 shadow-sm">
        <div className="flex items-center gap-3 border-b border-clinical-border pb-5">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-control bg-teal-50 text-clinical-primary">
            <User size={24} weight="bold" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-xl font-bold text-clinical-text">Portal Pacientes</h1>
            <p className="text-xs text-clinical-subtext">
              Acceso a teleconsultas, horas médicas y derechos ARCO+P
            </p>
          </div>
        </div>

        {session || (isAuthenticated && isPatient && user) ? (
          <div
            aria-live="polite"
            className="mt-6 space-y-4 rounded-control border border-clinical-primary/30 bg-teal-50 p-5"
          >
            <div className="flex items-center gap-2 text-clinical-primary">
              <CheckCircle size={22} weight="bold" aria-hidden="true" />
              <h2 className="text-base font-bold">Sesión de Paciente Activa</h2>
            </div>
            <p className="text-sm text-clinical-text">
              Bienvenido, <strong>{(session?.user || user)?.first_name} {(session?.user || user)?.last_name}</strong> (RUT{' '}
              <span className="font-mono">{formatRut((session?.user || user)?.rut || '')}</span>).
            </p>
            <div className="flex flex-col gap-2 pt-2">
              <Link
                href="/directorio"
                className="inline-flex min-h-[44px] items-center justify-center rounded-control bg-clinical-primary px-4 text-sm font-semibold text-white hover:bg-clinical-primary-hover"
              >
                Ir al Directorio y Agendar Hora
              </Link>
              <Link
                href="/teleconsulta/room-nuble-2026"
                className="inline-flex min-h-[44px] items-center justify-center rounded-control border border-clinical-border bg-clinical-surface px-4 text-sm font-semibold text-clinical-text hover:bg-clinical-muted"
              >
                Ingresar a Sala de Telemedicina
              </Link>
              <button
                type="button"
                onClick={() => {
                  setSession(null);
                  logout();
                }}
                className="text-xs text-slate-500 hover:text-red-700 text-center mt-2 font-medium"
              >
                Cerrar sesión de paciente
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            {/* Botón de Demostración Rápida para Defensa */}
            <div className="rounded-control bg-slate-50 border border-slate-200 p-3 flex items-center justify-between">
              <div className="text-xs text-slate-600">
                <span className="font-bold text-slate-800">Modo Exposición:</span> Juan Pérez Morales
              </div>
              <button
                type="button"
                onClick={fillDemo}
                className="text-xs font-semibold text-clinical-primary hover:underline px-2 py-1 rounded bg-white border border-clinical-border shadow-xs"
              >
                Cargar Demo (1 Clic)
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
                RUT del Paciente <span className="text-clinical-danger">*</span>
              </label>
              <input
                id="rut"
                type="text"
                autoComplete="username"
                value={rut}
                onChange={(e) => setRut(e.target.value)}
                onBlur={handleRutBlur}
                placeholder="18.293.847-5"
                className={`mt-1.5 block w-full rounded-control border px-3.5 py-2.5 text-base font-mono transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 ${
                  rutError
                    ? 'border-clinical-danger focus:border-clinical-danger focus:ring-clinical-danger/20'
                    : 'border-clinical-border focus:border-clinical-primary focus:ring-clinical-primary/20'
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
                className="mt-1.5 block w-full rounded-control border border-clinical-border px-3.5 py-2.5 text-base focus:border-clinical-primary focus:outline-none focus:ring-2 focus:ring-clinical-primary/20 focus:ring-offset-2"
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full min-h-[44px] items-center justify-center rounded-control bg-clinical-primary px-4 text-base font-semibold text-white transition-transform hover:bg-clinical-primary-hover active:scale-[0.98] disabled:opacity-50"
            >
              {loading ? 'Autenticando...' : 'Iniciar Sesión Paciente'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
