'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Buildings,
  CheckCircle,
  Clock,
  Envelope,
  PlusCircle,
  ProhibitInset,
  UserPlus,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { useAuth } from '@/context/AuthContext';
import { medicAppApi } from '@/lib/api';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface Institution {
  id: string;
  name: string;
  rut: string;
  commune: string;
  address?: string | null;
  scheduling_only: boolean;
  telemedicine_enabled: boolean;
  active: boolean;
  created_at: string;
}

interface DemoRequest {
  id: string;
  name: string;
  clinic_name: string;
  email: string;
  phone?: string | null;
  goal?: string | null;
  status: 'PENDING' | 'CONTACTED' | 'DEMO_DONE' | 'CLOSED';
  notes?: string | null;
  created_at: string;
}

// ---------------------------------------------------------------------------
// Status badge
// ---------------------------------------------------------------------------

const STATUS_LABEL: Record<DemoRequest['status'], string> = {
  PENDING: 'Pendiente',
  CONTACTED: 'Contactado',
  DEMO_DONE: 'Demo hecha',
  CLOSED: 'Cerrado',
};

const STATUS_COLOR: Record<DemoRequest['status'], string> = {
  PENDING: 'bg-yellow-100 text-yellow-800',
  CONTACTED: 'bg-blue-100 text-blue-800',
  DEMO_DONE: 'bg-green-100 text-green-800',
  CLOSED: 'bg-gray-100 text-gray-700',
};

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function OperadorPanel() {
  const { user, token } = useAuth();
  const router = useRouter();

  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [demoRequests, setDemoRequests] = useState<DemoRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'solicitudes' | 'instituciones'>('solicitudes');

  // Create institution modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newInst, setNewInst] = useState({ name: '', rut: '', commune: 'Chillán', address: '' });
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState('');

  // Invite modal
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteTarget, setInviteTarget] = useState<Institution | null>(null);
  const [invite, setInvite] = useState({ email: '', role: 'ADMIN' });
  const [inviteResult, setInviteResult] = useState('');
  const [inviteLink, setInviteLink] = useState('');
  const [inviteLoading, setInviteLoading] = useState(false);

  useEffect(() => {
    if (!user) { router.push('/login'); return; }
    if (user.role !== 'OPERATOR') { router.push('/'); return; }
    loadData();
  }, [user]);

  async function loadData() {
    setLoading(true);
    try {
      const [inst, demos] = await Promise.all([
        medicAppApi.getJson<Institution[]>('/api/v1/admin/institutions', token!),
        medicAppApi.getJson<DemoRequest[]>('/api/v1/admin/demo-requests', token!),
      ]);
      setInstitutions(inst);
      setDemoRequests(demos);
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateInstitution() {
    setCreateLoading(true);
    setCreateError('');
    try {
      await medicAppApi.postJson('/api/v1/admin/institutions', newInst, token!);
      setShowCreateModal(false);
      setNewInst({ name: '', rut: '', commune: 'Chillán', address: '' });
      await loadData();
    } catch (e: unknown) {
      setCreateError(e instanceof Error ? e.message : 'Error creando institución');
    } finally {
      setCreateLoading(false);
    }
  }

  async function handleDeactivate(id: string) {
    if (!confirm('¿Desactivar esta institución? Ningún usuario podrá autenticarse hasta que se reactive.')) return;
    await medicAppApi.postJson(`/api/v1/admin/institutions/${id}/deactivate`, {}, token!);
    await loadData();
  }

  async function handleInvite() {
    if (!inviteTarget) return;
    setInviteLoading(true);
    setInviteResult('');
    setInviteLink('');
    try {
      const resp = await medicAppApi.postJson<{ token?: string }>('/api/v1/admin/invitations', {
        institution_id: inviteTarget.id,
        email: invite.email,
        role: invite.role,
      }, token!);
      if (resp.token) {
        setInviteLink(`${window.location.origin}/invitacion?token=${resp.token}`);
      }
      setInviteResult('Invitación creada. Copia el link y compártelo con el usuario.');
    } catch (e: unknown) {
      setInviteResult('Error: ' + (e instanceof Error ? e.message : 'desconocido'));
    } finally {
      setInviteLoading(false);
    }
  }

  async function handleDemoStatus(id: string, status: string) {
    await medicAppApi.patchJson(`/api/v1/admin/demo-requests/${id}`, { status }, token!);
    await loadData();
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
            <h1 className="text-lg font-semibold text-content">Panel Operador Medicap</h1>
            <p className="text-xs text-content-muted">IACHI SpA — gestión de instituciones</p>
          </div>
        </div>
        <span className="text-sm text-content-muted">{user?.first_name} {user?.last_name}</span>
      </header>

      {/* Tabs */}
      <div className="px-6 pt-4 flex gap-2 border-b border-border bg-surface">
        {(['solicitudes', 'instituciones'] as const).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium rounded-t-md transition-colors ${
              tab === t
                ? 'bg-primary text-white'
                : 'text-content-muted hover:text-content'
            }`}
          >
            {t === 'solicitudes' ? `Solicitudes (${demoRequests.filter(d => d.status === 'PENDING').length})` : 'Instituciones'}
          </button>
        ))}
      </div>

      <main className="px-6 py-6 max-w-5xl mx-auto">

        {/* ---------------------------------------------------------------- */}
        {/* Tab: Solicitudes comerciales                                      */}
        {/* ---------------------------------------------------------------- */}
        {tab === 'solicitudes' && (
          <div className="space-y-3">
            {demoRequests.length === 0 && (
              <p className="text-content-muted text-sm">Sin solicitudes aún.</p>
            )}
            {demoRequests.map(req => (
              <div key={req.id} className="bg-surface rounded-lg border border-border p-4 flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-content">{req.name}</span>
                    <span className="text-content-muted">·</span>
                    <span className="text-sm text-content-muted">{req.clinic_name}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLOR[req.status]}`}>
                      {STATUS_LABEL[req.status]}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 mt-1 text-sm text-content-muted">
                    <span className="flex items-center gap-1"><Envelope size={13} /> {req.email}</span>
                    {req.phone && <span>{req.phone}</span>}
                  </div>
                  {req.goal && <p className="text-sm text-content mt-1">{req.goal}</p>}
                  {req.notes && <p className="text-xs text-content-muted mt-1 italic">{req.notes}</p>}
                </div>
                <div className="flex gap-2 flex-shrink-0">
                  {req.status === 'PENDING' && (
                    <button
                      onClick={() => handleDemoStatus(req.id, 'CONTACTED')}
                      className="btn-secondary text-xs px-3 py-1"
                    >
                      Marcar contactado
                    </button>
                  )}
                  {req.status === 'CONTACTED' && (
                    <button
                      onClick={() => handleDemoStatus(req.id, 'DEMO_DONE')}
                      className="btn-secondary text-xs px-3 py-1"
                    >
                      Demo hecha
                    </button>
                  )}
                  {req.status !== 'CLOSED' && (
                    <button
                      onClick={() => handleDemoStatus(req.id, 'CLOSED')}
                      className="text-xs px-3 py-1 text-red-600 hover:underline"
                    >
                      Cerrar
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ---------------------------------------------------------------- */}
        {/* Tab: Instituciones                                                 */}
        {/* ---------------------------------------------------------------- */}
        {tab === 'instituciones' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button
                onClick={() => setShowCreateModal(true)}
                className="btn-primary flex items-center gap-2"
              >
                <PlusCircle size={16} weight="bold" />
                Nueva institución
              </button>
            </div>

            {institutions.length === 0 && (
              <p className="text-content-muted text-sm">Sin instituciones registradas.</p>
            )}
            {institutions.map(inst => (
              <div key={inst.id} className="bg-surface rounded-lg border border-border p-4">
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-content">{inst.name}</span>
                      {inst.active
                        ? <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">Activa</span>
                        : <span className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded-full">Inactiva</span>}
                      {inst.telemedicine_enabled && (
                        <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">Telemedicina</span>
                      )}
                    </div>
                    <p className="text-sm text-content-muted mt-0.5">RUT {inst.rut} · {inst.commune}</p>
                    {inst.address && <p className="text-xs text-content-muted">{inst.address}</p>}
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => { setInviteTarget(inst); setInviteResult(''); setShowInviteModal(true); }}
                      className="btn-secondary text-xs flex items-center gap-1"
                    >
                      <UserPlus size={13} /> Invitar
                    </button>
                    {inst.active && (
                      <button
                        onClick={() => handleDeactivate(inst.id)}
                        className="text-xs px-3 py-1 text-red-600 hover:underline flex items-center gap-1"
                      >
                        <ProhibitInset size={13} /> Desactivar
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* ------------------------------------------------------------------ */}
      {/* Modal: crear institución                                             */}
      {/* ------------------------------------------------------------------ */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-surface rounded-xl shadow-xl w-full max-w-md p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-base font-semibold text-content">Nueva institución</h2>
              <button onClick={() => setShowCreateModal(false)}><X size={20} /></button>
            </div>
            <div className="space-y-3">
              {['name', 'rut', 'commune', 'address'].map(field => (
                <div key={field}>
                  <label className="text-xs font-medium text-content-muted capitalize">{field === 'rut' ? 'RUT' : field}</label>
                  <input
                    className="input w-full mt-1"
                    placeholder={field === 'rut' ? '12345678-9' : ''}
                    value={(newInst as Record<string, string>)[field]}
                    onChange={e => setNewInst(prev => ({ ...prev, [field]: e.target.value }))}
                  />
                </div>
              ))}
              {createError && (
                <p className="text-xs text-red-600 flex items-center gap-1"><WarningCircle size={13} /> {createError}</p>
              )}
            </div>
            <div className="flex justify-end gap-2 mt-5">
              <button className="btn-secondary" onClick={() => setShowCreateModal(false)}>Cancelar</button>
              <button className="btn-primary" onClick={handleCreateInstitution} disabled={createLoading}>
                {createLoading ? 'Creando…' : 'Crear'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* Modal: invitación                                                    */}
      {/* ------------------------------------------------------------------ */}
      {showInviteModal && inviteTarget && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-surface rounded-xl shadow-xl w-full max-w-md p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-base font-semibold text-content">Invitar a {inviteTarget.name}</h2>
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
                  <option value="ADMIN">Administrador clínica</option>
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
                  <p className="text-xs text-content-muted mb-1">Link de activación (simulado):</p>
                  <div className="flex gap-2 items-center">
                    <input readOnly className="input text-xs flex-1" value={inviteLink} />
                    <button className="btn-secondary text-xs px-2 py-1" onClick={() => navigator.clipboard.writeText(inviteLink)}>Copiar</button>
                  </div>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 mt-5">
              <button className="btn-secondary" onClick={() => setShowInviteModal(false)}>Cerrar</button>
              <button className="btn-primary" onClick={handleInvite} disabled={inviteLoading || !!inviteResult}>
                {inviteLoading ? 'Enviando…' : 'Crear invitación'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
