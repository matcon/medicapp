'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Buildings, ChartBar, CheckCircle, Clock, Envelope,
  PlusCircle, ProhibitInset, UserPlus, WarningCircle, Wrench, X,
} from '@phosphor-icons/react';
import { useAuth } from '@/context/AuthContext';
import { medicAppApi } from '@/lib/api';

// ── Types ─────────────────────────────────────────────────────────────────────

interface Institution {
  id: string; name: string; rut: string; commune: string;
  address?: string | null; scheduling_only: boolean;
  telemedicine_enabled: boolean; active: boolean; created_at: string;
}

interface DemoRequest {
  id: string; name: string; clinic_name: string; email: string;
  phone?: string | null; goal?: string | null;
  status: 'PENDING' | 'CONTACTED' | 'DEMO_DONE' | 'CLOSED';
  notes?: string | null; created_at: string;
}

interface SupportTicket {
  id: string; clinic: string; type: 'technical' | 'billing' | 'feature';
  subject: string; detail: string; status: 'open' | 'in_progress' | 'closed';
  created_at: string;
}

// ── Mock support tickets ───────────────────────────────────────────────────────

const MOCK_TICKETS: SupportTicket[] = [
  {
    id: 'tkt-001', clinic: 'Centro Médico IACHI Chillán', type: 'technical',
    subject: 'Error al generar PDF de ficha clínica',
    detail: 'Al intentar descargar la ficha clínica del paciente RUT 18.293.847-5, aparece error 500.',
    status: 'open', created_at: '2026-11-24',
  },
  {
    id: 'tkt-002', clinic: 'Clínica Ñuble Sur', type: 'billing',
    subject: 'Factura de noviembre no llega al correo',
    detail: 'El administrador indica que no recibió la factura del período nov-2026.',
    status: 'in_progress', created_at: '2026-11-22',
  },
  {
    id: 'tkt-003', clinic: 'Centro Médico IACHI Chillán', type: 'feature',
    subject: 'Solicitud: agregar campo "previsión" en agenda pública',
    detail: 'El administrador solicita mostrar FONASA/ISAPRE en el formulario de reserva.',
    status: 'open', created_at: '2026-11-20',
  },
  {
    id: 'tkt-004', clinic: 'Clínica Bio-Bío Concepción', type: 'technical',
    subject: 'Sala teleconsulta no conecta en Safari',
    detail: 'Pacientes con iPhone Safari no pueden unirse a la sala WebRTC. Chrome funciona OK.',
    status: 'closed', created_at: '2026-11-18',
  },
];

const TICKET_TYPE_LABEL = { technical: 'Técnico', billing: 'Cobranza', feature: 'Mejora' };
const TICKET_TYPE_COLOR = {
  technical: 'bg-red-100 text-red-700',
  billing: 'bg-amber-100 text-amber-700',
  feature: 'bg-blue-100 text-blue-700',
};
const TICKET_STATUS_LABEL = { open: 'Abierto', in_progress: 'En proceso', closed: 'Cerrado' };
const TICKET_STATUS_COLOR = {
  open: 'bg-red-50 text-red-700 border border-red-200',
  in_progress: 'bg-blue-50 text-blue-700 border border-blue-200',
  closed: 'bg-slate-100 text-slate-500 border border-slate-200',
};

const STATUS_LABEL: Record<DemoRequest['status'], string> = {
  PENDING: 'Pendiente', CONTACTED: 'Contactado', DEMO_DONE: 'Demo hecha', CLOSED: 'Cerrado',
};
const STATUS_COLOR: Record<DemoRequest['status'], string> = {
  PENDING: 'bg-yellow-100 text-yellow-800', CONTACTED: 'bg-blue-100 text-blue-800',
  DEMO_DONE: 'bg-green-100 text-green-800', CLOSED: 'bg-gray-100 text-gray-700',
};

// ── Page ──────────────────────────────────────────────────────────────────────

export default function OperadorPanel() {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  const [opType, setOpType] = useState<'comercial' | 'tecnico'>('comercial');
  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [demoRequests, setDemoRequests] = useState<DemoRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'solicitudes' | 'instituciones'>('solicitudes');
  const [tickets, setTickets] = useState<SupportTicket[]>(MOCK_TICKETS);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newInst, setNewInst] = useState({ name: '', rut: '', commune: 'Chillán', address: '' });
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState('');
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteTarget, setInviteTarget] = useState<Institution | null>(null);
  const [invite, setInvite] = useState({ email: '', role: 'ADMIN' });
  const [inviteResult, setInviteResult] = useState('');
  const [inviteLink, setInviteLink] = useState('');
  const [inviteLoading, setInviteLoading] = useState(false);

  useEffect(() => {
    if (isLoading) return;
    if (!user) { router.push('/login'); return; }
    if (user.role !== 'OPERATOR') { router.push('/demo'); return; }
    // Read which operator type was stored at login
    const stored = (typeof window !== 'undefined' ? localStorage.getItem('iachi_op_type') : null) as 'comercial' | 'tecnico' | null;
    if (stored) setOpType(stored);
    loadData();
  }, [user, isLoading]);

  async function loadData() {
    setLoading(true);
    try {
      const [inst, demos] = await Promise.all([
        medicAppApi.getOperatorInstitutions(),
        medicAppApi.getOperatorDemoRequests(),
      ]);
      setInstitutions(inst as Institution[]);
      setDemoRequests(demos as DemoRequest[]);
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateInstitution() {
    setCreateLoading(true); setCreateError('');
    try {
      await medicAppApi.createOperatorInstitution(newInst);
      setShowCreateModal(false);
      setNewInst({ name: '', rut: '', commune: 'Chillán', address: '' });
      await loadData();
    } catch (e: unknown) {
      setCreateError(e instanceof Error ? e.message : 'Error creando institución');
    } finally { setCreateLoading(false); }
  }

  async function handleDeactivate(id: string) {
    if (!confirm('¿Desactivar esta institución?')) return;
    await medicAppApi.deactivateOperatorInstitution(id);
    await loadData();
  }

  async function handleInvite() {
    if (!inviteTarget) return;
    setInviteLoading(true); setInviteResult(''); setInviteLink('');
    try {
      const resp = await medicAppApi.createOperatorInvitation({
        institution_id: inviteTarget.id, email: invite.email, role: invite.role,
      });
      if (resp.token) setInviteLink(`${window.location.origin}/invitacion?token=${resp.token}`);
      setInviteResult('Invitación creada. Copia el link y compártelo.');
    } catch (e: unknown) {
      setInviteResult('Error: ' + (e instanceof Error ? e.message : 'desconocido'));
    } finally { setInviteLoading(false); }
  }

  async function handleDemoStatus(id: string, status: string) {
    await medicAppApi.updateOperatorDemoStatus(id, status);
    await loadData();
  }

  function handleTicketStatus(id: string, status: SupportTicket['status']) {
    setTickets(prev => prev.map(t => t.id === id ? { ...t, status } : t));
  }

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center">
      <Clock className="animate-spin text-primary" size={32} weight="bold" />
    </div>
  );

  const isComercial = opType === 'comercial';

  return (
    <div className="min-h-screen bg-surface-muted">
      {/* Header */}
      <header className="bg-surface border-b border-border px-6 py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-xl ${isComercial ? 'bg-indigo-600' : 'bg-violet-600'}`}>
              {isComercial
                ? <ChartBar size={20} weight="bold" className="text-white" />
                : <Wrench size={20} weight="bold" className="text-white" />}
            </div>
            <div>
              <h1 className="text-base font-bold text-content">
                {isComercial ? 'Operador Comercial' : 'Operador Técnico'}
              </h1>
              <p className="text-xs text-content-muted">IACHI SpA — Panel interno</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-content-muted hidden sm:inline">
              {user?.first_name} {user?.last_name}
            </span>
            {/* Switch operator type */}
            <button
              onClick={() => {
                const next = isComercial ? 'tecnico' : 'comercial';
                setOpType(next);
                localStorage.setItem('iachi_op_type', next);
              }}
              className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition-colors"
            >
              Ver {isComercial ? 'Técnico' : 'Comercial'}
            </button>
          </div>
        </div>
      </header>

      {/* ── COMERCIAL VIEW ──────────────────────────────────────────────────── */}
      {isComercial && (
        <>
          <div className="px-6 pt-4 flex gap-2 border-b border-border bg-surface">
            <div className="max-w-5xl mx-auto w-full flex gap-2">
              {(['solicitudes', 'instituciones'] as const).map(t => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={`px-4 py-2 text-sm font-medium rounded-t-md transition-colors ${
                    tab === t ? 'bg-indigo-600 text-white' : 'text-content-muted hover:text-content'
                  }`}
                >
                  {t === 'solicitudes'
                    ? `Solicitudes demo (${demoRequests.filter(d => d.status === 'PENDING').length} pendientes)`
                    : `Clínicas activas (${institutions.filter(i => i.active).length})`}
                </button>
              ))}
            </div>
          </div>

          <main className="px-6 py-6 max-w-5xl mx-auto">
            {tab === 'solicitudes' && (
              <div className="space-y-3">
                {demoRequests.length === 0 && (
                  <div className="text-center py-12 text-content-muted text-sm">
                    Sin solicitudes aún. Las solicitudes llegan desde el formulario en <span className="font-mono">/plataforma</span>.
                  </div>
                )}
                {demoRequests.map(req => (
                  <div key={req.id} className="bg-surface rounded-xl border border-border p-4 flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-content">{req.name}</span>
                        <span className="text-xs text-content-muted">·</span>
                        <span className="text-sm text-content-muted">{req.clinic_name}</span>
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLOR[req.status]}`}>
                          {STATUS_LABEL[req.status]}
                        </span>
                      </div>
                      <div className="flex items-center gap-4 mt-1 text-xs text-content-muted">
                        <span className="flex items-center gap-1"><Envelope size={12} /> {req.email}</span>
                        {req.phone && <span>{req.phone}</span>}
                      </div>
                      {req.goal && <p className="text-sm text-content mt-1">{req.goal}</p>}
                    </div>
                    <div className="flex gap-2 flex-shrink-0">
                      {req.status === 'PENDING' && (
                        <button onClick={() => handleDemoStatus(req.id, 'CONTACTED')}
                          className="btn-secondary text-xs px-3 py-1">Contactado</button>
                      )}
                      {req.status === 'CONTACTED' && (
                        <button onClick={() => handleDemoStatus(req.id, 'DEMO_DONE')}
                          className="btn-secondary text-xs px-3 py-1">Demo hecha</button>
                      )}
                      {req.status !== 'CLOSED' && (
                        <button onClick={() => handleDemoStatus(req.id, 'CLOSED')}
                          className="text-xs px-3 py-1 text-red-600 hover:underline">Cerrar</button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {tab === 'instituciones' && (
              <div className="space-y-4">
                <div className="flex justify-end">
                  <button onClick={() => setShowCreateModal(true)} className="btn-primary flex items-center gap-2 text-sm">
                    <PlusCircle size={16} weight="bold" /> Nueva clínica
                  </button>
                </div>
                {institutions.map(inst => (
                  <div key={inst.id} className="bg-surface rounded-xl border border-border p-4">
                    <div className="flex items-start justify-between gap-4 flex-wrap">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <Buildings size={16} className="text-indigo-500" />
                          <span className="font-semibold text-content">{inst.name}</span>
                          {inst.active
                            ? <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">Activa</span>
                            : <span className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded-full">Inactiva</span>}
                          {inst.telemedicine_enabled && (
                            <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">Telemedicina ✓</span>
                          )}
                        </div>
                        <p className="text-xs text-content-muted mt-0.5">RUT {inst.rut} · {inst.commune}</p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => { setInviteTarget(inst); setInviteResult(''); setShowInviteModal(true); }}
                          className="btn-secondary text-xs flex items-center gap-1"
                        >
                          <UserPlus size={13} /> Invitar admin
                        </button>
                        {inst.active && (
                          <button onClick={() => handleDeactivate(inst.id)}
                            className="text-xs px-3 py-1 text-red-600 hover:underline flex items-center gap-1">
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
        </>
      )}

      {/* ── TÉCNICO VIEW ────────────────────────────────────────────────────── */}
      {!isComercial && (
        <main className="px-6 py-6 max-w-5xl mx-auto">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-content">Reclamos de servicio técnico</h2>
              <p className="text-xs text-content-muted mt-0.5">Tickets abiertos por las clínicas SaaS</p>
            </div>
            <div className="flex gap-2 text-xs text-content-muted">
              <span className="px-2 py-1 rounded-full bg-red-50 text-red-700 border border-red-200 font-medium">
                {tickets.filter(t => t.status === 'open').length} abiertos
              </span>
              <span className="px-2 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-medium">
                {tickets.filter(t => t.status === 'in_progress').length} en proceso
              </span>
            </div>
          </div>

          <div className="space-y-3">
            {tickets.map(tkt => (
              <div key={tkt.id} className="bg-surface rounded-xl border border-border p-4">
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${TICKET_TYPE_COLOR[tkt.type]}`}>
                        {TICKET_TYPE_LABEL[tkt.type]}
                      </span>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${TICKET_STATUS_COLOR[tkt.status]}`}>
                        {TICKET_STATUS_LABEL[tkt.status]}
                      </span>
                      <span className="text-xs text-content-muted">{tkt.clinic}</span>
                    </div>
                    <p className="font-semibold text-content text-sm">{tkt.subject}</p>
                    <p className="text-xs text-content-muted mt-1">{tkt.detail}</p>
                    <p className="text-xs text-content-muted mt-1">Creado: {tkt.created_at}</p>
                  </div>
                  <div className="flex gap-2 flex-shrink-0">
                    {tkt.status === 'open' && (
                      <button onClick={() => handleTicketStatus(tkt.id, 'in_progress')}
                        className="btn-secondary text-xs px-3 py-1">Tomar</button>
                    )}
                    {tkt.status === 'in_progress' && (
                      <button onClick={() => handleTicketStatus(tkt.id, 'closed')}
                        className="btn-secondary text-xs px-3 py-1 flex items-center gap-1">
                        <CheckCircle size={13} /> Resolver
                      </button>
                    )}
                    {tkt.status === 'closed' && (
                      <span className="text-xs text-content-muted italic">Cerrado</span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </main>
      )}

      {/* Modal: crear institución */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-surface rounded-xl shadow-xl w-full max-w-md p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-base font-semibold text-content">Nueva clínica</h2>
              <button onClick={() => setShowCreateModal(false)}><X size={20} /></button>
            </div>
            <div className="space-y-3">
              {(['name', 'rut', 'commune', 'address'] as const).map(field => (
                <div key={field}>
                  <label className="text-xs font-medium text-content-muted capitalize">
                    {field === 'rut' ? 'RUT' : field === 'commune' ? 'Comuna' : field === 'address' ? 'Dirección' : 'Nombre'}
                  </label>
                  <input className="input w-full mt-1"
                    value={newInst[field]}
                    onChange={e => setNewInst(prev => ({ ...prev, [field]: e.target.value }))} />
                </div>
              ))}
              {createError && <p className="text-xs text-red-600 flex items-center gap-1"><WarningCircle size={13} /> {createError}</p>}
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

      {/* Modal: invitación */}
      {showInviteModal && inviteTarget && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-surface rounded-xl shadow-xl w-full max-w-md p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-base font-semibold text-content">Invitar admin a {inviteTarget.name}</h2>
              <button onClick={() => setShowInviteModal(false)}><X size={20} /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-content-muted">Email</label>
                <input className="input w-full mt-1" type="email" value={invite.email}
                  onChange={e => setInvite(p => ({ ...p, email: e.target.value }))} />
              </div>
              <div>
                <label className="text-xs font-medium text-content-muted">Rol</label>
                <select className="input w-full mt-1" value={invite.role}
                  onChange={e => setInvite(p => ({ ...p, role: e.target.value }))}>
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
                <div className="p-2 bg-surface-muted rounded border border-border">
                  <p className="text-xs text-content-muted mb-1">Link de activación (simulado):</p>
                  <div className="flex gap-2 items-center">
                    <input readOnly className="input text-xs flex-1" value={inviteLink} />
                    <button className="btn-secondary text-xs px-2 py-1"
                      onClick={() => navigator.clipboard.writeText(inviteLink)}>Copiar</button>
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
