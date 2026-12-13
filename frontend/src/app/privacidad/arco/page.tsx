'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle,
  DownloadSimple,
  FileLock,
  FileText,
  LockKey,
  Scales,
  ShieldWarning,
  WarningCircle,
} from '@phosphor-icons/react';
import {
  ArcoRightType,
  ArcoTicket,
  AuditLogEntry,
  medicAppApi,
} from '@/lib/api';
import { formatRut, normalizeRutForApi, validateRut } from '@/lib/rut';
import { useAuth } from '@/context/AuthContext';
import {
  ComplianceMatrixPanel,
  ForensicAuditConsole,
  TechnicalGovernancePanel,
} from '@/components/RegulatoryAuditDashboard';

const ARCO_RIGHTS: { value: ArcoRightType; label: string }[] = [
  { value: 'ACCESS', label: 'Acceso (conocer datos y accesos a ficha)' },
  { value: 'RECTIFICATION', label: 'Rectificación (corregir datos inexactos)' },
  { value: 'CANCELLATION', label: 'Cancelación / Supresión (según límites D.S. 41)' },
  { value: 'OPPOSITION', label: 'Oposición a tratamiento específico' },
  { value: 'PORTABILITY', label: 'Portabilidad (exportación JSON HL7 FHIR R4)' },
];

type AuditTab = 'arco' | 'compliance' | 'governance' | 'audit';

export default function PrivacidadArcoPage() {
  const { user, isAuthenticated, isPatient, isAdmin, loginAsDemoAdmin, loginAsDemoPatient } =
    useAuth();

  const [activeTab, setActiveTab] = useState<AuditTab>('arco');
  const [tickets, setTickets] = useState<ArcoTicket[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [patientRut, setPatientRut] = useState<string>(user?.rut || '18.293.847-5');
  const [rightType, setRightType] = useState<ArcoRightType>('PORTABILITY');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdTicket, setCreatedTicket] = useState<ArcoTicket | null>(null);

  useEffect(() => {
    if (user && isPatient) {
      setPatientRut(user.rut);
    }
  }, [user, isPatient]);

  useEffect(() => {
    let isMounted = true;
    medicAppApi
      .listArcoTickets()
      .then((data) => {
        if (isMounted) setTickets(data);
      })
      .catch(() => {
        if (isMounted) setTickets([]);
      });

    if (isAdmin) {
      medicAppApi
        .listAuditLogs()
        .then((logs) => {
          if (isMounted) setAuditLogs(logs);
        })
        .catch(() => {
          if (isMounted) setAuditLogs([]);
        });
    } else {
      setAuditLogs([]);
    }

    return () => {
      isMounted = false;
    };
  }, [isAdmin]);

  useEffect(() => {
    if (activeTab === 'audit' && isAdmin) {
      medicAppApi.listAuditLogs().then(setAuditLogs).catch(() => {});
    }
  }, [activeTab, isAdmin]);

  function handleRefreshLogs() {
    if (isAdmin) {
      medicAppApi.listAuditLogs().then(setAuditLogs).catch(() => {});
    }
  }

  async function handleCreateTicket(event: React.FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setErrorMessage(null);
    setCreatedTicket(null);

    if (!isAuthenticated || !isPatient) {
      setErrorMessage('Debe identificarse como Paciente para solicitar derechos ARCO+P sobre sus datos.');
      return;
    }

    if (!validateRut(patientRut)) {
      setErrorMessage('Ingrese un RUT chileno válido (Módulo 11) para registrar la solicitud.');
      return;
    }
    if (details.trim().length < 10) {
      setErrorMessage('Describa brevemente el alcance de su solicitud (mínimo 10 caracteres).');
      return;
    }

    setSubmitting(true);
    try {
      const ticket = await medicAppApi.createArcoTicket({
        patient_rut: normalizeRutForApi(patientRut),
        right_type: rightType,
        details: details.trim(),
      });
      setCreatedTicket(ticket);
      setTickets((prev) => [ticket, ...prev]);
      setDetails('');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'No fue posible crear la solicitud ARCO+P.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleExportJson() {
    const bundle = {
      resourceType: 'Bundle',
      type: 'collection',
      exportedAt: new Date().toISOString(),
      legalBasis: 'Ley 21.719 Art. 16 - Portabilidad de Datos Personales',
      controller: 'IACHI SpA (Empresa en proceso de conformación)',
      patientRut: normalizeRutForApi(patientRut),
      arcoTickets: tickets,
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `medicapp-portabilidad-${normalizeRutForApi(patientRut)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="max-w-[74ch]">
        <h1 className="text-3xl font-bold tracking-tight text-clinical-text">
          Privacidad ARCO+P, Cumplimiento Normativo y Auditoría Forense
        </h1>
        <p className="mt-2 text-base text-clinical-subtext">
          Centro de gobernanza sanitaria y legal de MedicApp (IACHI SpA): derechos ARCO+P (Ley 21.719), custodia clínica 15 años (Ley 20.584 / D.S. 41), receta FEA (Ley 19.799), telemedicina RNPI (Ley 21.541) y bitácora forense ANCI/CSIRT (Ley 21.663).
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Secciones de privacidad, cumplimiento legal y auditoría forense"
        className="mt-8 flex flex-wrap gap-2 border-b border-clinical-border pb-3"
      >
        <button
          type="button"
          role="tab"
          id="tab-arco"
          aria-selected={activeTab === 'arco'}
          aria-controls="panel-arco"
          onClick={() => setActiveTab('arco')}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-control px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent ${
            activeTab === 'arco'
              ? 'bg-clinical-primary text-white'
              : 'border border-clinical-border bg-clinical-surface text-clinical-text hover:bg-clinical-muted'
          }`}
        >
          <LockKey size={18} weight="bold" aria-hidden="true" />
          <span>Derechos ARCO+P (Ley 21.719)</span>
        </button>

        <button
          type="button"
          role="tab"
          id="tab-compliance"
          aria-selected={activeTab === 'compliance'}
          aria-controls="panel-compliance"
          onClick={() => setActiveTab('compliance')}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-control px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent ${
            activeTab === 'compliance'
              ? 'bg-clinical-primary text-white'
              : 'border border-clinical-border bg-clinical-surface text-clinical-text hover:bg-clinical-muted'
          }`}
        >
          <Scales size={18} weight="bold" aria-hidden="true" />
          <span>Matriz Legal (6 Marcos)</span>
        </button>

        <button
          type="button"
          role="tab"
          id="tab-governance"
          aria-selected={activeTab === 'governance'}
          aria-controls="panel-governance"
          onClick={() => setActiveTab('governance')}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-control px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent ${
            activeTab === 'governance'
              ? 'bg-clinical-primary text-white'
              : 'border border-clinical-border bg-clinical-surface text-clinical-text hover:bg-clinical-muted'
          }`}
        >
          <FileLock size={18} weight="bold" aria-hidden="true" />
          <span>Custodia, FEA y Zero Trust</span>
        </button>

        <button
          type="button"
          role="tab"
          id="tab-audit"
          aria-selected={activeTab === 'audit'}
          aria-controls="panel-audit"
          onClick={() => setActiveTab('audit')}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-control px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent ${
            activeTab === 'audit'
              ? 'bg-clinical-primary text-white'
              : 'border border-clinical-border bg-clinical-surface text-clinical-text hover:bg-clinical-muted'
          }`}
        >
          <ShieldWarning size={18} weight="bold" aria-hidden="true" />
          <span>Bitácora Forense DPO (Ley 21.663)</span>
          {isAdmin && (
            <span className="rounded-full bg-emerald-700 px-2 py-0.5 text-[10px] text-white font-mono">
              DPO
            </span>
          )}
        </button>
      </div>

      {activeTab === 'arco' && (
        <div
          role="tabpanel"
          id="panel-arco"
          aria-labelledby="tab-arco"
          className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12"
        >
          <section className="rounded-card border border-clinical-border bg-clinical-surface p-6 lg:col-span-5">
            <h2 className="text-lg font-bold text-clinical-text">
              Nueva solicitud ARCO+P
            </h2>
            <p className="mt-1 text-sm text-clinical-subtext">
              Se genera ticket numerado con vencimiento automático a 15 días hábiles para el Oficial de Protección de Datos (DPO).
            </p>

            {!isAuthenticated ? (
              <div className="mt-4 rounded-control border border-clinical-border bg-slate-50 p-4 text-center">
                <p className="text-xs text-clinical-subtext">
                  Para ejercer sus derechos ARCO+P o descargar su historial FHIR R4, debe autenticarse como titular.
                </p>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:justify-center">
                  <Link
                    href="/login/paciente"
                    className="inline-flex min-h-[44px] items-center justify-center rounded-control bg-clinical-primary px-3 text-xs font-semibold text-white hover:bg-clinical-primary-hover"
                  >
                    Ingresar como Paciente
                  </Link>
                  <button
                    type="button"
                    onClick={loginAsDemoPatient}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-control border border-teal-300 bg-teal-50 px-3 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                  >
                    Paciente Demo (Juan Pérez)
                  </button>
                </div>
              </div>
            ) : null}

            {errorMessage && (
              <div
                role="alert"
                aria-live="polite"
                className="mt-4 flex items-start gap-2 rounded-control border border-clinical-danger/40 bg-clinical-danger-bg p-3 text-sm text-clinical-danger"
              >
                <WarningCircle size={18} weight="bold" className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>{errorMessage}</span>
              </div>
            )}

            {createdTicket && (
              <div
                role="status"
                aria-live="polite"
                className="mt-4 flex items-start gap-2 rounded-control border border-clinical-primary/40 bg-teal-50 p-3 text-sm text-clinical-primary"
              >
                <CheckCircle size={18} weight="bold" className="mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Solicitud creada exitosamente</p>
                  <p className="font-mono text-xs">
                    Ticket: {createdTicket.ticket_number} (Vence: {createdTicket.due_date})
                  </p>
                </div>
              </div>
            )}

            <form onSubmit={handleCreateTicket} className="mt-5 space-y-4" noValidate>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="arco-rut" className="text-sm font-semibold text-clinical-text">
                  RUT del titular solicitante
                </label>
                <input
                  id="arco-rut"
                  type="text"
                  required
                  readOnly={isAuthenticated && isPatient}
                  value={patientRut}
                  onChange={(e) => setPatientRut(e.target.value)}
                  onBlur={() => {
                    if (patientRut.trim()) setPatientRut(formatRut(patientRut));
                  }}
                  className={`min-h-[44px] rounded-control border border-clinical-border px-3 font-mono text-sm text-clinical-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent ${
                    isAuthenticated && isPatient ? 'bg-slate-100 cursor-not-allowed' : 'bg-clinical-surface'
                  }`}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="arco-type" className="text-sm font-semibold text-clinical-text">
                  Tipo de derecho a ejercer
                </label>
                <select
                  id="arco-type"
                  value={rightType}
                  onChange={(e) => setRightType(e.target.value as ArcoRightType)}
                  className="min-h-[44px] rounded-control border border-clinical-border bg-clinical-surface px-3 text-sm text-clinical-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent"
                >
                  {ARCO_RIGHTS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="arco-details" className="text-sm font-semibold text-clinical-text">
                  Detalle y alcance de la solicitud
                </label>
                <textarea
                  id="arco-details"
                  rows={4}
                  required
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="Especifique los datos o tratamientos a rectificar, suprimir o portar..."
                  className="rounded-control border border-clinical-border bg-clinical-surface p-3 text-sm text-clinical-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent"
                />
              </div>

              <div className="flex flex-col gap-2 pt-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-control bg-clinical-primary px-4 text-sm font-semibold text-white hover:bg-clinical-primary-hover active:scale-[0.98] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent"
                >
                  <FileText size={18} weight="bold" aria-hidden="true" />
                  {submitting ? 'Registrando...' : 'Ingresar solicitud formal'}
                </button>

                {rightType === 'PORTABILITY' && (
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-control border border-clinical-border bg-clinical-surface px-4 text-sm font-semibold text-clinical-text hover:bg-clinical-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent"
                  >
                    <DownloadSimple size={18} weight="bold" aria-hidden="true" />
                    Descargar HL7 FHIR JSON
                  </button>
                )}
              </div>
            </form>
          </section>

          <section className="lg:col-span-7">
            <h2 className="text-lg font-bold text-clinical-text">
              Solicitudes activas registradas
            </h2>
            <p className="mt-1 text-sm text-clinical-subtext">
              Tickets ingresados sujetos al plazo legal improrrogable de 15 días hábiles.
            </p>

            <div className="mt-5 space-y-3">
              {tickets.map((ticket) => (
                <article
                  key={ticket.id}
                  className="rounded-card border border-clinical-border bg-clinical-surface p-5 shadow-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-clinical-text">
                      {ticket.ticket_number}
                    </span>
                    <span className="rounded bg-clinical-muted px-2.5 py-1 font-mono text-xs font-semibold text-clinical-primary">
                      {ticket.right_type} | {ticket.status}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-clinical-subtext">{ticket.details}</p>
                  <p className="mt-2 font-mono text-xs tabular-nums text-clinical-subtext">
                    Vencimiento SLA (15 días hábiles): {ticket.due_date}
                  </p>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      {activeTab === 'compliance' && (
        <div role="tabpanel" id="panel-compliance" aria-labelledby="tab-compliance">
          <ComplianceMatrixPanel ticketsCount={tickets.length} auditCount={auditLogs.length} onSwitchTab={setActiveTab} />
        </div>
      )}

      {activeTab === 'governance' && (
        <div role="tabpanel" id="panel-governance" aria-labelledby="tab-governance">
          <TechnicalGovernancePanel />
        </div>
      )}

      {activeTab === 'audit' && (
        <ForensicAuditConsole
          isAdmin={isAdmin}
          auditLogs={auditLogs}
          tickets={tickets}
          onLoginDemoAdmin={loginAsDemoAdmin}
          onRefreshLogs={handleRefreshLogs}
        />
      )}
    </div>
  );
}
