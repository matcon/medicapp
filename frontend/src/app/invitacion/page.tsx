'use client';

import { useEffect, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import {
  CheckCircle,
  Stethoscope,
  WarningCircle,
  Clock,
} from '@phosphor-icons/react';
import { medicAppApi } from '@/lib/api';

const ROLE_LABEL: Record<string, string> = {
  ADMIN: 'Administrador',
  RECEPTIONIST: 'Recepcionista',
  DOCTOR: 'Médico',
};

function InvitacionContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get('token') ?? '';

  const [step, setStep] = useState<'loading' | 'form' | 'done' | 'error'>('loading');
  const [inviteInfo, setInviteInfo] = useState<{ email: string; role: string; institution_name: string } | null>(null);
  const [form, setForm] = useState({ first_name: '', last_name: '', rut: '', password: '', confirm: '' });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!token) { setStep('error'); return; }
    medicAppApi.validateInvitationToken(token)
      .then(info => { setInviteInfo(info); setStep('form'); })
      .catch(() => setStep('error'));
  }, [token]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (form.password !== form.confirm) { setFormError('Las contraseñas no coinciden.'); return; }
    if (form.password.length < 8) { setFormError('La contraseña debe tener al menos 8 caracteres.'); return; }
    setSubmitting(true);
    setFormError('');
    try {
      await medicAppApi.acceptInvitation(token, {
        password: form.password,
        first_name: form.first_name,
        last_name: form.last_name,
        rut: form.rut,
      });
      setStep('done');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Error activando cuenta');
    } finally {
      setSubmitting(false);
    }
  }

  if (step === 'loading') return (
    <div className="min-h-screen flex items-center justify-center">
      <Clock className="animate-spin text-primary" size={32} weight="bold" />
    </div>
  );

  if (step === 'error') return (
    <div className="min-h-screen flex items-center justify-center p-6 text-center">
      <div className="space-y-3 max-w-sm">
        <WarningCircle size={48} className="text-red-500 mx-auto" />
        <h2 className="text-xl font-bold text-content">Link inválido o expirado</h2>
        <p className="text-content-muted text-sm">Este link de invitación no es válido o ya fue utilizado. Solicita uno nuevo al administrador de tu clínica.</p>
      </div>
    </div>
  );

  if (step === 'done') return (
    <div className="min-h-screen flex items-center justify-center p-6 text-center">
      <div className="space-y-4 max-w-sm">
        <CheckCircle size={56} className="text-green-600 mx-auto" weight="duotone" />
        <h2 className="text-xl font-bold text-content">¡Cuenta activada!</h2>
        <p className="text-content-muted text-sm">
          Tu cuenta en <strong>{inviteInfo?.institution_name}</strong> está lista. Ya puedes iniciar sesión.
        </p>
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-blue-800">
          <p className="font-semibold mb-1">📧 Simulación de correo</p>
          <p>En producción, recibirías un correo de bienvenida con tus credenciales.</p>
        </div>
        <button className="btn-primary w-full" onClick={() => router.push('/login')}>
          Ir al inicio de sesión
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-surface-muted">
      <header className="bg-surface border-b border-border px-6 py-5">
        <div className="max-w-lg mx-auto flex items-center gap-2">
          <Stethoscope size={22} className="text-primary" weight="duotone" />
          <span className="font-bold text-content">Medicap</span>
        </div>
      </header>

      <main className="max-w-lg mx-auto px-6 py-10">
        <div className="bg-surface rounded-xl border border-border p-6 shadow-sm">
          <div className="mb-5 p-3 bg-blue-50 border border-blue-200 rounded-lg">
            <p className="text-xs text-blue-800">
              Fuiste invitado a <strong>{inviteInfo?.institution_name}</strong> como{' '}
              <strong>{ROLE_LABEL[inviteInfo?.role ?? ''] ?? inviteInfo?.role}</strong>.
              Completa tu perfil para activar la cuenta.
            </p>
          </div>

          <h1 className="text-lg font-semibold text-content mb-4">Activar cuenta</h1>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-content-muted">Nombre *</label>
                <input
                  required
                  className="input w-full mt-1"
                  placeholder="María"
                  value={form.first_name}
                  onChange={e => setForm(p => ({ ...p, first_name: e.target.value }))}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-content-muted">Apellido *</label>
                <input
                  required
                  className="input w-full mt-1"
                  placeholder="González"
                  value={form.last_name}
                  onChange={e => setForm(p => ({ ...p, last_name: e.target.value }))}
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-content-muted">RUT *</label>
              <input
                required
                className="input w-full mt-1"
                placeholder="12345678-9"
                value={form.rut}
                onChange={e => setForm(p => ({ ...p, rut: e.target.value }))}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-content-muted">Correo</label>
              <input
                readOnly
                className="input w-full mt-1 opacity-60 cursor-not-allowed"
                value={inviteInfo?.email ?? ''}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-content-muted">Contraseña *</label>
              <input
                required
                type="password"
                className="input w-full mt-1"
                placeholder="Mínimo 8 caracteres"
                value={form.password}
                onChange={e => setForm(p => ({ ...p, password: e.target.value }))}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-content-muted">Confirmar contraseña *</label>
              <input
                required
                type="password"
                className="input w-full mt-1"
                value={form.confirm}
                onChange={e => setForm(p => ({ ...p, confirm: e.target.value }))}
              />
            </div>

            {formError && (
              <p className="text-xs text-red-600 flex items-center gap-1">
                <WarningCircle size={13} /> {formError}
              </p>
            )}

            <button type="submit" className="btn-primary w-full" disabled={submitting}>
              {submitting ? 'Activando…' : 'Activar cuenta'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}

export default function InvitacionPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center">
        <Clock className="animate-spin text-primary" size={32} weight="bold" />
      </div>
    }>
      <InvitacionContent />
    </Suspense>
  );
}
