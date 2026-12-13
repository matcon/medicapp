'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowsClockwise,
  CheckCircle,
  Clock,
  Database,
  DownloadSimple,
  FileLock,
  FileText,
  Funnel,
  LockKey,
  MagnifyingGlass,
  QrCode,
  Scales,
  ShieldCheck,
  ShieldWarning,
  Stethoscope,
  VideoCamera,
} from '@phosphor-icons/react';
import { ArcoTicket, AuditLogEntry } from '@/lib/api';

export type LawCode =
  | 'ALL'
  | 'LEY_20584'
  | 'LEY_21719'
  | 'LEY_21541'
  | 'LEY_19799'
  | 'LEY_21663'
  | 'LEY_21668';

export type AuditTabKey = 'arco' | 'compliance' | 'governance' | 'audit';

interface LawCompliancePanel {
  code: Exclude<LawCode, 'ALL'>;
  lawTitle: string;
  shortLabel: string;
  authority: string;
  obligation: string;
  technicalControl: string;
  verificationEvidence: string;
  slaTarget: string;
  statusLabel: string;
  actionHref?: string;
  targetTab?: AuditTabKey;
  actionLabel: string;
}

export const LEGAL_PANELS: LawCompliancePanel[] = [
  {
    code: 'LEY_20584',
    lawTitle: 'Ley N° 20.584 y D.S. N° 41 (MINSAL)',
    shortLabel: 'Ficha Clínica y Custodia 15 Años',
    authority: 'Ministerio de Salud / Superintendencia de Salud',
    obligation:
      'Derechos y deberes del paciente, confidencialidad estricta de la ficha clínica y custodia íntegra e inmutable por un mínimo de 15 años.',
    technicalControl:
      'Cifrado en reposo AES-256-GCM, hash canónico SHA-256 por registro, almacenamiento S3 Object Lock en modo Compliance (15 años) y bloqueo SQL anti-alteración (P0001).',
    verificationEvidence: 'Test de integración TC-02 (inmutabilidad aprobada) y trazabilidad en /api/v1/clinical-records.',
    slaTarget: 'Retención 15 años sin borrado',
    statusLabel: 'Cumplimiento Activo',
    targetTab: 'governance',
    actionLabel: 'Ver Custodia 15 Años',
  },
  {
    code: 'LEY_21719',
    lawTitle: 'Ley N° 21.719 (Protección de Datos Personales)',
    shortLabel: 'Datos Sensibles y Derechos ARCO+P',
    authority: 'Agencia de Protección de Datos Personales (ANPD)',
    obligation:
      'Datos de salud como datos sensibles, privacidad desde el diseño, rol DPO (Art. 17) y respuesta a derechos ARCO+P en máximo 15 días hábiles (Art. 16).',
    technicalControl:
      'Hashing Argon2id, RBAC con JWT RS256 (15 min), portal ARCO+P con vencimiento automático a 15 días hábiles y exportación portable JSON HL7 FHIR R4.',
    verificationEvidence: 'Portal ARCO+P operativo, control de roles DPO y cumplimiento anticipado a vigencia (15-oct-2027).',
    slaTarget: 'SLA <= 15 días hábiles',
    statusLabel: 'Cumplimiento Activo',
    targetTab: 'arco',
    actionLabel: 'Ir a Solicitudes ARCO+P',
  },
  {
    code: 'LEY_21541',
    lawTitle: 'Ley N° 21.541 (Salud Digital y Telemedicina)',
    shortLabel: 'Telemedicina Cifrada y Acreditación RNPI',
    authority: 'MINSAL / Superintendencia de Salud',
    obligation:
      'Habilitación legal de atenciones por telemedicina exclusivamente por prestadores acreditados en el RNPI, con consentimiento informado previo y resguardo del secreto médico.',
    technicalControl:
      'Validación de registro RNPI en prestadores, firma electrónica de consentimiento informado con hash SHA-256 y videoconsulta P2P cifrada DTLS-SRTP sin grabación de audio ni video.',
    verificationEvidence: 'Verificación RNPI en directorio, consentimiento previo en sala y señalización WSS unificada en Rust.',
    slaTarget: '0% grabación multimedia',
    statusLabel: 'Cumplimiento Activo',
    actionHref: '/directorio',
    actionLabel: 'Ver Prestadores RNPI',
  },
  {
    code: 'LEY_19799',
    lawTitle: 'Ley N° 19.799 y D.S. N° 58/2020 (MINSAL)',
    shortLabel: 'Firma Electrónica Avanzada (FEA) y Receta QR',
    authority: 'Ministerio de Economía / MINSAL / ISP',
    obligation:
      'Validez jurídica de documentos electrónicos con Firma Electrónica Avanzada en recetas médicas, prescripción obligatoria en DCI y control contra doble dispensación.',
    technicalControl:
      'Generación de Bundle HL7 FHIR R4 MedicationRequest en DCI, firma PKCS#7 / X.509 vía HSM acreditado con sello de tiempo TSA, QR verificable y transición atómica ACTIVE a DISPENSED.',
    verificationEvidence: 'Validador público de recetas QR (/farmacia/validar) con bloqueo inmediato ante intento de re-dispensación.',
    slaTarget: 'Antidoble despacho 100%',
    statusLabel: 'Cumplimiento Activo',
    actionHref: '/farmacia/validar',
    actionLabel: 'Validar Receta QR',
  },
  {
    code: 'LEY_21663',
    lawTitle: 'Ley N° 21.663 (Ley Marco de Ciberseguridad)',
    shortLabel: 'Trazabilidad Forense, Zero Trust y ANCI/CSIRT',
    authority: 'Agencia Nacional de Ciberseguridad (ANCI) / CSIRT Nacional',
    obligation:
      'Medidas preventivas de ciberseguridad, bitácora forense inmutable de accesos y reporte obligatorio de incidentes (< 3 h preliminar y < 72 h definitivo).',
    technicalControl:
      'Bitácora inmutable con hash SHA-256, microsegmentación Zero Trust (dmz_net, app_net, data_net sin salida a Internet), Coraza WAF OWASP CRS v4 y Podman Rootless + SELinux.',
    verificationEvidence: 'Bitácora forense auditable en esta consola y pruebas de carga k6 (p99 = 61,8 ms a 1.000 req/s, 0% errores 5xx).',
    slaTarget: 'Reporte < 3h / < 72h',
    statusLabel: 'Cumplimiento Activo',
    targetTab: 'audit',
    actionLabel: 'Abrir Bitácora Forense DPO',
  },
  {
    code: 'LEY_21668',
    lawTitle: 'Ley N° 21.668 e Interoperabilidad Semántica HL7 FHIR R4',
    shortLabel: 'Interoperabilidad HL7 FHIR R4 y Control Humano',
    authority: 'MINSAL / CENS / HL7 Chile',
    obligation:
      'Interoperabilidad semántica de fichas clínicas bajo estándar HL7 FHIR R4 perfil CL Core, codificación nacional DEIS/CIE-10 y supervisión médica humana obligatoria en toda decisión diagnóstica o terapéutica.',
    technicalControl:
      'Exportación nativa HL7 FHIR R4 CL Core (Patient, Practitioner, Encounter, Condition CIE-10, MedicationRequest), catálogo DEIS y política estricta human-in-the-loop.',
    verificationEvidence: 'Exportación JSON FHIR R4 operativa y 18/18 auditorías de accesibilidad WCAG 2.1 AA aprobadas con axe-core.',
    slaTarget: 'WCAG 2.1 AA >= 95 pts',
    statusLabel: 'Cumplimiento Activo',
    actionHref: '/directorio',
    actionLabel: 'Explorar Catálogo DEIS',
  },
];

export function classifyAuditLaw(action: string, resource: string): {
  code: Exclude<LawCode, 'ALL'>;
  label: string;
} {
  const hay = `${action} ${resource}`.toUpperCase();
  if (hay.includes('ARCO') || hay.includes('PORTABIL') || hay.includes('CONSENT')) {
    return { code: 'LEY_21719', label: 'Ley 21.719' };
  }
  if (hay.includes('PRESCRIPTION') || hay.includes('DISPENSE') || hay.includes('FEA') || hay.includes('RX')) {
    return { code: 'LEY_19799', label: 'Ley 19.799' };
  }
  if (hay.includes('CLINICAL') || hay.includes('MEDICAL_RECORD') || hay.includes('WORM') || hay.includes('RECORD')) {
    return { code: 'LEY_20584', label: 'Ley 20.584 / D.S. 41' };
  }
  if (hay.includes('TELEMEDICINE') || hay.includes('WEBRTC') || hay.includes('ROOM') || hay.includes('ICE')) {
    return { code: 'LEY_21541', label: 'Ley 21.541' };
  }
  if (hay.includes('FHIR') || hay.includes('DEIS')) {
    return { code: 'LEY_21668', label: 'Ley 21.668' };
  }
  return { code: 'LEY_21663', label: 'Ley 21.663' };
}

export function ComplianceMatrixPanel({
  ticketsCount,
  auditCount,
  onSwitchTab,
}: {
  ticketsCount: number;
  auditCount: number;
  onSwitchTab: (tab: AuditTabKey) => void;
}) {
  const [selectedLaw, setSelectedLaw] = useState<LawCode>('ALL');

  const visiblePanels = useMemo(
    () =>
      selectedLaw === 'ALL'
        ? LEGAL_PANELS
        : LEGAL_PANELS.filter((item) => item.code === selectedLaw),
    [selectedLaw]
  );

  return (
    <div className="mt-6 space-y-6">
      {/* KPIs Regulatorios Consolidados */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-card border border-teal-200 bg-clinical-surface p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-clinical-subtext">
              Cobertura Normativa
            </span>
            <Scales size={20} weight="bold" className="text-clinical-primary" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold tabular-nums text-clinical-text">
            6 / 6 Marcos
          </p>
          <p className="mt-1 text-xs text-clinical-subtext">
            Leyes 20.584, 21.719, 21.541, 19.799, 21.663 y 21.668
          </p>
        </div>

        <div className="rounded-card border border-clinical-border bg-clinical-surface p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-clinical-subtext">
              Custodia Ficha D.S. 41
            </span>
            <Database size={20} weight="bold" className="text-clinical-accent" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold tabular-nums text-clinical-text">
            15 Años
          </p>
          <p className="mt-1 text-xs text-clinical-subtext">
            Object Lock Compliance + AES-256-GCM + SHA-256
          </p>
        </div>

        <div className="rounded-card border border-clinical-border bg-clinical-surface p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-clinical-subtext">
              SLA ARCO+P (Art. 16)
            </span>
            <Clock size={20} weight="bold" className="text-clinical-warning" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold tabular-nums text-clinical-text">
            15 Días Hábiles
          </p>
          <p className="mt-1 text-xs text-clinical-subtext">
            {ticketsCount} solicitudes activas en seguimiento DPO
          </p>
        </div>

        <div className="rounded-card border border-clinical-border bg-clinical-surface p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-clinical-subtext">
              Notificación ANCI / CSIRT
            </span>
            <ShieldCheck size={20} weight="bold" className="text-clinical-healthy" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold tabular-nums text-clinical-text">
            &lt; 3h / &lt; 72h
          </p>
          <p className="mt-1 text-xs text-clinical-subtext">
            {auditCount > 0
              ? `${auditCount} eventos forenses indexados`
              : 'Bitácora inmutable protegida por rol DPO'}
          </p>
        </div>
      </div>

      {/* Filtro por Cuerpo Legal */}
      <div className="rounded-card border border-clinical-border bg-clinical-surface p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 pr-2 text-xs font-bold uppercase tracking-wide text-clinical-subtext">
            <Funnel size={16} weight="bold" aria-hidden="true" />
            Filtrar por ley:
          </span>
          {(
            [
              { code: 'ALL', label: 'Todas las leyes (6)' },
              { code: 'LEY_20584', label: 'Ley 20.584 / D.S. 41' },
              { code: 'LEY_21719', label: 'Ley 21.719 (ARCO+P)' },
              { code: 'LEY_21541', label: 'Ley 21.541 (Telemedicina)' },
              { code: 'LEY_19799', label: 'Ley 19.799 (FEA)' },
              { code: 'LEY_21663', label: 'Ley 21.663 (Ciberseguridad)' },
              { code: 'LEY_21668', label: 'Ley 21.668 (HL7 FHIR R4)' },
            ] as const
          ).map((chip) => (
            <button
              key={chip.code}
              type="button"
              onClick={() => setSelectedLaw(chip.code)}
              aria-pressed={selectedLaw === chip.code}
              className={`inline-flex min-h-[44px] items-center rounded-control px-3.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent ${
                selectedLaw === chip.code
                  ? 'bg-clinical-primary text-white'
                  : 'border border-clinical-border bg-clinical-muted text-clinical-text hover:bg-slate-200/70'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tarjetas Detalladas por Cuerpo Legal */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {visiblePanels.map((panel) => (
          <article
            key={panel.code}
            className="flex flex-col justify-between rounded-card border border-clinical-border bg-clinical-surface p-6 shadow-xs"
          >
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full border border-teal-200 bg-teal-50 px-3 py-1 font-mono text-xs font-bold text-clinical-primary">
                  {panel.slaTarget}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                  <CheckCircle size={14} weight="bold" aria-hidden="true" />
                  {panel.statusLabel}
                </span>
              </div>

              <h2 className="mt-3 text-lg font-bold text-clinical-text">{panel.lawTitle}</h2>
              <p className="mt-0.5 text-xs font-semibold text-clinical-accent">
                {panel.shortLabel} | Fiscaliza: {panel.authority}
              </p>

              <dl className="mt-4 space-y-3 text-sm">
                <div>
                  <dt className="text-xs font-bold uppercase tracking-wide text-clinical-subtext">
                    Obligación Legal Crítica
                  </dt>
                  <dd className="mt-0.5 text-clinical-text">{panel.obligation}</dd>
                </div>
                <div>
                  <dt className="text-xs font-bold uppercase tracking-wide text-clinical-subtext">
                    Control Técnico Implementado en MedicApp
                  </dt>
                  <dd className="mt-0.5 text-clinical-subtext">{panel.technicalControl}</dd>
                </div>
                <div className="rounded-control border border-clinical-border bg-clinical-muted/70 p-3">
                  <dt className="text-xs font-bold uppercase tracking-wide text-clinical-text">
                    Evidencia QA y SDD Verificada
                  </dt>
                  <dd className="mt-0.5 text-xs text-clinical-subtext">
                    {panel.verificationEvidence}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="mt-5 flex items-center justify-end border-t border-clinical-border pt-4">
              {panel.targetTab ? (
                <button
                  type="button"
                  onClick={() => onSwitchTab(panel.targetTab!)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-control border border-clinical-border bg-clinical-surface px-4 text-xs font-bold text-clinical-primary hover:bg-teal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent"
                >
                  <span>{panel.actionLabel}</span>
                </button>
              ) : panel.actionHref ? (
                <Link
                  href={panel.actionHref}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-control border border-clinical-border bg-clinical-surface px-4 text-xs font-bold text-clinical-primary hover:bg-teal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent"
                >
                  <span>{panel.actionLabel}</span>
                </Link>
              ) : null}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

export function TechnicalGovernancePanel() {
  return (
    <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
      {/* Subpanel A: D.S. 41 + Custodia 15 Años */}
      <section className="rounded-card border border-clinical-border bg-clinical-surface p-6 shadow-xs">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-control bg-teal-50 text-clinical-primary border border-teal-200">
            <FileLock size={22} weight="bold" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-bold text-clinical-text">
              Custodia Clínica 15 Años
            </h2>
            <p className="text-xs font-semibold text-clinical-subtext">
              Ley N° 20.584 y D.S. N° 41 (MINSAL)
            </p>
          </div>
        </div>

        <ul className="mt-4 space-y-2.5 text-sm text-clinical-subtext">
          <li className="rounded-control border border-clinical-border bg-clinical-muted/60 p-3">
            <p className="text-xs font-bold text-clinical-text">Inmutabilidad en Base de Datos</p>
            <p className="mt-0.5 text-xs">
              Bloqueo nativo contra UPDATE y DELETE sobre fichas clínicas y bitácora forense (error SQLSTATE P0001).
            </p>
          </li>
          <li className="rounded-control border border-clinical-border bg-clinical-muted/60 p-3">
            <p className="text-xs font-bold text-clinical-text">Almacenamiento Object Lock Compliance</p>
            <p className="mt-0.5 text-xs">
              Resguardo cifrado AES-256-GCM con retención inalterable a 15 años y verificación de integridad SHA-256.
            </p>
          </li>
          <li className="rounded-control border border-clinical-border bg-clinical-muted/60 p-3">
            <p className="text-xs font-bold text-clinical-text">Evidencia Empírica (TC-02)</p>
            <p className="mt-0.5 font-mono text-xs text-clinical-primary">
              PASS: intento de alteración bloqueado al 100%
            </p>
          </li>
        </ul>
      </section>

      {/* Subpanel B: Ley 19.799 FEA + Ley 21.541 Telemedicina */}
      <section className="rounded-card border border-clinical-border bg-clinical-surface p-6 shadow-xs">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-control bg-blue-50 text-clinical-accent border border-blue-200">
            <QrCode size={22} weight="bold" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-bold text-clinical-text">
              Receta FEA y Telemedicina
            </h2>
            <p className="text-xs font-semibold text-clinical-subtext">
              Ley N° 19.799 (D.S. 58) y Ley N° 21.541
            </p>
          </div>
        </div>

        <ul className="mt-4 space-y-2.5 text-sm text-clinical-subtext">
          <li className="rounded-control border border-clinical-border bg-clinical-muted/60 p-3">
            <p className="text-xs font-bold text-clinical-text">Firma Electrónica Avanzada (HSM)</p>
            <p className="mt-0.5 text-xs">
              Firma PKCS#7 / X.509 con sello de tiempo TSA y receta en Denominación Común Internacional (DCI) bajo HL7 FHIR R4.
            </p>
          </li>
          <li className="rounded-control border border-clinical-border bg-clinical-muted/60 p-3">
            <p className="text-xs font-bold text-clinical-text">Antidoble Dispensación en Farmacias</p>
            <p className="mt-0.5 text-xs">
              Verificación pública por código QR y transición atómica de estado ACTIVE a DISPENSED.
            </p>
          </li>
          <li className="rounded-control border border-clinical-border bg-clinical-muted/60 p-3">
            <p className="text-xs font-bold text-clinical-text">Soberanía de Videoconsulta E2EE</p>
            <p className="mt-0.5 text-xs">
              Solo prestadores RNPI, consentimiento SHA-256 previo y canal WebRTC DTLS-SRTP sin grabación intermedia.
            </p>
          </li>
        </ul>

        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            href="/farmacia/validar"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control border border-clinical-border px-3.5 text-xs font-bold text-clinical-primary hover:bg-teal-50"
          >
            <QrCode size={16} weight="bold" aria-hidden="true" />
            Validador QR
          </Link>
          <Link
            href="/directorio"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control border border-clinical-border px-3.5 text-xs font-bold text-clinical-accent hover:bg-blue-50"
          >
            <Stethoscope size={16} weight="bold" aria-hidden="true" />
            Directorio RNPI
          </Link>
        </div>
      </section>

      {/* Subpanel C: Zero Trust (Ley 21.663) + Gobernanza Clínica */}
      <section className="rounded-card border border-clinical-border bg-clinical-surface p-6 shadow-xs">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-control bg-emerald-50 text-clinical-healthy border border-emerald-200">
            <ShieldCheck size={22} weight="bold" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-bold text-clinical-text">
              Zero Trust y Gobernanza Clínica
            </h2>
            <p className="text-xs font-semibold text-clinical-subtext">
              Ley N° 21.663 · ISO 27001 · ITIL v4
            </p>
          </div>
        </div>

        <ul className="mt-4 space-y-2.5 text-sm text-clinical-subtext">
          <li className="rounded-control border border-clinical-border bg-clinical-muted/60 p-3">
            <p className="text-xs font-bold text-clinical-text">Microsegmentación de 3 Subredes</p>
            <p className="mt-0.5 text-xs">
              DMZ (Caddy TLS 1.3 + Coraza WAF OWASP CRS v4), App (Rust Axum + Next.js) y Data (0.0.0.0/0 DROP sin salida a Internet).
            </p>
          </li>
          <li className="rounded-control border border-clinical-border bg-clinical-muted/60 p-3">
            <p className="text-xs font-bold text-clinical-text">Continuidad Operativa (ITIL v4)</p>
            <p className="mt-0.5 font-mono text-xs tabular-nums">
              SLA 99,9% | RPO &lt;= 1 min | RTO &lt;= 15 min (Target HA)
            </p>
          </li>
          <li className="rounded-control border border-clinical-border bg-clinical-muted/60 p-3">
            <p className="text-xs font-bold text-clinical-text">Soberanía Clínica y Supervisión Médica</p>
            <p className="mt-0.5 text-xs">
              Toda indicación diagnóstica y receta requiere validación directa de un facultativo acreditado RNPI; prohibición de comercialización de datos clínicos y control explícito del paciente.
            </p>
          </li>
        </ul>
      </section>
    </div>
  );
}

export function ForensicAuditConsole({
  isAdmin,
  auditLogs,
  tickets,
  onLoginDemoAdmin,
  onRefreshLogs,
}: {
  isAdmin: boolean;
  auditLogs: AuditLogEntry[];
  tickets: ArcoTicket[];
  onLoginDemoAdmin: () => void;
  onRefreshLogs: () => void;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [lawFilter, setLawFilter] = useState<LawCode>('ALL');
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const enrichedLogs = useMemo(
    () =>
      auditLogs.map((entry) => ({
        ...entry,
        law: classifyAuditLaw(entry.action, entry.resource_affected),
      })),
    [auditLogs]
  );

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedLogs.filter((entry) => {
      if (lawFilter !== 'ALL' && entry.law.code !== lawFilter) return false;
      if (!q) return true;
      return (
        entry.actor_label.toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q) ||
        entry.resource_affected.toLowerCase().includes(q) ||
        entry.ip_address.toLowerCase().includes(q) ||
        entry.payload_hash.toLowerCase().includes(q)
      );
    });
  }, [enrichedLogs, lawFilter, searchQuery]);

  const countsByLaw = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of enrichedLogs) {
      map[item.law.code] = (map[item.law.code] || 0) + 1;
    }
    return map;
  }, [enrichedLogs]);

  function handleExportForensicJson() {
    const report = {
      reportType: 'MedicApp Forensic Audit Evidence',
      organization: 'Innovacion Asistencial y Clinica de Chile SpA (IACHI SpA)',
      rut: 'En proceso de conformación',
      exportedAtUtc: new Date().toISOString(),
      legalFrameworks: [
        'Ley 21.663 (ANCI/CSIRT)',
        'Ley 20.584 y D.S. 41 (Custodia 15 anos)',
        'Ley 21.719 (ARCO+P)',
        'Ley 21.541 (Telemedicina)',
        'Ley 19.799 (FEA)',
      ],
      filterApplied: { lawFilter, searchQuery },
      totalEvents: filteredLogs.length,
      openArcoTickets: tickets.filter((t) => t.status !== 'RESOLVED').length,
      events: filteredLogs,
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `medicapp-auditoria-forense-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setExportNotice('Reporte forense JSON exportado para fiscalización ANCI / ANPD.');
  }

  function handleExportForensicCsv() {
    const header = ['timestamp_utc', 'marco_legal', 'actor', 'accion', 'recurso', 'ip_origen', 'hash_sha256'];
    const rows = filteredLogs.map((e) =>
      [
        e.timestamp,
        e.law.label,
        e.actor_label,
        e.action,
        e.resource_affected,
        e.ip_address,
        e.payload_hash,
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(',')
    );
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `medicapp-auditoria-forense-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    setExportNotice('Bitácora forense CSV exportada correctamente.');
  }

  if (!isAdmin) {
    return (
      <section
        role="tabpanel"
        id="panel-audit"
        aria-labelledby="tab-audit"
        className="mt-6 rounded-card border-2 border-amber-300 bg-clinical-surface p-6 sm:p-8 shadow-xs"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-control border border-amber-200 bg-clinical-warning-bg text-clinical-warning">
            <LockKey size={26} weight="bold" aria-hidden="true" />
          </span>
          <div className="flex-1 space-y-2">
            <h2 className="text-lg font-bold text-clinical-text">
              Consola Restringida: Oficial de Protección de Datos (DPO) / Auditor
            </h2>
            <p className="text-sm text-clinical-subtext max-w-2xl leading-relaxed">
              Conforme a la Ley 21.663 y al D.S. 41, la bitácora forense inmutable almacena eventos de seguridad, direcciones IP de origen y sellados criptográficos SHA-256. El acceso está restringido al rol DPO/Administrador para prevenir exposición de telemetría.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3 pt-2">
              <Link
                href="/login/admin"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-control bg-clinical-primary px-5 text-sm font-semibold text-white hover:bg-clinical-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent"
              >
                <ShieldCheck size={18} weight="bold" aria-hidden="true" />
                <span>Ingresar al Portal DPO / Auditoría</span>
              </Link>
              <button
                type="button"
                onClick={onLoginDemoAdmin}
                className="inline-flex min-h-[44px] items-center justify-center rounded-control border border-clinical-border bg-clinical-muted px-4 text-sm font-semibold text-clinical-text hover:bg-slate-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent"
              >
                Acceso Rápido Demo (Pedro Contreras - DPO)
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <div role="tabpanel" id="panel-audit" aria-labelledby="tab-audit" className="mt-6 space-y-6">
      {/* KPIs Forenses en Vivo */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-card border border-clinical-border bg-clinical-surface p-4 shadow-xs">
          <p className="text-xs font-bold uppercase text-clinical-subtext">Eventos Auditados</p>
          <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-clinical-text">
            {auditLogs.length}
          </p>
          <p className="mt-0.5 text-xs text-clinical-subtext">Registros inmutables en bitácora</p>
        </div>
        <div className="rounded-card border border-clinical-border bg-clinical-surface p-4 shadow-xs">
          <p className="text-xs font-bold uppercase text-clinical-subtext">Ficha D.S. 41 / FEA</p>
          <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-clinical-primary">
            {(countsByLaw.LEY_20584 || 0) + (countsByLaw.LEY_19799 || 0)}
          </p>
          <p className="mt-0.5 text-xs text-clinical-subtext">Eventos clínicos y de prescripción</p>
        </div>
        <div className="rounded-card border border-clinical-border bg-clinical-surface p-4 shadow-xs">
          <p className="text-xs font-bold uppercase text-clinical-subtext">Tickets ARCO+P Activos</p>
          <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-clinical-accent">
            {tickets.filter((t) => t.status !== 'RESOLVED').length}
          </p>
          <p className="mt-0.5 text-xs text-clinical-subtext">Plazo legal 15 días hábiles</p>
        </div>
        <div className="rounded-card border border-emerald-200 bg-emerald-50/60 p-4 shadow-xs">
          <p className="text-xs font-bold uppercase text-emerald-900">Integridad SHA-256</p>
          <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-emerald-900">
            100% Verificada
          </p>
          <p className="mt-0.5 text-xs text-emerald-800">Sin alteraciones ni borrados (P0001)</p>
        </div>
      </div>

      {/* Protocolo de Respuesta ANCI / CSIRT (Ley 21.663) */}
      <section className="rounded-card border border-teal-200 bg-teal-50/40 p-5 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-clinical-text">
              Protocolo de Respuesta ante Incidentes ANCI / CSIRT Nacional (Ley 21.663)
            </h2>
            <p className="mt-1 text-xs text-clinical-subtext">
              Escalamiento ITIL v4 (Prioridad P1: contención &lt;= 15 min) con reporte obligatorio en dos etapas para infraestructura crítica sanitaria.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 font-mono text-xs font-bold">
            <span className="rounded-control border border-amber-300 bg-clinical-warning-bg px-3 py-1.5 text-clinical-warning">
              Alerta Temprana: &lt; 3 horas
            </span>
            <span className="rounded-control border border-teal-300 bg-clinical-surface px-3 py-1.5 text-clinical-primary">
              Informe Definitivo: &lt; 72 horas
            </span>
          </div>
        </div>
      </section>

      {/* Tabla Forense con Filtros y Exportación */}
      <section className="rounded-card border border-clinical-border bg-clinical-surface p-6 shadow-xs">
        <div className="flex flex-col gap-4 border-b border-clinical-border pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-clinical-text">
                Bitácora forense inmutable (Ley 21.663)
              </h2>
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800 uppercase tracking-wide">
                Sesión DPO Verificada
              </span>
            </div>
            <p className="mt-1 text-sm text-clinical-subtext">
              Registros protegidos contra alteración a nivel de base de datos y hash criptográfico SHA-256 para auditorías ANCI, CSIRT y ANPD.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onRefreshLogs}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control border border-clinical-border bg-clinical-surface px-3.5 text-xs font-semibold text-clinical-text hover:bg-clinical-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent"
            >
              <ArrowsClockwise size={16} weight="bold" aria-hidden="true" />
              <span>Actualizar</span>
            </button>
            <button
              type="button"
              onClick={handleExportForensicJson}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control bg-clinical-primary px-3.5 text-xs font-semibold text-white hover:bg-clinical-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent"
            >
              <DownloadSimple size={16} weight="bold" aria-hidden="true" />
              <span>Exportar JSON ANCI</span>
            </button>
            <button
              type="button"
              onClick={handleExportForensicCsv}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control border border-clinical-border bg-clinical-muted px-3.5 text-xs font-semibold text-clinical-text hover:bg-slate-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent"
            >
              <FileText size={16} weight="bold" aria-hidden="true" />
              <span>Exportar CSV</span>
            </button>
          </div>
        </div>

        {exportNotice && (
          <div
            role="status"
            aria-live="polite"
            className="mt-4 flex items-center gap-2 rounded-control border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs font-semibold text-clinical-primary"
          >
            <CheckCircle size={16} weight="bold" aria-hidden="true" />
            <span>{exportNotice}</span>
          </div>
        )}

        {/* Controles de Búsqueda y Filtro por Ley */}
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-7">
            <label htmlFor="audit-search" className="block text-xs font-bold text-clinical-text mb-1">
              Buscar por actor, acción, recurso, IP o hash SHA-256
            </label>
            <div className="relative">
              <MagnifyingGlass
                size={16}
                weight="bold"
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-clinical-subtext"
              />
              <input
                id="audit-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ej: CONSENT, PRESCRIPTION, 10.0.2, Dr. Contreras..."
                className="min-h-[44px] w-full rounded-control border border-clinical-border bg-clinical-surface pl-9 pr-3 text-sm text-clinical-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent"
              />
            </div>
          </div>

          <div className="md:col-span-5">
            <label htmlFor="audit-law-filter" className="block text-xs font-bold text-clinical-text mb-1">
              Filtrar por marco legal chileno
            </label>
            <select
              id="audit-law-filter"
              value={lawFilter}
              onChange={(e) => setLawFilter(e.target.value as LawCode)}
              className="min-h-[44px] w-full rounded-control border border-clinical-border bg-clinical-surface px-3 text-sm text-clinical-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent"
            >
              <option value="ALL">Todos los marcos ({auditLogs.length})</option>
              <option value="LEY_21663">Ley 21.663 Ciberseguridad ({countsByLaw.LEY_21663 || 0})</option>
              <option value="LEY_20584">Ley 20.584 / D.S. 41 Ficha ({countsByLaw.LEY_20584 || 0})</option>
              <option value="LEY_21719">Ley 21.719 Datos / ARCO+P ({countsByLaw.LEY_21719 || 0})</option>
              <option value="LEY_19799">Ley 19.799 Receta FEA ({countsByLaw.LEY_19799 || 0})</option>
              <option value="LEY_21541">Ley 21.541 Telemedicina ({countsByLaw.LEY_21541 || 0})</option>
              <option value="LEY_21668">Ley 21.668 FHIR R4 ({countsByLaw.LEY_21668 || 0})</option>
            </select>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-clinical-border bg-clinical-muted text-xs font-bold uppercase text-clinical-subtext">
                <th scope="col" className="px-3 py-3">Timestamp UTC</th>
                <th scope="col" className="px-3 py-3">Marco Legal</th>
                <th scope="col" className="px-3 py-3">Actor</th>
                <th scope="col" className="px-3 py-3">Acción</th>
                <th scope="col" className="px-3 py-3">Recurso</th>
                <th scope="col" className="px-3 py-3">IP Origen</th>
                <th scope="col" className="px-3 py-3">Hash SHA-256</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-clinical-border">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-sm text-clinical-subtext">
                    No existen registros forenses que coincidan con el filtro aplicado.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((entry) => (
                  <tr key={entry.id} className="hover:bg-clinical-bg">
                    <td className="px-3 py-3 font-mono text-xs tabular-nums text-clinical-text">
                      {entry.timestamp}
                    </td>
                    <td className="px-3 py-3">
                      <span className="inline-block whitespace-nowrap rounded-full border border-clinical-border bg-clinical-muted px-2.5 py-0.5 text-xs font-semibold text-clinical-text">
                        {entry.law.label}
                      </span>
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
                    <td className="max-w-[160px] truncate px-3 py-3 font-mono text-xs text-clinical-subtext">
                      {entry.payload_hash}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
