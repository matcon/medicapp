'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle,
  IdentificationCard,
  User,
  WarningCircle,
} from '@phosphor-icons/react';
import { LoginResponse, medicAppApi } from '@/lib/api';
import { formatRut, normalizeRutForApi, validateRut } from '@/lib/rut';
import { useAuth } from '@/context/AuthContext';

export default function PacienteLoginPage() {
  const router = useRouter();
  const { user, isAuthenticated, isPatient, login, logout, loginWithClaveUnicaDemo } = useAuth();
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
    setRut('18.293.847-5');
    setPassword('MedicApp2026!');
    setRutError(null);
    setFormError(null);
  }

  async function handleClaveUnicaLogin() {
    if (loading) return;
    setFormError(null);
    setLoading(true);
    try {
      const response = await loginWithClaveUnicaDemo();
      setSession(response);
      router.push('/panel/paciente');
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'No fue posible completar la federación con ClaveÚnica.'
      );
    } finally {
      setLoading(false);
    }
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
      router.push('/panel/paciente');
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
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 mb-6"
      >
        <ArrowLeft size={16} weight="bold" />
        Volver a selección de portales
      </Link>

      <div className="rounded-card border border-slate-200 bg-white p-6 sm:p-8 shadow-clinical-sm">
        <div className="flex items-center gap-3 border-b border-slate-200 pb-5">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-control bg-teal-50 text-medical-teal">
            <User size={24} weight="bold" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Portal Pacientes</h1>
            <p className="text-xs text-slate-500">
              Revisa tus horas agendadas, comprobantes de pago y recetas electrónicas
            </p>
          </div>
        </div>

        {session || (isAuthenticated && isPatient && user) ? (
          <div
            aria-live="polite"
            className="mt-6 space-y-4 rounded-control border border-teal-200 bg-teal-50 p-5"
          >
            <div className="flex items-center gap-2 text-medical-teal">
              <CheckCircle size={22} weight="bold" aria-hidden="true" />
              <h2 className="text-base font-bold">Sesión de Paciente Activa</h2>
            </div>
            <p className="text-sm text-slate-700">
              Bienvenido,{' '}
              <strong>
                {(session?.user || user)?.first_name} {(session?.user || user)?.last_name}
              </strong>{' '}
              (RUT <span className="font-mono">{formatRut((session?.user || user)?.rut || '')}</span>).
            </p>
            <div className="flex flex-col gap-2 pt-2">
              <Link
                href="/panel/paciente"
                className="inline-flex min-h-[44px] items-center justify-center rounded-control bg-medical-teal px-4 text-sm font-semibold text-white hover:bg-teal-700"
              >
                Ver Mis Horas y Comprobantes
              </Link>
              <Link
                href="/directorio"
                className="inline-flex min-h-[44px] items-center justify-center rounded-control border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Agendar Nueva Hora Médica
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
            <div className="rounded-control bg-slate-50 border border-slate-200 p-3 flex items-center justify-between">
              <div className="text-xs text-slate-600">
                <span className="font-bold text-slate-800">Acceso Demo:</span> Juan Pérez Morales
              </div>
              <button
                type="button"
                onClick={fillDemo}
                className="text-xs font-semibold text-medical-teal hover:underline px-2.5 py-1 rounded bg-white border border-slate-200 shadow-xs"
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
                RUT del Paciente <span className="text-red-600">*</span>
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
                    ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
                    : 'border-slate-300 focus:border-medical-teal focus:ring-teal-200'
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
                className="mt-1.5 block w-full rounded-control border border-slate-300 px-3.5 py-2.5 text-base focus:border-medical-teal focus:outline-none focus:ring-2 focus:ring-teal-200 focus:ring-offset-2"
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full min-h-[44px] items-center justify-center rounded-control bg-medical-teal px-4 text-base font-semibold text-white transition-all hover:bg-teal-700 active:scale-[0.98] disabled:opacity-50"
            >
              {loading ? 'Ingresando...' : 'Iniciar Sesión'}
            </button>

            <div className="relative py-1">
              <div className="absolute inset-0 flex items-center" aria-hidden="true">
                <div className="w-full border-t border-slate-200" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-white px-2.5 font-medium text-slate-500">
                  O federación estatal OIDC (UC-10)
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClaveUnicaLogin}
              disabled={loading}
              className="inline-flex w-full min-h-[44px] items-center justify-center gap-2 rounded-control border-2 border-[#0F69C4] bg-[#0F69C4] px-4 text-sm font-semibold text-white transition-all hover:bg-[#0B539C] active:scale-[0.98] disabled:opacity-50"
            >
              <IdentificationCard size={20} weight="bold" aria-hidden="true" />
              Ingresar con ClaveÚnica (OIDC Estado)
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
