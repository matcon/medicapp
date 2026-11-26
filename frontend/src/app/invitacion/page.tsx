'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle, EnvelopeSimple, LockKey, User, WarningCircle } from '@phosphor-icons/react';
import { medicAppApi } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

const ROLE_LABEL: Record<string, string> = {
  ADMIN: 'Administrador',
  RECEPTIONIST: 'Recepcionista',
  DOCTOR: 'Médico',
};

const ROLE_REDIRECT: Record<string, string> = {
  ADMIN: '/panel/admin',
  RECEPTIONIST: '/panel/recepcion',
  DOCTOR: '/panel/medico',
};

export default function AceptarInvitacion() {
  const params = useSearchParams();
  const router = useRouter();
  const { login } = useAuth();

  const token = params.get('token') ?? '';

  const [form, setForm] = useState({
    first_name: '',
    last_name: '',
    rut: '',
    email: '',
    password: '',
    confirm: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  function field(key: keyof typeof form) {
    return (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm(p => ({ ...p, [key]: e.target.value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!token) { setError('Token de invitación no encontrado en la URL.'); return; }
    if (form.password !== form.confirm) { setError('Las contraseñas no coinciden.'); return; }
    if (form.password.length < 8) { setError('La contraseña debe tener al menos 8 caracteres.'); return; }

    setLoading(true);
    try {
      const resp = await medicAppApi.postJson<{ access_token: string; user: { role: string; first_name: string; last_name: string } }>(
        '/api/v1/admin/invitations/accept',
        {
          token,
          first_name: form.first_name,
          last_name: form.last_name,
          rut: form.rut,
          email: form.email,
          password: form.password,
        },
        ''
      );
      login(resp as Parameters<typeof login>[0]);
      setDone(true);
      setTimeout(() => {
        const redirect = ROLE_REDIRECT[resp.user.role] ?? '/';
        router.push(redirect);
      }, 1800);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al aceptar la invitación.');
    } finally {
      setLoading(false);
    }
  }

  if (!token) return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="text-center space-y-2">
        <WarningCircle size={40} className="text-red-500 mx-auto" />
        <p className="text-content font-medium">Link de invitación inválido.</p>
        <p className="text-content-muted text-sm">Solicita un nuevo link al administrador de tu clínica.</p>
      </div>
    </div>
  );

  if (done) return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="text-center space-y-2">
        <CheckCircle size={40} className="text-green-600 mx-auto" />
        <p className="text-content font-semibold">¡Cuenta creada!</p>
        <p className="text-content-muted text-sm">Redirigiendo a tu panel…</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-surface-muted flex items-center justify-center p-4">
      <div className="bg-surface rounded-xl border border-border shadow-md w-full max-w-md p-6">
        <div className="flex items-center gap-3 mb-6">
          <EnvelopeSimple size={28} weight="duotone" className="text-primary" />
          <div>
            <h1 className="text-lg font-semibold text-content">Activar cuenta</h1>
            <p className="text-xs text-content-muted">Completa tus datos para acceder a Medicap</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 flex items-start gap-2 bg-red-50 border border-red-200 rounded-lg p-3 text-xs text-red-700">
            <WarningCircle size={16} className="shrink-0 mt-0.5" />
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-content-muted">Nombre</label>
              <input className="input w-full mt-1" required value={form.first_name} onChange={field('first_name')} />
            </div>
            <div>
              <label className="text-xs font-medium text-content-muted">Apellido</label>
              <input className="input w-full mt-1" required value={form.last_name} onChange={field('last_name')} />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-content-muted">RUT</label>
            <input className="input w-full mt-1" placeholder="12.345.678-9" required value={form.rut} onChange={field('rut')} />
          </div>

          <div>
            <label className="text-xs font-medium text-content-muted">Email</label>
            <input className="input w-full mt-1" type="email" required value={form.email} onChange={field('email')} />
          </div>

          <div>
            <label className="text-xs font-medium text-content-muted">Contraseña</label>
            <input className="input w-full mt-1" type="password" required value={form.password} onChange={field('password')} />
          </div>

          <div>
            <label className="text-xs font-medium text-content-muted">Confirmar contraseña</label>
            <input className="input w-full mt-1" type="password" required value={form.confirm} onChange={field('confirm')} />
          </div>

          <button type="submit" disabled={loading} className="btn-primary w-full mt-2">
            {loading ? 'Creando cuenta…' : 'Activar cuenta'}
          </button>
        </form>
      </div>
    </div>
  );
}
