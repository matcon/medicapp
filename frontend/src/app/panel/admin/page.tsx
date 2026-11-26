'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Buildings,
  CheckCircle,
  Clock,
  UserPlus,
  WarningCircle,
  X,
  Users,
  Gear,
} from '@phosphor-icons/react';
import { useAuth } from '@/context/AuthContext';
import { medicAppApi } from '@/lib/api';
// eslint-disable-next-line @typescript-eslint/no-unused-vars

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ClinicConfig {
  id: string;
  name: string;
  rut: string;
  commune: string;
  address?: string | null;
  scheduling_only: boolean;
  telemedicine_enabled: boolean;
  active: boolean;
  slug?: string | null;
}

interface StaffMember {
  id: string;
  rut: string;
  first_name: string;
  last_name: string;
  email: string;
  role: string;
  active: boolean;
}

const ROLE_LABEL: Record<string, string> = {
  ADMIN: 'Administrador',
  RECEPTIONIST: 'Recepcionista',
  DOCTOR: 'Médico',
};

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function AdminPanel() {
  const { user, token, isLoading } = useAuth();
  const router = useRouter();

  const [tab, setTab] = useState<'config' | 'staff'>('config');
  const [loading, setLoading] = useState(true);

  // Config state
  const [config, setConfig] = useState<ClinicConfig | null>(null);
  const [form, setForm] = useState({ name: '', commune: '', address: '' });
  const [telemedicine, setTelemedicine] = useState(true);
  const [schedulingOnly, setSchedulingOnly] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');

  // Staff state
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [invite, setInvite] = useState({ email: '', role: 'RECEPTIONIST' });
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteResult, setInviteResult] = useState('');
  const [inviteLink, setInviteLink] = useState('');

  useEffect(() => {
    if (isLoading) return;
    if (!user) { router.push('/login'); return; }
    if (user.role !== 'ADMIN') { router.push('/'); return; }
    loadAll();
  }, [user, isLoading]);

  async function loadAll() {
    setLoading(true);
    try {
      const [cfg, members] = await Promise.all([
        medicAppApi.getClinicConfig(),
        medicAppApi.getClinicStaff(),
      ]);
      setConfig(cfg as ClinicConfig);
      setForm({ name: cfg.name, commune: cfg.commune, address: cfg.address ?? '' });
      setTelemedicine(cfg.telemedicine_enabled);
      setSchedulingOnly(cfg.scheduling_only);
      setStaff(members as StaffMember[]);
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveConfig() {
    setSaving(true);
    setSaveMsg('');
    try {
      const updated = await medicAppApi.updateClinicConfig({
        name: form.name || undefined,
        commune: form.commune || undefined,
        address: form.address || undefined,
        telemedicine_enabled: telemedicine,
        scheduling_only: schedulingOnly,
      });
      setConfig(updated as ClinicConfig);
      setSaveMsg('Guardado correctamente.');
    } catch {
      setSaveMsg('Error al guardar. Intenta de nuevo.');
    } finally {
      setSaving(false);
    }
  }

  async function handleInvite() {
    setInviteLoading(true);
    setInviteResult('');
    setInviteLink('');
    try {
      const resp = await medicAppApi.createClinicInvitation(invite);
      if (resp.token) {
        const link = `${window.location.origin}/invitacion?token=${resp.token}`;
        setInviteLink(link);
      }
      setInviteResult('Invitación creada. Copia el link y compártelo con el usuario.');
    } catch (e: unknown) {
      setInviteResult('Error: ' + (e instanceof Error ? e.message : 'desconocido'));
    } finally {
      setInviteLoading(false);
    }
  }

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center">
      <Clock className="animate-spin text-primary" size={32} weight="bold" />
    </div>
  );

  return (
    <div className="min-h-screen bg-surface-muted">
      {/* Header */}
      <header className="bg-surface border-b border-border px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Buildings size={28} weight="duotone" className="text-primary" />
          <div>
            <h1 className="text-lg font-semibold text-content">{config?.name ?? 'Panel Administrador'}</h1>
            <p className="text-xs text-content-muted">Configuración de clínica</p>
          </div>
        </div>
        <span className="text-sm text-content-muted">{user?.first_name} {user?.last_name}</span>
      </header>

      {/* Tabs */}
      <div className="px-6 pt-4 flex gap-2 border-b border-border bg-surface">
        {([
          { key: 'config', label: 'Datos de la clínica', icon: <Gear size={14} /> },
          { key: 'staff', label: `Personal (${staff.length})`, icon: <Users size={14} /> },
        ] as const).map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-4 py-2 text-sm font-medium rounded-t-md flex items-center gap-1.5 transition-colors ${
              tab === t.key ? 'bg-primary text-white' : 'text-content-muted hover:text-content'
            }`}
          >
            {t.icon}{t.label}
          </button>
        ))}
      </div>

      <main className="px-6 py-6 max-w-3xl mx-auto">

        {/* ---------------------------------------------------------------- */}
        {/* Tab: Configuración                                                */}
        {/* ---------------------------------------------------------------- */}
        {tab === 'config' && (
          <div className="bg-surface rounded-lg border border-border p-6 space-y-4">
            <h2 className="text-base font-semibold text-content">Datos de la clínica</h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-medium text-content-muted">Nombre</label>
                <input
                  className="input w-full mt-1"
                  value={form.name}
                  onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-content-muted">RUT</label>
                <input className="input w-full mt-1 opacity-60 cursor-not-allowed" value={config?.rut ?? ''} readOnly />
              </div>
              <div>
                <label className="text-xs font-medium text-content-muted">Comuna</label>
                <input
                  className="input w-full mt-1"
                  value={form.commune}
                  onChange={e => setForm(p => ({ ...p, commune: e.target.value }))}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-content-muted">Dirección</label>
                <input
                  className="input w-full mt-1"
                  value={form.address}
                  onChange={e => setForm(p => ({ ...p, address: e.target.value }))}
                />
              </div>
            </div>

            <div className="flex gap-6 pt-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={telemedicine}
                  onChange={e => setTelemedicine(e.target.checked)}
                  className="w-4 h-4 accent-primary"
                />
                <span className="text-sm text-content">Telemedicina habilitada</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={schedulingOnly}
                  onChange={e => setSchedulingOnly(e.target.checked)}
                  className="w-4 h-4 accent-primary"
                />
                <span className="text-sm text-content">Solo agenda (sin telemedicina)</span>
              </label>
            </div>

            {config?.slug && (
              <div className="pt-2 p-3 bg-surface-muted rounded border border-border">
                <p className="text-xs text-content-muted mb-1">Link de agenda pública:</p>
                <div className="flex gap-2 items-center">
                  <input readOnly className="input text-xs flex-1" value={`${typeof window !== 'undefined' ? window.location.origin : ''}/agenda/${config.slug}`} />
                  <button className="btn-secondary text-xs px-2 py-1" onClick={() => navigator.clipboard.writeText(`${window.location.origin}/agenda/${config.slug}`)}>Copiar</button>
                </div>
              </div>
            )}

            <div className="flex items-center gap-3 pt-2">
              <button className="btn-primary" onClick={handleSaveConfig} disabled={saving}>
                {saving ? 'Guardando…' : 'Guardar cambios'}
              </button>
              {saveMsg && (
                <span className={`text-xs flex items-center gap-1 ${saveMsg.startsWith('Error') ? 'text-red-600' : 'text-green-700'}`}>
                  {saveMsg.startsWith('Error') ? <WarningCircle size={13} /> : <CheckCircle size={13} />}
                  {saveMsg}
                </span>
              )}
            </div>
          </div>
        )}

        {/* ---------------------------------------------------------------- */}
        {/* Tab: Personal                                                      */}
        {/* ---------------------------------------------------------------- */}
        {tab === 'staff' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button
                onClick={() => { setInviteResult(''); setInvite({ email: '', role: 'RECEPTIONIST' }); setShowInviteModal(true); }}
                className="btn-primary flex items-center gap-2"
              >
                <UserPlus size={16} weight="bold" />
                Invitar personal
              </button>
            </div>

            {staff.length === 0 && (
              <p className="text-content-muted text-sm">Sin personal registrado aún.</p>
            )}

            <div className="bg-surface rounded-lg border border-border overflow-hidden">
              {staff.map((member, i) => (
                <div
                  key={member.id}
                  className={`px-4 py-3 flex items-center justify-between ${i < staff.length - 1 ? 'border-b border-border' : ''}`}
                >
                  <div>
                    <span className="font-medium text-content text-sm">{member.first_name} {member.last_name}</span>
                    <span className="ml-2 text-xs text-content-muted">{member.email}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full">
                      {ROLE_LABEL[member.role] ?? member.role}
                    </span>
                    {!member.active && (
                      <span className="text-xs bg-red-50 text-red-600 px-2 py-0.5 rounded-full">Inactivo</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Modal: invitar personal */}
      {showInviteModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-surface rounded-xl shadow-xl w-full max-w-md p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-base font-semibold text-content">Invitar personal</h2>
              <button onClick={() => setShowInviteModal(false)}><X size={20} /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-content-muted">Email</label>
                <input
                  className="input w-full mt-1"
                  type="email"
                  value={invite.email}
                  onChange={e => setInvite(p => ({ ...p, email: e.target.value }))}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-content-muted">Rol</label>
                <select
                  className="input w-full mt-1"
                  value={invite.role}
                  onChange={e => setInvite(p => ({ ...p, role: e.target.value }))}
                >
                  <option value="RECEPTIONIST">Recepcionista</option>
                  <option value="DOCTOR">Médico</option>
                </select>
              </div>
              {inviteResult && (
                <p className={`text-xs flex items-center gap-1 ${inviteResult.startsWith('Error') ? 'text-red-600' : 'text-green-700'}`}>
                  {inviteResult.startsWith('Error') ? <WarningCircle size={13} /> : <CheckCircle size={13} />}
                  {inviteResult}
                </p>
              )}
              {inviteLink && (
                <div className="mt-2 p-2 bg-surface-muted rounded border border-border">
                  <p className="text-xs text-content-muted mb-1">Link de activación (simulado — en prod se envía por correo):</p>
                  <div className="flex gap-2 items-center">
                    <input readOnly className="input text-xs flex-1" value={inviteLink} />
                    <button
                      className="btn-secondary text-xs px-2 py-1"
                      onClick={() => navigator.clipboard.writeText(inviteLink)}
                    >Copiar</button>
                  </div>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 mt-5">
              <button className="btn-secondary" onClick={() => setShowInviteModal(false)}>Cancelar</button>
              <button
                className="btn-primary"
                onClick={handleInvite}
                disabled={inviteLoading || !!inviteResult}
              >
                {inviteLoading ? 'Enviando…' : 'Crear invitación'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
