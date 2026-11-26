'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle,
  DownloadSimple,
  FileText,
  LockKey,
  ShieldCheck,
  ShieldWarning,
  User,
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

const ARCO_RIGHTS: { value: ArcoRightType; label: string }[] = [
  { value: 'ACCESS', label: 'Acceso (conocer datos y accesos a ficha)' },
  { value: 'RECTIFICATION', label: 'Rectificacion (corregir datos inexactos)' },
  { value: 'CANCELLATION', label: 'Cancelacion / Supresion (segun limites D.S. 41)' },
  { value: 'OPPOSITION', label: 'Oposicion a tratamiento especifico' },
  { value: 'PORTABILITY', label: 'Portabilidad (exportacion JSON HL7 FHIR R4)' },
];

export default function PrivacidadArcoPage() {
  const { user, isAuthenticated, isPatient, isAdmin, loginAsDemoAdmin, loginAsDemoPatient } =
    useAuth();

  const [activeTab, setActiveTab] = useState<'arco' | 'audit'>('arco');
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

    // La auditoría forense WORM solo se consulta si el usuario tiene rol de Administrador/DPO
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
      setErrorMessage('Ingrese un RUT chileno valido (Modulo 11) para registrar la solicitud.');
      return;
    }
    if (details.trim().length < 10) {
      setErrorMessage('Describa brevemente el alcance de su solicitud (minimo 10 caracteres).');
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
      controller: 'IACHI SpA (RUT 77.892.410-K)',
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
      <div className="max-w-[68ch]">
        <h1 className="text-3xl font-bold tracking-tight text-clinical-text">
          Privacidad, Derechos ARCO+P y Auditoria Forense
        </h1>
        <p className="mt-2 text-base text-clinical-subtext">
          Gestion de solicitudes bajo la Ley 21.719 con plazo estatutario de 15 dias habiles y trazabilidad inmutable WORM conforme a la Ley 21.663.
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Secciones de privacidad y auditoria"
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
          <span>Auditoria Forense WORM (Admin / DPO)</span>
          {isAdmin && (
            <span className="rounded-full bg-emerald-500 px-1.5 py-0.2 text-[10px] text-white font-mono">
              ACTIVO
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
              Se genera ticket numerado con vencimiento automatico a 15 dias habiles para el Oficial de Proteccion de Datos (DPO).
            </p>

            {!isAuthenticated ? (
              <div className="mt-4 rounded-control border border-clinical-border bg-slate-50 p-4 text-center">
                <p className="text-xs text-clinical-subtext">
                  Para ejercer sus derechos ARCO+P o descargar su historial FHIR R4, debe autenticarse como titular.
                </p>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:justify-center">
                  <Link
                    href="/login/paciente"
                    className="inline-flex min-h-[38px] items-center justify-center rounded-control bg-clinical-primary px-3 text-xs font-semibold text-white hover:bg-clinical-primary-hover"
                  >
                    Ingresar como Paciente
                  </Link>
                  <button
                    type="button"
                    onClick={loginAsDemoPatient}
                    className="inline-flex min-h-[38px] items-center justify-center rounded-control border border-teal-300 bg-teal-50 px-3 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                  >
                    ⚡ Paciente Demo (Juan Pérez)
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
              Tickets ingresados sujetos al plazo legal improrrogable de 15 dias habiles.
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
                    Vencimiento SLA (15 dias habiles): {ticket.due_date}
                  </p>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      {activeTab === 'audit' && (
        <div>
          {!isAdmin ? (
            /* Restricción de Seguridad: Vista Exclusiva DPO */
            <section
              role="tabpanel"
              id="panel-audit"
              aria-labelledby="tab-audit"
              className="mt-6 rounded-card border-2 border-slate-700 bg-slate-900 text-white p-6 sm:p-8 shadow-lg"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-control bg-slate-800 text-amber-400">
                  <LockKey size={26} weight="bold" />
                </span>
                <div className="flex-1 space-y-2">
                  <h2 className="text-lg font-bold text-white">
                    Consola Restringida: Oficial de Protección de Datos (DPO) / Auditor
                  </h2>
                  <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
                    Conforme al Art. 12 de la Ley 21.663 y el D.S. 41, la bitácora inmutable WORM almacena eventos de seguridad forense, IPs internas de los prestadores y sellados criptográficos SHA-256. Esta información es de acceso restringido para prevenir fugas de telemetría y reconocimiento no autorizado.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-3 pt-2">
                    <Link
                      href="/login/admin"
                      className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-control bg-white text-slate-900 px-5 text-xs font-bold hover:bg-slate-100 transition-colors"
                    >
                      <ShieldCheck size={16} weight="bold" />
                      Ingresar al Portal DPO / Auditoría
                    </Link>
                    <button
                      type="button"
                      onClick={loginAsDemoAdmin}
                      className="inline-flex min-h-[40px] items-center justify-center rounded-control border border-slate-700 bg-slate-800 px-4 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition-colors"
                    >
                      ⚡ Acceso Rápido Demo (Pedro Contreras - DPO)
                    </button>
                  </div>
                </div>
              </div>
            </section>
          ) : (
            /* Administrador DPO Autorizado */
            <section
              role="tabpanel"
              id="panel-audit"
              aria-labelledby="tab-audit"
              className="mt-6 rounded-card border border-clinical-border bg-clinical-surface p-6 shadow-xs"
            >
              <div className="flex items-center justify-between border-b border-clinical-border pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold text-clinical-text">
                      Bitacora forense inmutable WORM (Ley 21.663)
                    </h2>
                    <span className="rounded-full bg-slate-900 text-white text-[10px] font-bold px-2 py-0.5 uppercase tracking-wide">
                      Sesión DPO Verificada
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-clinical-subtext">
                    Registros protegidos por trigger PostgreSQL anti-alteracion (P0001) y hash criptografico SHA-256 para auditorias ANCI y CSIRT.
                  </p>
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-clinical-border bg-clinical-muted text-xs font-bold uppercase text-clinical-subtext">
                      <th scope="col" className="px-3 py-3">Timestamp UTC</th>
                      <th scope="col" className="px-3 py-3">Actor</th>
                      <th scope="col" className="px-3 py-3">Accion</th>
                      <th scope="col" className="px-3 py-3">Recurso</th>
                      <th scope="col" className="px-3 py-3">IP Origen</th>
                      <th scope="col" className="px-3 py-3">Hash SHA-256</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-clinical-border">
                    {auditLogs.map((entry) => (
                      <tr key={entry.id} className="hover:bg-clinical-bg">
                        <td className="px-3 py-3 font-mono text-xs tabular-nums text-clinical-text">
                          {entry.timestamp}
                        </td>
                        <td className="px-3 py-3 text-xs font-medium text-clinical-text">
                          {entry.actor_label}
                        </td>
                        <td className="px-3 py-3 font-mono text-xs font-semibold text-clinical-primary">
                          {entry.action}
                        </td>
                        <td className="px-3 py-3 font-mono text-xs text-clinical-subtext">
                          {entry.resource_affected}
                        </td>
                        <td className="px-3 py-3 font-mono text-xs tabular-nums text-clinical-subtext">
                          {entry.ip_address}
                        </td>
                        <td className="max-w-[180px] truncate px-3 py-3 font-mono text-xs text-clinical-subtext">
                          {entry.payload_hash}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
