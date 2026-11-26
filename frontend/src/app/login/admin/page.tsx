'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle,
  Eye,
  Key,
  LockKey,
  ShieldCheck,
  WarningCircle,
} from '@phosphor-icons/react';
import { LoginResponse, medicAppApi } from '@/lib/api';
import { formatRut, normalizeRutForApi, validateRut } from '@/lib/rut';
import { useAuth } from '@/context/AuthContext';

export default function AdminLoginPage() {
  const { user, isAuthenticated, isAdmin, login, logout } = useAuth();
  const router = useRouter();
  const [rut, setRut] = useState('');
  const [password, setPassword] = useState('');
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
    setRut('12.345.678-5');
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
      setRutError('Ingrese un RUT administrativo válido antes de continuar.');
      return;
    }
    if (password.length < 8) {
      setFormError('La contraseña administrativa debe tener al menos 8 caracteres.');
      return;
    }

    setLoading(true);
    try {
      const response = await medicAppApi.login({
        rut: normalizeRutForApi(rut),
        password,
        totp_code: totpCode.trim() || undefined,
        role_hint: 'ADMIN',
      });

      if (response.requires_2fa) {
        setAwaiting2fa(true);
      } else {
        login(response);
        setSession(response);
        router.push('/panel/admin');
      }
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'No fue posible autenticar sus credenciales de auditoría.'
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

      <div className="rounded-card border-2 border-slate-800 bg-clinical-surface p-6 sm:p-8 shadow-md">
        <div className="flex items-center gap-3 border-b border-clinical-border pb-5">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-control bg-slate-900 text-white">
            <LockKey size={24} weight="bold" aria-hidden="true" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900">Portal Auditoría / DPO</h1>
              <span className="rounded-full bg-slate-800 text-white text-[10px] font-bold px-2 py-0.5 uppercase tracking-wider">
                Restringido
              </span>
            </div>
            <p className="text-xs text-clinical-subtext">
              Gestión de Privacidad (Ley 21.719) y Registro de Auditoría
            </p>
          </div>
        </div>

        {session ? (
          <div
            aria-live="polite"
            className="mt-6 space-y-4 rounded-control border border-slate-400 bg-slate-50 p-5"
          >
            <div className="flex items-center gap-2 text-slate-900">
              <CheckCircle size={22} weight="bold" aria-hidden="true" />
              <h2 className="text-base font-bold">Sesión Administrativa Autorizada</h2>
            </div>
            <p className="text-sm text-clinical-text">
              Bienvenido, <strong>{session.user.first_name} {session.user.last_name}</strong> (Rol{' '}
              <span className="font-mono font-semibold">ADMIN / DPO</span>).
            </p>
            <div className="flex flex-col gap-2 pt-2">
              <Link
                href="/privacidad/arco"
                className="inline-flex min-h-[44px] items-center justify-center rounded-control bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Panel de Solicitudes ARCO+P (Ley 21.719)
              </Link>
              <button
                type="button"
                onClick={() => setSession(null)}
                className="text-xs text-slate-500 hover:text-slate-800 text-center mt-2"
              >
                Cerrar sesión administrativa
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {/* Botón de Demostración Rápida para Defensa */}
            <div className="rounded-control bg-slate-100 border border-slate-300 p-3 flex items-center justify-between">
              <div className="text-xs text-slate-800">
                <span className="font-bold">Modo Exposición:</span> Pedro M. Contreras (DPO IACHI)
              </div>
              <button
                type="button"
                onClick={fillDemo}
                className="text-xs font-semibold text-slate-900 hover:underline px-2 py-1 rounded bg-white border border-slate-300 shadow-xs"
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
                RUT de Administrador / Auditor <span className="text-clinical-danger">*</span>
              </label>
              <input
                id="rut"
                type="text"
                autoComplete="username"
                value={rut}
                onChange={(e) => setRut(e.target.value)}
                onBlur={handleRutBlur}
                placeholder="12.345.678-5"
                className={`mt-1.5 block w-full rounded-control border px-3.5 py-2.5 text-base font-mono transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 ${
                  rutError
                    ? 'border-clinical-danger focus:border-clinical-danger focus:ring-clinical-danger/20'
                    : 'border-clinical-border focus:border-slate-800 focus:ring-slate-800/20'
                }`}
                required
              />
              {rutError && <p className="mt-1 text-xs text-clinical-danger">{rutError}</p>}
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-clinical-text">
                Contraseña Maestra <span className="text-clinical-danger">*</span>
              </label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="mt-1.5 block w-full rounded-control border border-clinical-border px-3.5 py-2.5 text-base focus:border-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-800/20 focus:ring-offset-2"
                required
              />
            </div>

            {/* Campo 2FA TOTP Mandatorio */}
            <div className="rounded-control bg-slate-50 border border-slate-200 p-3.5">
              <label htmlFor="totp" className="block text-sm font-semibold text-clinical-text flex items-center gap-1.5">
                <Key size={16} weight="bold" className="text-slate-900" />
                Código de Verificación en 2 Pasos (6 dígitos)
              </label>
              <p className="text-xs text-clinical-subtext mt-0.5">
                Requerido para consultar el registro de auditoría y solicitudes ARCO+P.
              </p>
              <input
                id="totp"
                type="text"
                maxLength={6}
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                placeholder="123456"
                className="mt-2 block w-full rounded-control border border-clinical-border px-3.5 py-2 text-center text-lg font-mono tracking-widest focus:border-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-800/20"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full min-h-[44px] items-center justify-center rounded-control bg-slate-900 px-4 text-base font-semibold text-white transition-transform hover:bg-slate-800 active:scale-[0.98] disabled:opacity-50"
            >
              {loading ? 'Validando Privilegios DPO...' : 'Acceso Restringido DPO / Admin'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
