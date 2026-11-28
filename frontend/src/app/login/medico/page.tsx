'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle,
  Key,
  Stethoscope,
  VideoCamera,
  WarningCircle,
} from '@phosphor-icons/react';
import { LoginResponse, medicAppApi } from '@/lib/api';
import { formatRut, normalizeRutForApi, validateRut } from '@/lib/rut';
import { useAuth } from '@/context/AuthContext';

export default function MedicoLoginPage() {
  const router = useRouter();
  const { user, isAuthenticated, isDoctor, login, logout } = useAuth();
  const [rut, setRut] = useState('');
  const [password, setPassword] = useState('');
  const [rnpi, setRnpi] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [awaiting2fa, setAwaiting2fa] = useState(false);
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
    setRut('15.892.410-2');
    setRnpi('RNPI-778924');
    setPassword('MedicApp2026!');
    setTotpCode('123456');
    setRutError(null);
    setFormError(null);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (loading) return;

    setFormError(null);
    if (!validateRut(rut)) {
      setRutError('Ingrese un RUT médico válido antes de continuar.');
      return;
    }
    if (password.length < 8) {
      setFormError('La contraseña clínica debe tener al menos 8 caracteres.');
      return;
    }
    if (awaiting2fa && !/^[0-9]{6}$/.test(totpCode.trim())) {
      setFormError('Ingrese el código de verificación de 6 dígitos.');
      return;
    }

    setLoading(true);
    try {
      const response = await medicAppApi.login({
        rut: normalizeRutForApi(rut),
        password,
        totp_code: totpCode.trim() || undefined,
        role_hint: 'DOCTOR',
      });

      if (response.requires_2fa) {
        setAwaiting2fa(true);
      } else {
        login(response);
        setSession(response);
        router.push('/panel/medico');
      }
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'No fue posible autenticar sus credenciales médicas.'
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

      <div className="rounded-card border-2 border-emerald-600/30 bg-white p-6 sm:p-8 shadow-clinical-sm">
        <div className="flex items-center gap-3 border-b border-slate-200 pb-5">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-control bg-emerald-50 text-emerald-700">
            <Stethoscope size={24} weight="bold" aria-hidden="true" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900">Portal Médicos RNPI</h1>
              <span className="rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 uppercase">
                Acreditado
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Agenda diaria, ficha clínica resguardada y Receta Electrónica (Ley 19.799)
            </p>
          </div>
        </div>

        {session || (isAuthenticated && isDoctor && user) ? (
          <div
            aria-live="polite"
            className="mt-6 space-y-4 rounded-control border border-emerald-500/30 bg-emerald-50 p-5"
          >
            <div className="flex items-center gap-2 text-emerald-800">
              <CheckCircle size={22} weight="bold" aria-hidden="true" />
              <h2 className="text-base font-bold">Sesión Médica Activa</h2>
            </div>
            <p className="text-sm text-slate-700">
              Bienvenido(a),{' '}
              <strong>
                Dr(a). {(session?.user || user)?.first_name} {(session?.user || user)?.last_name}
              </strong>
              .
            </p>
            <div className="flex flex-col gap-2 pt-2">
              <Link
                href="/teleconsulta/room-nuble-2026?appointmentId=d1111111-1111-4111-8111-111111111111"
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-control bg-gradient-to-r from-emerald-700 to-teal-600 px-4 text-sm font-black text-white shadow-md hover:from-emerald-600 hover:to-teal-500 transition-all"
              >
                <VideoCamera size={20} weight="bold" className="animate-pulse" />
                Iniciar Videollamada con Paciente Juan Pérez
              </Link>
              <Link
                href="/panel/medico"
                className="inline-flex min-h-[44px] items-center justify-center rounded-control bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800"
              >
                Abrir Panel Médico y Agenda del Día
              </Link>
              <Link
                href="/farmacia/validar"
                className="inline-flex min-h-[44px] items-center justify-center rounded-control border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Validación de Recetas Electrónicas
              </Link>
              <button
                type="button"
                onClick={() => {
                  setSession(null);
                  logout();
                }}
                className="text-xs text-slate-500 hover:text-red-700 text-center mt-2"
              >
                Cerrar sesión clínica
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="rounded-control bg-emerald-50/70 border border-emerald-200 p-3 flex items-center justify-between gap-2">
              <div className="text-xs text-emerald-900">
                <span className="font-bold">Acceso Demo:</span> Dr. Matías Contreras (RNPI-778924)
              </div>
              <button
                type="button"
                onClick={fillDemo}
                className="text-xs font-semibold text-emerald-700 hover:underline px-2.5 py-1 rounded bg-white border border-emerald-300 shadow-xs shrink-0"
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
                RUT Médico <span className="text-red-600">*</span>
              </label>
              <input
                id="rut"
                type="text"
                autoComplete="username"
                value={rut}
                onChange={(e) => setRut(e.target.value)}
                onBlur={handleRutBlur}
                placeholder="15.892.410-2"
                className={`mt-1.5 block w-full rounded-control border px-3.5 py-2.5 text-base font-mono transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 ${
                  rutError
                    ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
                    : 'border-slate-300 focus:border-emerald-600 focus:ring-emerald-200'
                }`}
                required
              />
              {rutError && <p className="mt-1 text-xs text-red-600">{rutError}</p>}
            </div>

            <div>
              <label htmlFor="rnpi" className="block text-sm font-medium text-slate-800">
                Registro RNPI (Superintendencia de Salud)
              </label>
              <input
                id="rnpi"
                type="text"
                value={rnpi}
                onChange={(e) => setRnpi(e.target.value)}
                placeholder="RNPI-778924"
                className="mt-1.5 block w-full rounded-control border border-slate-300 px-3.5 py-2.5 text-base font-mono focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-200 focus:ring-offset-2"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-slate-800">
                Contraseña Clínica <span className="text-red-600">*</span>
              </label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="mt-1.5 block w-full rounded-control border border-slate-300 px-3.5 py-2.5 text-base focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-200 focus:ring-offset-2"
                required
              />
            </div>

            <div className="rounded-control bg-slate-50 border border-slate-200 p-3.5">
              <label
                htmlFor="totp"
                className="block text-sm font-semibold text-slate-800 flex items-center gap-1.5"
              >
                <Key size={16} weight="bold" className="text-emerald-700" />
                Código de Verificación en 2 Pasos (6 dígitos)
              </label>
              <p className="text-xs text-slate-500 mt-0.5">
                Requerido para acceder a fichas clínicas y emitir recetas electrónicas (Ley 19.799).
              </p>
              <input
                id="totp"
                type="text"
                maxLength={6}
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                placeholder="123456"
                className="mt-2 block w-full rounded-control border border-slate-300 px-3.5 py-2 text-center text-lg font-mono tracking-widest focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-200"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full min-h-[44px] items-center justify-center rounded-control bg-emerald-700 px-4 text-base font-semibold text-white transition-all hover:bg-emerald-800 active:scale-[0.98] disabled:opacity-50"
            >
              {loading ? 'Verificando credenciales...' : 'Ingresar al Panel Médico'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
