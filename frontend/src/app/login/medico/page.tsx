'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle,
  Key,
  LockKey,
  SealCheck,
  Stethoscope,
  WarningCircle,
} from '@phosphor-icons/react';
import { LoginResponse, medicAppApi } from '@/lib/api';
import { formatRut, normalizeRutForApi, validateRut } from '@/lib/rut';
import { useAuth } from '@/context/AuthContext';

export default function MedicoLoginPage() {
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
      setRutError('El RUT ingresado no supera la verificación Módulo 11.');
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
      setFormError('Ingrese el código 2FA TOTP de 6 dígitos de su aplicación autenticadora.');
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
        className="inline-flex items-center gap-1.5 text-sm font-medium text-clinical-subtext hover:text-clinical-text mb-6"
      >
        <ArrowLeft size={16} weight="bold" />
        Volver a selección de portales
      </Link>

      <div className="rounded-card border-2 border-emerald-600/30 bg-clinical-surface p-6 sm:p-8 shadow-sm">
        <div className="flex items-center gap-3 border-b border-clinical-border pb-5">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-control bg-emerald-50 text-emerald-700">
            <Stethoscope size={24} weight="bold" aria-hidden="true" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-clinical-text">Portal Médicos RNPI</h1>
              <span className="rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 uppercase">
                Acreditado
              </span>
            </div>
            <p className="text-xs text-clinical-subtext">
              Firma Electrónica FEA (Ley 19.799) y Registro Clínico WORM
            </p>
          </div>
        </div>

        {session ? (
          <div
            aria-live="polite"
            className="mt-6 space-y-4 rounded-control border border-emerald-500/30 bg-emerald-50 p-5"
          >
            <div className="flex items-center gap-2 text-emerald-800">
              <CheckCircle size={22} weight="bold" aria-hidden="true" />
              <h2 className="text-base font-bold">Facultativo Autenticado con Éxito</h2>
            </div>
            <p className="text-sm text-clinical-text">
              Bienvenido(a), <strong>Dr(a). {session.user.first_name} {session.user.last_name}</strong> (RNPI{' '}
              <span className="font-mono font-semibold">RNPI-778924</span>).
            </p>
            <div className="flex flex-col gap-2 pt-2">
              <Link
                href="/teleconsulta/room-nuble-2026"
                className="inline-flex min-h-[44px] items-center justify-center rounded-control bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800"
              >
                Ingresar a Box Clínico / Teleconsulta Activa
              </Link>
              <Link
                href="/farmacia/validar"
                className="inline-flex min-h-[44px] items-center justify-center rounded-control border border-clinical-border bg-clinical-surface px-4 text-sm font-semibold text-clinical-text hover:bg-clinical-muted"
              >
                Panel de Validación de Recetas HL7 FHIR
              </Link>
              <button
                type="button"
                onClick={() => setSession(null)}
                className="text-xs text-slate-500 hover:text-slate-800 text-center mt-2"
              >
                Cerrar sesión clínica
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {/* Botón de Demostración Rápida para Defensa */}
            <div className="rounded-control bg-emerald-50/70 border border-emerald-200 p-3 flex items-center justify-between">
              <div className="text-xs text-emerald-900">
                <span className="font-bold">Modo Exposición:</span> Dr. Matías Contreras (RNPI-778924)
              </div>
              <button
                type="button"
                onClick={fillDemo}
                className="text-xs font-semibold text-emerald-700 hover:underline px-2 py-1 rounded bg-white border border-emerald-300 shadow-xs"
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
                RUT Médico <span className="text-clinical-danger">*</span>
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
                    ? 'border-clinical-danger focus:border-clinical-danger focus:ring-clinical-danger/20'
                    : 'border-clinical-border focus:border-emerald-600 focus:ring-emerald-600/20'
                }`}
                required
              />
              {rutError && <p className="mt-1 text-xs text-clinical-danger">{rutError}</p>}
            </div>

            <div>
              <label htmlFor="rnpi" className="block text-sm font-medium text-clinical-text">
                Registro RNPI (Superintendencia de Salud)
              </label>
              <input
                id="rnpi"
                type="text"
                value={rnpi}
                onChange={(e) => setRnpi(e.target.value)}
                placeholder="RNPI-778924"
                className="mt-1.5 block w-full rounded-control border border-clinical-border px-3.5 py-2.5 text-base font-mono focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:ring-offset-2"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-clinical-text">
                Contraseña Clínica <span className="text-clinical-danger">*</span>
              </label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="mt-1.5 block w-full rounded-control border border-clinical-border px-3.5 py-2.5 text-base focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:ring-offset-2"
                required
              />
            </div>

            {/* Campo 2FA TOTP Mandatorio */}
            <div className="rounded-control bg-slate-50 border border-slate-200 p-3.5">
              <label htmlFor="totp" className="block text-sm font-semibold text-clinical-text flex items-center gap-1.5">
                <Key size={16} weight="bold" className="text-emerald-700" />
                Segundo Factor 2FA TOTP (6 Dígitos)
              </label>
              <p className="text-xs text-clinical-subtext mt-0.5">
                Obligatorio para la emisión de recetas electrónicas con FEA (Ley 19.799).
              </p>
              <input
                id="totp"
                type="text"
                maxLength={6}
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                placeholder="123456"
                className="mt-2 block w-full rounded-control border border-clinical-border px-3.5 py-2 text-center text-lg font-mono tracking-widest focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full min-h-[44px] items-center justify-center rounded-control bg-emerald-700 px-4 text-base font-semibold text-white transition-transform hover:bg-emerald-800 active:scale-[0.98] disabled:opacity-50"
            >
              {loading ? 'Verificando Credenciales RNPI...' : 'Acceso Seguro Portal Médico'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
