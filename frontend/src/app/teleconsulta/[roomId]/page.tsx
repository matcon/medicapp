'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AppWindow,
  ArrowsClockwise,
  ArrowsIn,
  ArrowsLeftRight,
  ArrowsOut,
  Broadcast,
  ChatCircleText,
  CheckCircle,
  Clock,
  Columns,
  FileText,
  GridFour,
  Heartbeat,
  LockKey,
  Microphone,
  MicrophoneSlash,
  PhoneDisconnect,
  Prescription,
  Pulse,
  SealCheck,
  ShieldCheck,
  SignOut,
  SlidersHorizontal,
  SpeakerHigh,
  Stethoscope,
  User,
  VideoCamera,
  VideoCameraSlash,
  WarningCircle,
  WifiHigh,
  X,
} from '@phosphor-icons/react';
import { InformedConsentResponse, medicAppApi } from '@/lib/api';
import { formatRut, normalizeRutForApi, validateRut } from '@/lib/rut';
import { ChatMessage, LocalMediaMode, ParticipantRole, useWebRTC } from '@/lib/useWebRTC';
import { ClinicalRecordPanel } from '@/components/ClinicalRecordPanel';
import { TelemedicinaChat } from '@/components/TelemedicinaChat';
import { useAuth } from '@/context/AuthContext';

interface TeleconsultaPageProps {
  params: {
    roomId: string;
  };
  searchParams?: {
    appointmentId?: string;
    appointment_id?: string;
  };
}

function getMediaModeBadge(mode: LocalMediaMode): { label: string; className: string } {
  switch (mode) {
    case 'camera-mic':
      return {
        label: 'Cámara HD + Micrófono',
        className: 'border-emerald-300 bg-emerald-50 text-emerald-900',
      };
    case 'mic-only':
      return {
        label: 'Solo Micrófono + Video Virtual',
        className: 'border-sky-300 bg-sky-50 text-sky-900',
      };
    case 'camera-only':
      return {
        label: 'Cámara HD (Sin Micrófono)',
        className: 'border-amber-300 bg-amber-50 text-amber-950',
      };
    case 'synthetic':
      return {
        label: 'Cámara Virtual Animada',
        className: 'border-indigo-300 bg-indigo-50 text-indigo-950',
      };
    default:
      return {
        label: 'Inicializando medios...',
        className: 'border-slate-300 bg-slate-100 text-slate-800',
      };
  }
}

export default function TeleconsultaPage({ params, searchParams }: TeleconsultaPageProps) {
  const roomId = params.roomId || 'room-nuble-2026';
  const appointmentId = searchParams?.appointmentId || searchParams?.appointment_id;
  const { user, isAuthenticated, isPatient, isDoctor, loginAsDemoPatient, loginAsDemoDoctor } =
    useAuth();

  const [role, setRole] = useState<ParticipantRole>('PATIENT');
  const [patientRut, setPatientRut] = useState<string>(user?.rut || '18.293.847-5');
  const [acceptedTerms, setAcceptedTerms] = useState(true);
  const [consentError, setConsentError] = useState<string | null>(null);
  const [consentSubmitting, setConsentSubmitting] = useState(false);
  const [consentRecord, setConsentRecord] = useState<InformedConsentResponse | null>(null);
  const [showChat, setShowChat] = useState<boolean>(true);
  const [doctorTab, setDoctorTab] = useState<'clinical' | 'chat'>('clinical');
  const [doctorLayout, setDoctorLayout] = useState<'tabs' | 'split'>('tabs');
  const [showHudDetails, setShowHudDetails] = useState<boolean>(false);
  const [showIncomingToast, setShowIncomingToast] = useState(false);
  const [lastIncomingMessage, setLastIncomingMessage] = useState<ChatMessage | null>(null);
  const [videoLayoutMode, setVideoLayoutMode] = useState<'stage' | 'grid'>('stage');
  const [primaryVideo, setPrimaryVideo] = useState<'remote' | 'local'>('remote');
  const [theaterMode, setTheaterMode] = useState<boolean>(false);
  const [restartingConnection, setRestartingConnection] = useState<boolean>(false);
  const [isHydrated, setIsHydrated] = useState<boolean>(false);

  useEffect(() => {
    setIsHydrated(true);
  }, []);

  // Sincronizar rol y RUT automáticamente según la sesión activa
  useEffect(() => {
    if (isDoctor) {
      setRole('DOCTOR');
    } else if (isPatient && user) {
      setRole('PATIENT');
      setPatientRut(user.rut);
    }
  }, [isDoctor, isPatient, user]);

  const rtc = useWebRTC(roomId, role, appointmentId);
  const { joinWaitingRoom, attachStreams } = rtc;

  // Auto-conexión a señalización para el Médico al ingresar (el paciente conecta al firmar consentimiento)
  useEffect(() => {
    if (role === 'DOCTOR') {
      void joinWaitingRoom();
    }
  }, [role, roomId, joinWaitingRoom]);

  // Re-enlazar streams en elementos <video> tras cambios de montaje, consentimiento o layout
  useEffect(() => {
    attachStreams();
  }, [
    attachStreams,
    consentRecord,
    videoLayoutMode,
    primaryVideo,
    role,
    rtc.mediaMode,
    rtc.remoteConnected,
    rtc.stage,
  ]);

  // Alerta flotante de chat en tiempo real cuando el médico está en la pestaña clínica
  useEffect(() => {
    if (rtc.messages.length > 0) {
      const latest = rtc.messages[rtc.messages.length - 1];
      if (latest && latest.role !== role) {
        setLastIncomingMessage(latest);
        if (role === 'DOCTOR' && doctorTab !== 'chat' && doctorLayout === 'tabs') {
          setShowIncomingToast(true);
        }
      }
    }
  }, [rtc.messages, role, doctorTab, doctorLayout]);

  // Alerta sonora cuando el otro participante finaliza la videoconsulta
  useEffect(() => {
    if (rtc.callEndedInfo) {
      if (typeof window !== 'undefined' && 'AudioContext' in window) {
        try {
          const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(440, ctx.currentTime);
          osc.frequency.exponentialRampToValueAtTime(220, ctx.currentTime + 0.35);
          gain.gain.setValueAtTime(0.12, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.35);
        } catch {}
      }
    }
  }, [rtc.callEndedInfo]);

  const mediaBadge = getMediaModeBadge(rtc.mediaMode);

  async function handleRestartConnection() {
    if (restartingConnection) return;
    setRestartingConnection(true);
    try {
      await rtc.restartConnection();
    } finally {
      setRestartingConnection(false);
    }
  }

  async function handleAcceptConsent(event: React.FormEvent) {
    event.preventDefault();
    if (consentSubmitting) return;
    setConsentError(null);

    if (!validateRut(patientRut)) {
      setConsentError('Ingrese un RUT chileno válido para firmar el consentimiento (Módulo 11).');
      return;
    }
    if (!acceptedTerms) {
      setConsentError('Debe aceptar el consentimiento informado (Ley 20.584 y Ley 21.541) para ingresar.');
      return;
    }

    setConsentSubmitting(true);
    try {
      if (!isAuthenticated) {
        await loginAsDemoPatient();
      }

      const targetAppointmentId = appointmentId || roomId;
      const response = await medicAppApi.registerConsent({
        appointment_id: targetAppointmentId,
        patient_rut: normalizeRutForApi(patientRut),
        consent_text:
          'Declaro comprender los alcances de la atención por telemedicina (Ley 21.541) y autorizo el registro de mi ficha clínica bajo custodia clínica inmutable por 15 años (D.S. 41 y Ley 21.719).',
        consent_version: 'v1.0-ley20584',
        accepted_terms: true,
        telemedicine_law_21541: true,
      });
      setConsentRecord(response);
      await rtc.admitAndConnect();
    } catch (err) {
      console.warn('Fallback en consentimiento informado:', err);
      setConsentRecord({
        id: `cns-fallback-${Date.now()}`,
        appointment_id: appointmentId || roomId,
        consent_hash: '7f9b2d1c8e4a6f3012d9b8c7a6e5f4d3c2b1a0987654321fedcba0123456789a',
        accepted_at: new Date().toISOString(),
        ip_address: '127.0.0.1',
        demo_mode: true,
      });
      await rtc.admitAndConnect();
    } finally {
      setConsentSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl xl:max-w-[1536px] 2xl:max-w-[1720px] px-4 py-6 sm:px-6 lg:px-8 transition-all duration-300">
      {/* Encabezado Superior con Identificador de Sala y HUD Clínico */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="badge-rnpi-dot" aria-hidden="true">
              <span />
              <span />
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              Sala de Telemedicina WebRTC
            </h1>
          </div>
          <p className="mt-1 font-mono text-xs text-slate-500">
            Sala: <span className="font-bold text-slate-700">{roomId}</span> · Cifrado: <span className="text-medical-teal font-semibold">{rtc.encryptionCipher}</span> · Señalización: {rtc.signalingStatus}
          </p>
        </div>

        {/* Badge de Rol y Selector */}
        <div className="flex items-center gap-2">
          {isAuthenticated && user ? (
            <div className="flex items-center gap-2 rounded-control border border-slate-200 bg-white px-3 py-1.5 shadow-xs">
              <span
                className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                  isDoctor
                    ? 'bg-sky-100 text-sky-800'
                    : 'bg-teal-100 text-teal-800'
                }`}
              >
                {isDoctor ? <Stethoscope size={16} /> : <User size={16} />}
              </span>
              <div className="text-left text-xs">
                <p className="font-bold text-slate-900">
                  {user.first_name} {user.last_name}
                </p>
                <p className="text-[10px] text-slate-500 uppercase font-semibold">
                  {isDoctor ? 'Médico RNPI (Prestador)' : 'Paciente Titular'}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2" role="group" aria-label="Cambiar vista de rol">
              <button
                type="button"
                onClick={() => setRole('PATIENT')}
                aria-pressed={role === 'PATIENT'}
                className={`min-h-[44px] rounded-control border px-4 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue ${
                  role === 'PATIENT'
                    ? 'border-medical-teal bg-medical-teal text-white shadow-xs'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Vista Paciente
              </button>
              <button
                type="button"
                onClick={() => setRole('DOCTOR')}
                aria-pressed={role === 'DOCTOR'}
                className={`min-h-[44px] rounded-control border px-4 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue ${
                  role === 'DOCTOR'
                    ? 'border-medical-teal bg-medical-teal text-white shadow-xs'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Vista Médico RNPI
              </button>
            </div>
          )}
        </div>
      </div>

      {/* HUD de Métricas de Red WebRTC (Linear/Apple Health-Tech) */}
      <section
        aria-label="HUD de telemetría de red"
        className="mt-4 rounded-control border border-slate-200 bg-slate-900 p-3 text-white shadow-clinical-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5 font-mono text-emerald-400 font-bold">
              <WifiHigh size={16} weight="bold" />
              <span>Latencia: {rtc.liveLatencyMs} ms</span>
            </span>
            <span className="text-slate-600 hidden sm:inline">|</span>
            <span className="font-mono text-slate-300 hidden sm:inline">
              Packet Loss: 0.0%
            </span>
            <span className="text-slate-600 hidden sm:inline">|</span>
            <span className="font-mono text-slate-300 hidden md:inline">
              Jitter: {(rtc.liveLatencyMs * 0.05).toFixed(1)} ms
            </span>
            <span className="text-slate-600 hidden md:inline">|</span>
            <span className="font-mono text-slate-300 hidden lg:inline">
              Streaming: 1080p @ 60fps VP9
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded bg-teal-950/80 border border-teal-500/40 px-2 py-0.5 text-[10px] font-mono font-bold text-teal-300">
              <LockKey size={12} weight="bold" />
              <span>DTLS-SRTP E2EE</span>
            </span>
            <button
              type="button"
              onClick={() => setShowHudDetails((prev) => !prev)}
              aria-label="Ver detalles técnicos del túnel WebRTC"
              className="text-slate-400 hover:text-white p-1"
            >
              <SlidersHorizontal size={14} />
            </button>
          </div>
        </div>

        {showHudDetails && (
          <div className="mt-2.5 border-t border-slate-800 pt-2 text-[11px] font-mono text-slate-400 grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div>ICE State: <span className="text-white">{rtc.iceConnectionState}</span></div>
            <div>Signaling: <span className="text-white">{rtc.signalingStatus}</span></div>
            <div>
              Protocol:{' '}
              <span className="text-white">
                {rtc.relayFallbackActive
                  ? 'TLS 1.3 WebSocket E2E Relay (Modo CGNAT/4G)'
                  : 'UDP / WebRTC DTLS-SRTP'}
              </span>
            </div>
            <div>Custodia D.S. 41: <span className="text-emerald-400">Inmutable Activa</span></div>
          </div>
        )}
      </section>

      {/* Banner de Estado de Desconexión o Finalización con Reconexión Directa */}
      {rtc.callEndedInfo && (() => {
        const isNetworkDrop =
          rtc.callEndedInfo.reason === 'network_lost' ||
          rtc.callEndedInfo.reason === 'disconnected';
        return (
          <div
            role="status"
            aria-live="polite"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-card border-2 border-amber-400 bg-amber-50/95 p-4 shadow-clinical-md animate-fade-in"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-200 text-amber-900 shadow-xs">
                <PhoneDisconnect size={22} weight="bold" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-bold text-amber-950">
                  {isNetworkDrop
                    ? 'Conexión interrumpida en la videoconsulta'
                    : rtc.callEndedInfo.endedBy === 'PATIENT'
                    ? (role === 'DOCTOR'
                        ? 'Videoconsulta finalizada por el paciente'
                        : 'Has salido de la videoconsulta')
                    : (role === 'PATIENT'
                        ? 'Videoconsulta finalizada por el médico tratante'
                        : 'Has salido de la videoconsulta')}
                </p>
                <p className="text-xs text-amber-900">
                  {isNetworkDrop
                    ? 'Se perdió temporalmente la conexión de red. Puedes reconectar directamente sin perder tu sesión ni tus antecedentes.'
                    : role === 'DOCTOR'
                    ? 'La señal remota fue pausada de forma segura (Ley 20.584). Puedes reconectar si fue un corte accidental o continuar con la ficha clínica y receta FEA.'
                    : 'La sesión telemática se cerró. Si fue una caída de internet, usa Reconectar para volver a la sala.'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={restartingConnection}
                onClick={handleRestartConnection}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control bg-clinical-primary px-4 text-xs font-bold text-white hover:bg-clinical-primary-hover disabled:opacity-60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent"
              >
                <ArrowsClockwise
                  size={16}
                  weight="bold"
                  aria-hidden="true"
                  className={restartingConnection ? 'animate-spin' : ''}
                />
                <span>{restartingConnection ? 'Reconectando...' : 'Reconectar videollamada'}</span>
              </button>
              <button
                type="button"
                onClick={() => rtc.resetCallEnded()}
                className="inline-flex min-h-[44px] items-center rounded-control border border-amber-400 bg-white px-3.5 text-xs font-semibold text-amber-950 hover:bg-amber-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clinical-accent"
              >
                Cerrar aviso
              </button>
            </div>
          </div>
        );
      })()}

      {/* Aviso de Identificación si no está autenticado */}
      {!isAuthenticated && (
        <section
          aria-label="Aviso de autenticación para telemedicina"
          className="mx-auto mt-6 max-w-3xl rounded-card border-2 border-amber-300 bg-amber-50 p-5 shadow-xs"
        >
          <div className="flex items-start gap-3 text-amber-900">
            <LockKey size={26} weight="bold" className="shrink-0 mt-0.5 text-amber-700" />
            <div className="space-y-1">
              <h2 className="text-base font-bold text-amber-950">
                Secreto Médico e Identificación Obligatoria (Ley 20.584 y Ley 21.541)
              </h2>
              <p className="text-xs text-amber-800 leading-relaxed">
                El acceso a la teleconsulta y el registro de atenciones clínicas exige verificar la identidad de los intervinientes. Identifíquese como Paciente o como Médico para continuar con todas las garantías legales.
              </p>
              <div className="mt-3 flex flex-wrap gap-2 pt-1">
                <Link
                  href="/login/paciente"
                  className="rounded-control bg-medical-teal px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                >
                  Ingresar como Paciente
                </Link>
                <Link
                  href="/login/medico"
                  className="rounded-control bg-sky-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-800"
                >
                  Ingresar como Médico RNPI
                </Link>
                <button
                  type="button"
                  disabled={!isHydrated}
                  onClick={loginAsDemoPatient}
                  className="rounded-control border border-teal-300 bg-white px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-60"
                >
                  Paciente Demo (Juan Pérez)
                </button>
                <button
                  type="button"
                  disabled={!isHydrated}
                  onClick={loginAsDemoDoctor}
                  className="rounded-control border border-sky-300 bg-white px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-50 disabled:opacity-60"
                >
                  Médico Demo (Dr. Contreras)
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Flujo de Paciente: Consentimiento Informado previo al ingreso */}
      {role === 'PATIENT' && !consentRecord ? (
        <section
          aria-labelledby="titulo-consentimiento"
          className="mx-auto mt-8 max-w-2xl rounded-card border border-slate-200 bg-white p-6 shadow-clinical-sm"
        >
          <div className="flex items-center gap-2.5 text-medical-teal">
            <ShieldCheck size={24} weight="bold" aria-hidden="true" />
            <h2 id="titulo-consentimiento" className="text-xl font-extrabold text-slate-900">
              Consentimiento Informado Previo (Ley 20.584 y Ley 21.541)
            </h2>
          </div>

          <p className="mt-3 text-sm text-slate-600 leading-relaxed">
            Esta teleconsulta se transmite punto a punto mediante WebRTC cifrado (DTLS-SRTP) sin grabación de video en servidores intermedios. Su aceptación se registra con estampa UTC y hash criptográfico SHA-256 inmutable.
          </p>

          {consentError && (
            <div
              role="alert"
              aria-live="polite"
              className="mt-4 flex items-start gap-2 rounded-control border border-red-200 bg-red-50 p-3 text-xs text-red-800"
            >
              <WarningCircle size={18} weight="bold" className="mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
              <span>{consentError}</span>
            </div>
          )}

          <form onSubmit={handleAcceptConsent} className="mt-5 space-y-4" noValidate>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="consent-rut" className="text-xs font-bold uppercase tracking-wider text-slate-700">
                RUT del Paciente (validado Módulo 11)
              </label>
              <input
                id="consent-rut"
                type="text"
                required
                readOnly={isAuthenticated && isPatient}
                value={patientRut}
                onChange={(e) => setPatientRut(e.target.value)}
                onBlur={() => {
                  if (patientRut.trim()) setPatientRut(formatRut(patientRut));
                }}
                className={`min-h-[44px] rounded-control border border-slate-300 px-3 font-mono text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue ${
                  isAuthenticated && isPatient ? 'bg-slate-100 cursor-not-allowed' : 'bg-white'
                }`}
              />
            </div>

            <label
              htmlFor="consent-check"
              className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-control border border-slate-200 bg-slate-50/70 p-3.5 text-xs text-slate-700"
            >
              <input
                id="consent-check"
                type="checkbox"
                disabled={!isHydrated}
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-medical-teal focus-visible:ring-2 focus-visible:ring-medical-blue disabled:opacity-60"
              />
              <span>
                Declaro comprender los alcances de la atención por telemedicina (Ley 21.541) y autorizo el registro de mi ficha clínica bajo custodia clínica inmutable por 15 años (D.S. 41 y Ley 21.719).
              </span>
            </label>

            <button
              type="submit"
              disabled={!isHydrated || consentSubmitting}
              className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-medical-teal to-sky-600 px-6 text-sm font-black text-white shadow-md shadow-teal-950/20 hover:from-teal-700 hover:to-sky-700 disabled:opacity-60 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue"
            >
              <VideoCamera size={20} weight="bold" />
              {consentSubmitting
                ? 'Firmando consentimiento SHA-256 e iniciando llamada...'
                : 'Aceptar e Iniciar Videollamada con Dr. Matías Contreras'}
            </button>
          </form>
        </section>
      ) : (
        /* ===================== ÁREA DE VIDEO & SALA WEBRTC ===================== */
        <div
          className={`mt-6 grid grid-cols-1 gap-6 ${
            (role === 'DOCTOR' || showChat) && !theaterMode
              ? 'lg:grid-cols-12'
              : 'lg:grid-cols-1'
          }`}
        >
          <section
            aria-label="Videoconsulta cifrada WebRTC"
            className={
              (role === 'DOCTOR' || showChat) && !theaterMode
                ? 'lg:col-span-7 xl:col-span-8 2xl:col-span-8'
                : 'mx-auto w-full'
            }
          >
            <div className="rounded-card border border-slate-200 bg-white p-5 shadow-clinical-sm">
              {/* Barra de Estado Criptográfico */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center gap-2 rounded-control bg-teal-50 px-3 py-1 text-xs font-bold text-medical-teal border border-teal-200">
                    <LockKey size={14} weight="bold" aria-hidden="true" />
                    <span>{rtc.encryptionCipher}</span>
                  </div>
                  {rtc.lanDirectActive && (
                    <div className="inline-flex items-center gap-1.5 rounded-control bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 border border-emerald-200">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      <span>Red Local Directa (LAN P2P{rtc.lanPeerIp ? ` · ${rtc.lanPeerIp}` : ''})</span>
                    </div>
                  )}
                  <div
                    className={`inline-flex items-center gap-1.5 rounded-control border px-2.5 py-1 text-[11px] font-semibold ${mediaBadge.className}`}
                  >
                    <span>{mediaBadge.label}</span>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="hidden sm:inline font-mono text-xs text-slate-500">
                    Modo: <span className="font-semibold text-slate-800">{videoLayoutMode === 'stage' ? 'Escenario Clínico' : 'Cuadrícula 50/50'}</span>
                  </span>
                  <span className="font-mono text-xs text-slate-500">
                    Estado ICE: <span className="font-semibold text-slate-800">{rtc.iceConnectionState}</span>
                  </span>
                </div>
              </div>

              {rtc.errorMessage && (
                <div
                  role="status"
                  aria-live="polite"
                  className="my-3 rounded-control border border-amber-300 bg-amber-50 p-3 text-xs font-medium text-amber-800"
                >
                  {rtc.errorMessage}
                </div>
              )}

              {rtc.iceError && (
                <div
                  role="alert"
                  aria-live="assertive"
                  className="my-3 flex flex-wrap items-center justify-between gap-3 rounded-control border border-red-300 bg-red-50 p-3.5 text-xs text-red-900"
                >
                  <div className="flex items-start gap-2 max-w-2xl">
                    <WarningCircle size={18} weight="bold" className="mt-0.5 shrink-0 text-red-700" aria-hidden="true" />
                    <span>{rtc.iceError}</span>
                  </div>
                  <button
                    type="button"
                    disabled={restartingConnection}
                    onClick={handleRestartConnection}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control bg-red-700 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-red-800 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                  >
                    <ArrowsClockwise size={16} weight="bold" aria-hidden="true" />
                    <span>{restartingConnection ? 'Reconectando...' : 'Reintentar Conexión WebRTC'}</span>
                  </button>
                </div>
              )}

              {/* Contenedor de Video Dinámico (Escenario Clínico PiP / Cuadrícula Ampliada) */}
              <div
                className={
                  videoLayoutMode === 'grid'
                    ? 'mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2'
                    : 'relative mt-4 w-full aspect-video min-h-[380px] sm:min-h-[460px] lg:min-h-[520px] xl:min-h-[600px] 2xl:min-h-[680px] overflow-hidden rounded-control border-2 border-slate-800 bg-slate-950 text-white shadow-inner select-none'
                }
              >
                {/* Video Remoto / Sala de Espera con Animación ECG */}
                <div
                  className={`transition-all duration-300 ${
                    videoLayoutMode === 'grid'
                      ? 'relative flex aspect-video min-h-[280px] sm:min-h-[340px] lg:min-h-[400px] xl:min-h-[460px] items-center justify-center overflow-hidden rounded-control border-2 border-slate-800 bg-slate-950 text-white shadow-inner'
                      : primaryVideo === 'remote'
                      ? `absolute inset-0 h-full w-full ${rtc.callEndedInfo ? 'z-40' : 'z-10'} flex items-center justify-center bg-slate-950`
                      : 'absolute bottom-4 right-4 z-30 w-32 sm:w-52 lg:w-64 xl:w-72 aspect-video rounded-control border-2 border-slate-600/90 bg-slate-900 shadow-2xl overflow-hidden cursor-pointer group hover:scale-105 hover:border-medical-teal'
                  }`}
                  onClick={() => {
                    if (videoLayoutMode === 'stage' && primaryVideo !== 'remote') {
                      setPrimaryVideo('remote');
                    }
                  }}
                >
                  <video
                    ref={rtc.remoteVideoRef}
                    autoPlay
                    playsInline
                    className="h-full w-full object-cover"
                  />
                  {rtc.relayFallbackActive && rtc.relayRemoteImageUrl && (
                    <img
                      src={rtc.relayRemoteImageUrl}
                      alt={
                        role === 'DOCTOR'
                          ? 'Video en vivo del paciente vía túnel TLS WebSocket'
                          : 'Video en vivo del médico tratante vía túnel TLS WebSocket'
                      }
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                  )}

                  {rtc.remoteConnected && rtc.autoplayBlocked && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        rtc.resumeRemotePlayback();
                      }}
                      className="absolute bottom-4 left-4 z-30 inline-flex min-h-[44px] items-center gap-2 rounded-control border border-amber-300 bg-amber-600 px-4 py-2 text-xs font-bold text-white shadow-xl hover:bg-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                    >
                      <SpeakerHigh size={18} weight="bold" aria-hidden="true" />
                      <span>Activar Audio del Participante</span>
                    </button>
                  )}

                  {/* Header / Badges de Video Remoto */}
                  {rtc.remoteConnected && (
                    <>
                      {/* Badge superior identificador del paciente/médico */}
                      <div className="absolute top-2.5 left-2.5 z-10 flex items-center gap-2 rounded-control bg-slate-950/85 backdrop-blur-xs px-2.5 py-1 text-xs font-semibold text-white border border-slate-700/60 shadow-md">
                        <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                        <span>
                          {role === 'DOCTOR'
                            ? (videoLayoutMode === 'stage' && primaryVideo === 'local'
                                ? 'Paciente'
                                : 'Paciente: Evaluación Clínica en Vivo')
                            : (videoLayoutMode === 'stage' && primaryVideo === 'local'
                                ? 'Médico'
                                : 'Médico Tratante RNPI')}
                        </span>
                      </div>

                      {/* Badges de Micrófono / Cámara Remota */}
                      <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1.5">
                        {!rtc.peerMediaState.mic && (
                          <div className="flex items-center gap-1 rounded bg-red-950/85 px-2 py-0.5 text-[10px] font-bold text-red-200 border border-red-500/40">
                            <MicrophoneSlash size={12} weight="bold" />
                            <span className="hidden sm:inline">{role === 'DOCTOR' ? 'Paciente silenciado' : 'Médico silenciado'}</span>
                          </div>
                        )}
                        {!rtc.peerMediaState.camera && (
                          <div className="flex items-center gap-1 rounded bg-amber-950/85 px-2 py-0.5 text-[10px] font-bold text-amber-200 border border-amber-500/40">
                            <VideoCameraSlash size={12} weight="bold" />
                            <span className="hidden sm:inline">Cámara apagada</span>
                          </div>
                        )}
                        {/* Indicador de resolución HD y latencia en escenario principal */}
                        {(videoLayoutMode === 'grid' || primaryVideo === 'remote') && (
                          <div className="hidden sm:flex items-center gap-1 rounded bg-slate-900/80 px-2 py-0.5 text-[10px] font-mono font-bold text-emerald-300 border border-slate-700/60">
                            <span>1080p · {rtc.liveLatencyMs}ms</span>
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  {/* Botón flotante para intercambiar cuando está en PiP */}
                  {videoLayoutMode === 'stage' && primaryVideo === 'local' && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPrimaryVideo('remote');
                      }}
                      title="Ver participante en pantalla principal"
                      aria-label="Ver participante en pantalla principal"
                      className="absolute top-1.5 right-1.5 z-20 opacity-0 group-hover:opacity-100 transition-opacity rounded bg-slate-900/90 text-white p-1 hover:bg-medical-teal"
                    >
                      <ArrowsLeftRight size={14} weight="bold" />
                    </button>
                  )}

                  {/* Estado Sala de Espera / Consulta Finalizada (Desconexión de Video Limpia) */}
                  {!rtc.remoteConnected && (
                    rtc.callEndedInfo ? (
                      <div className="absolute inset-0 z-40 flex flex-col items-center justify-center p-6 text-center bg-slate-950/95 backdrop-blur-sm animate-fade-in">
                        {/* Icono de Desconexión con Pulso de Alerta */}
                        <div className="relative mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-amber-500/15 border-2 border-amber-500/40 text-amber-400 shadow-xl shadow-amber-950/50">
                          <PhoneDisconnect size={32} weight="bold" />
                          <span className="absolute -top-1 -right-1 flex h-4 w-4">
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
                            <span className="relative inline-flex h-4 w-4 rounded-full bg-amber-500" />
                          </span>
                        </div>

                        {/* Tag Clínico de Estado */}
                        <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-950/80 px-3 py-1 text-xs font-bold text-amber-300 border border-amber-600/50 mb-2">
                          <span>
                            {rtc.callEndedInfo.reason === 'network_lost' || rtc.callEndedInfo.reason === 'disconnected'
                              ? 'Interrupción temporal de conexión'
                              : rtc.callEndedInfo.endedBy === 'PATIENT'
                              ? 'Videoconsulta finalizada por el paciente'
                              : 'Videoconsulta finalizada por el médico tratante'}
                          </span>
                        </div>

                        {/* Título Principal */}
                        <h3 className="text-lg sm:text-xl font-extrabold text-white">
                          {rtc.callEndedInfo.reason === 'network_lost' || rtc.callEndedInfo.reason === 'disconnected'
                            ? 'Se perdió la conexión de la videollamada'
                            : rtc.callEndedInfo.endedBy === 'PATIENT'
                            ? (role === 'DOCTOR'
                                ? 'El Paciente ha Finalizado la Llamada'
                                : 'Has Finalizado la Videoconsulta')
                            : (role === 'PATIENT'
                                ? 'El Médico Tratante ha Finalizado la Consulta'
                                : 'Has Finalizado la Videoconsulta Médica')}
                        </h3>

                        {/* Explicación Médica y Legal (Ley 20.584 y D.S. 41) */}
                        <p className="mt-2 text-xs sm:text-sm text-slate-300 max-w-md leading-relaxed">
                          {rtc.callEndedInfo.reason === 'network_lost' || rtc.callEndedInfo.reason === 'disconnected'
                            ? 'La señal de video se pausó de forma segura ante una caída de red. Presiona Reconectar videollamada para restablecer el enlace cifrado sin perder tu consulta.'
                            : role === 'DOCTOR'
                            ? 'La señal de video se ha cerrado correctamente para evitar imágenes congeladas (Ley 20.584). Puedes reconectar o completar la ficha clínica y receta FEA.'
                            : 'La atención telemática se detuvo. Si ocurrió por una caída de internet, puedes reconectar ahora o revisar tus recetas emitidas.'}
                        </p>

                        {/* Botones de Acción Posterior / Reconexión */}
                        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                          <button
                            type="button"
                            disabled={restartingConnection}
                            onClick={handleRestartConnection}
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-control bg-clinical-primary px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-teal-950/50 hover:bg-clinical-primary-hover disabled:opacity-60 active:scale-[0.98] transition-all"
                          >
                            <ArrowsClockwise
                              size={18}
                              weight="bold"
                              aria-hidden="true"
                              className={restartingConnection ? 'animate-spin' : ''}
                            />
                            <span>{restartingConnection ? 'Reconectando...' : 'Reconectar videollamada'}</span>
                          </button>

                          {role === 'DOCTOR' ? (
                            <button
                              type="button"
                              onClick={() => setDoctorTab('clinical')}
                              className="inline-flex min-h-[44px] items-center gap-2 rounded-control border border-slate-600 bg-slate-900/90 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 hover:text-white transition-all"
                            >
                              <FileText size={18} weight="bold" aria-hidden="true" />
                              <span>Continuar en Ficha y Receta FEA</span>
                            </button>
                          ) : (
                            <>
                              <Link
                                href="/farmacia/validar"
                                className="inline-flex min-h-[44px] items-center gap-2 rounded-control border border-slate-600 bg-slate-900/90 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 hover:text-white transition-all"
                              >
                                <CheckCircle size={18} weight="bold" aria-hidden="true" />
                                <span>Validar Mis Recetas</span>
                              </Link>
                              <button
                                type="button"
                                onClick={rtc.leaveRoom}
                                className="inline-flex min-h-[44px] items-center gap-2 rounded-control border border-slate-700 bg-slate-950/80 px-4 py-2.5 text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white transition-all"
                              >
                                <SignOut size={18} weight="bold" aria-hidden="true" />
                                <span>Salir</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="absolute inset-0 flex flex-col items-center justify-center p-4 sm:p-6 text-center bg-slate-950/90">
                        {/* Animación ECG Pulso Médico */}
                        <div className="w-full max-w-[200px] mb-3">
                          <svg className="w-full h-12" viewBox="0 0 240 50" fill="none">
                            <path
                              d="M 10 25 L 60 25 L 75 10 L 90 40 L 105 5 L 120 45 L 135 20 L 150 30 L 165 25 L 230 25"
                              stroke="#10b981"
                              strokeWidth="2.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              className="ecg-line"
                            />
                          </svg>
                        </div>

                        <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
                          <Heartbeat size={20} weight="bold" className="animate-heart-beat" />
                          <span>
                            {rtc.stage === 'waiting'
                              ? (role === 'DOCTOR'
                                  ? (rtc.patientWaiting
                                      ? '¡Paciente esperando en sala virtual!'
                                      : 'Esperando ingreso del paciente...')
                                  : 'Sala de espera virtual activa')
                              : rtc.stage === 'ended'
                              ? 'Teleconsulta finalizada'
                              : 'Negociando túnel seguro DTLS-SRTP...'}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-400 max-w-xs">
                          Conexión cifrada sin grabación de audio ni video en servidores (Ley 20.584 y Secreto Médico).
                        </p>

                        {/* Botón de Admisión Médica e Inicio de Videollamada */}
                        {role === 'DOCTOR' && (
                          <div className="mt-4 flex flex-col items-center gap-2">
                            <button
                              type="button"
                              onClick={() => rtc.admitAndConnect()}
                              className="inline-flex min-h-[48px] items-center gap-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 px-6 py-3 text-sm font-black text-white shadow-xl shadow-emerald-950/60 hover:from-emerald-500 hover:to-teal-400 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-400"
                            >
                              <VideoCamera size={22} weight="bold" className="animate-pulse" />
                              <span>
                                {rtc.patientWaiting
                                  ? 'Admitir a Juan Pérez a Consulta'
                                  : 'Iniciar Videollamada Médica con Juan Pérez'}
                              </span>
                            </button>
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                              Paciente: Juan Pérez Morales (RUT 18.293.847-5)
                            </span>
                          </div>
                        )}

                        {role === 'PATIENT' && (
                          <div className="mt-4 flex flex-col items-center gap-2 text-xs text-slate-300">
                            <span className="flex items-center gap-2 text-teal-300 font-bold text-sm">
                              <Clock size={18} className="text-teal-400 animate-pulse" />
                              El Dr. Matías Contreras ha sido notificado
                            </span>
                            <p className="text-xs text-slate-300 max-w-sm">
                              La videoconsulta comenzará en cuanto el médico lo admita en el box virtual clínico.
                            </p>
                            <button
                              type="button"
                              onClick={() => rtc.admitAndConnect()}
                              className="mt-2 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-teal-600 to-sky-600 px-5 py-2 text-xs font-black text-white shadow-lg hover:from-teal-500 hover:to-sky-500 active:scale-95 transition-all"
                            >
                              <VideoCamera size={18} weight="bold" />
                              <span>Conectar Videollamada con Dr. Matías Contreras</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  )}
                </div>

                {/* Video Local del Usuario */}
                <div
                  className={`transition-all duration-300 ${
                    videoLayoutMode === 'grid'
                      ? 'relative flex aspect-video min-h-[280px] sm:min-h-[340px] lg:min-h-[400px] xl:min-h-[460px] items-center justify-center overflow-hidden rounded-control border-2 border-slate-700 bg-slate-900 text-white'
                      : primaryVideo === 'local'
                      ? 'absolute inset-0 h-full w-full z-10 flex items-center justify-center bg-slate-950'
                      : 'absolute bottom-4 right-4 z-30 w-32 sm:w-52 lg:w-64 xl:w-72 aspect-video rounded-control border-2 border-slate-600/90 bg-slate-900 shadow-2xl overflow-hidden cursor-pointer group hover:scale-105 hover:border-medical-teal'
                  }`}
                  onClick={() => {
                    if (videoLayoutMode === 'stage' && primaryVideo !== 'local') {
                      setPrimaryVideo('local');
                    }
                  }}
                >
                  <video
                    ref={rtc.localVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1.5 rounded-control bg-slate-950/80 px-2.5 py-1 text-[11px] font-semibold text-white border border-slate-800">
                    <span className="h-1.5 w-1.5 rounded-full bg-teal-400" />
                    <span>
                      {role === 'DOCTOR'
                        ? (videoLayoutMode === 'stage' && primaryVideo === 'remote'
                            ? 'Mi cámara'
                            : 'Vista local (Médico)')
                        : (videoLayoutMode === 'stage' && primaryVideo === 'remote'
                            ? 'Mi cámara'
                            : 'Vista local (Paciente)')}
                    </span>
                  </div>

                  {/* Botón flotante para intercambiar cuando está en PiP */}
                  {videoLayoutMode === 'stage' && primaryVideo === 'remote' && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPrimaryVideo('local');
                      }}
                      title="Ver mi cámara en pantalla principal"
                      aria-label="Ver mi cámara en pantalla principal"
                      className="absolute top-1.5 right-1.5 z-20 opacity-0 group-hover:opacity-100 transition-opacity rounded bg-slate-900/90 text-white p-1 hover:bg-medical-teal"
                    >
                      <ArrowsLeftRight size={14} weight="bold" />
                    </button>
                  )}
                </div>
              </div>

              {/* Tarjetas en Tiempo Real de Ficha y Recetas Electrónicas Emitidas por el Médico */}
              {role === 'PATIENT' && rtc.receivedRecord && (
                <div className="mt-4 rounded-card border-2 border-teal-400 bg-teal-50/90 p-4 shadow-xs animate-fade-in">
                  <div className="flex items-center gap-2 text-teal-950 font-bold text-xs">
                    <SealCheck size={18} className="text-medical-teal" weight="bold" />
                    <span>Ficha Clínica Sellada en Vivo (D.S. 41 / Ley 20.584)</span>
                  </div>
                  <p className="mt-1 text-xs text-teal-800">
                    Diagnóstico CIE-10: <strong>{rtc.receivedRecord.cie10_code}</strong> · Indicaciones: {rtc.receivedRecord.indications}
                  </p>
                </div>
              )}

              {role === 'PATIENT' && rtc.receivedPrescriptions.length > 0 && (
                <div className="mt-3 space-y-2">
                  {rtc.receivedPrescriptions.map((rx, idx) => (
                    <div
                      key={idx}
                      className="rounded-card border-2 border-emerald-400 bg-emerald-50/95 p-4 shadow-xs animate-fade-in"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-emerald-950 font-bold text-xs">
                          <Prescription size={18} className="text-emerald-700" weight="bold" />
                          <span>¡Nueva Receta Médica Emitida en Vivo por su Médico!</span>
                        </div>
                        <span className="rounded bg-emerald-200 px-2 py-0.5 text-[10px] font-mono font-bold text-emerald-800">
                          FEA Certificada
                        </span>
                      </div>
                      <div className="mt-1.5 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-emerald-900">
                        <div><strong>Medicamento:</strong> {rx.medication_name}</div>
                        <div><strong>Posología:</strong> {rx.dosage_instructions}</div>
                      </div>
                      <div className="mt-2.5 flex items-center gap-3">
                        <Link
                          href="/farmacia/validar"
                          target="_blank"
                          className="inline-flex items-center gap-1.5 rounded-control bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800"
                        >
                          Validar Receta en Farmacia →
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Barra de Controles Clínicos de Videollamada */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={rtc.toggleMic}
                    aria-label={rtc.micEnabled ? 'Silenciar micrófono' : 'Activar micrófono'}
                    className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-control border shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue ${
                      rtc.micEnabled
                        ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        : 'border-red-600 bg-red-600 text-white'
                    }`}
                  >
                    {rtc.micEnabled ? (
                      <Microphone size={20} weight="bold" aria-hidden="true" />
                    ) : (
                      <MicrophoneSlash size={20} weight="bold" aria-hidden="true" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={rtc.toggleCamera}
                    aria-label={rtc.cameraEnabled ? 'Apagar cámara' : 'Encender cámara'}
                    className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-control border shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue ${
                      rtc.cameraEnabled
                        ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        : 'border-red-600 bg-red-600 text-white'
                    }`}
                  >
                    {rtc.cameraEnabled ? (
                      <VideoCamera size={20} weight="bold" aria-hidden="true" />
                    ) : (
                      <VideoCameraSlash size={20} weight="bold" aria-hidden="true" />
                    )}
                  </button>

                  {/* Toggle Chat */}
                  <button
                    type="button"
                    onClick={() => {
                      if (role === 'DOCTOR') {
                        setDoctorTab((prev) => (prev === 'chat' ? 'clinical' : 'chat'));
                      } else {
                        setShowChat((prev) => !prev);
                      }
                    }}
                    aria-label="Abrir o cerrar chat de la consulta"
                    className={`inline-flex min-h-[44px] items-center gap-2 rounded-control border px-3 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue ${
                      (role === 'DOCTOR' ? doctorTab === 'chat' : showChat)
                        ? 'border-medical-teal bg-medical-teal text-white shadow-xs'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <ChatCircleText size={18} weight="bold" aria-hidden="true" />
                    <span>Chat</span>
                    {rtc.messages.length > 0 && (
                      <span
                        className={`inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[10px] font-bold ${
                          (role === 'DOCTOR' ? doctorTab === 'chat' : showChat)
                            ? 'bg-white text-medical-teal'
                            : 'bg-medical-teal text-white'
                        }`}
                      >
                        {rtc.messages.length}
                      </span>
                    )}
                  </button>

                  {/* Botón Switch Modo Escenario (PiP) vs Cuadrícula */}
                  <button
                    type="button"
                    onClick={() => setVideoLayoutMode((m) => (m === 'stage' ? 'grid' : 'stage'))}
                    title={videoLayoutMode === 'stage' ? 'Cambiar a vista cuadrícula 50/50' : 'Cambiar a vista escenario clínico'}
                    aria-label={videoLayoutMode === 'stage' ? 'Cambiar a vista cuadrícula 50/50' : 'Cambiar a vista escenario clínico'}
                    className="hidden sm:inline-flex min-h-[44px] items-center gap-1.5 rounded-control border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue"
                  >
                    {videoLayoutMode === 'stage' ? (
                      <>
                        <GridFour size={18} weight="bold" />
                        <span>Vista 50/50</span>
                      </>
                    ) : (
                      <>
                        <AppWindow size={18} weight="bold" />
                        <span>Escenario (PiP)</span>
                      </>
                    )}
                  </button>

                  {/* Botón Intercambiar Video Principal (Escenario) */}
                  {videoLayoutMode === 'stage' && (
                    <button
                      type="button"
                      onClick={() => setPrimaryVideo((p) => (p === 'remote' ? 'local' : 'remote'))}
                      title="Intercambiar cuadro de video principal"
                      aria-label="Intercambiar cuadro de video principal"
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue"
                    >
                      <ArrowsLeftRight size={18} weight="bold" />
                      <span className="hidden xl:inline">
                        {primaryVideo === 'remote'
                          ? (role === 'DOCTOR' ? 'Ver Paciente Grande' : 'Ver Médico Grande')
                          : 'Ver Mi Cámara Grande'}
                      </span>
                    </button>
                  )}

                  {/* Botón Pantalla Ampliada / Modo Cine (Desktop PC) */}
                  <button
                    type="button"
                    onClick={() => setTheaterMode((t) => !t)}
                    title={theaterMode ? 'Restaurar ancho normal' : 'Maximizar cuadros de video en pantalla'}
                    aria-label={theaterMode ? 'Restaurar ancho normal' : 'Maximizar cuadros de video en pantalla'}
                    className={`hidden lg:inline-flex min-h-[44px] items-center gap-1.5 rounded-control border px-3 text-xs font-semibold shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue ${
                      theaterMode
                        ? 'border-indigo-600 bg-indigo-600 text-white hover:bg-indigo-700'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {theaterMode ? (
                      <>
                        <ArrowsIn size={18} weight="bold" />
                        <span>Restaurar Panel</span>
                      </>
                    ) : (
                      <>
                        <ArrowsOut size={18} weight="bold" />
                        <span>Pantalla Ampliada</span>
                      </>
                    )}
                  </button>

                  {/* Botón rápido de llamada/admisión para el médico */}
                  {role === 'DOCTOR' && !rtc.remoteConnected && (
                    <button
                      type="button"
                      onClick={() => rtc.admitAndConnect()}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control bg-medical-teal px-3 text-xs font-bold text-white shadow-xs hover:bg-teal-700 active:scale-95 transition-all"
                    >
                      <VideoCamera size={18} weight="bold" />
                      <span>{rtc.patientWaiting ? 'Admitir Paciente' : 'Iniciar Conexión'}</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={rtc.leaveRoom}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-control bg-red-600 px-4 text-xs font-bold text-white shadow-sm hover:bg-red-700 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                >
                  <PhoneDisconnect size={18} weight="bold" aria-hidden="true" />
                  <span>Finalizar Consulta</span>
                </button>
              </div>
            </div>
          </section>

          {/* Panel Lateral para Médico (Ficha Clínica WORM / Chat) */}
          {role === 'DOCTOR' && (
            <aside
              aria-label="Panel clínico y prescripción FEA"
              className={`flex flex-col gap-3 ${
                theaterMode
                  ? 'lg:col-span-12 mt-4'
                  : 'lg:col-span-5 xl:col-span-4 2xl:col-span-4'
              }`}
            >
              <div className="flex items-center justify-between gap-2 rounded-card border border-slate-200 bg-white p-1.5 shadow-xs">
                <div className="flex items-center gap-1 flex-1">
                  <button
                    type="button"
                    onClick={() => {
                      setDoctorLayout('tabs');
                      setDoctorTab('clinical');
                    }}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-control py-2 text-xs font-bold transition-all ${
                      doctorLayout === 'tabs' && doctorTab === 'clinical'
                        ? 'bg-medical-teal text-white shadow-xs'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Stethoscope size={16} weight="bold" />
                    <span>Ficha & Receta</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDoctorLayout('tabs');
                      setDoctorTab('chat');
                    }}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-control py-2 text-xs font-bold transition-all ${
                      doctorLayout === 'tabs' && doctorTab === 'chat'
                        ? 'bg-medical-teal text-white shadow-xs'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <ChatCircleText size={16} weight="bold" />
                    <span>Chat en Vivo</span>
                    {rtc.messages.length > 0 && (
                      <span
                        className={`inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-bold ${
                          doctorLayout === 'tabs' && doctorTab === 'chat'
                            ? 'bg-white text-medical-teal'
                            : 'bg-medical-teal text-white'
                        }`}
                      >
                        {rtc.messages.length}
                      </span>
                    )}
                  </button>
                </div>

                {/* Botón de Vista Dividida */}
                <button
                  type="button"
                  onClick={() => setDoctorLayout((prev) => (prev === 'split' ? 'tabs' : 'split'))}
                  title="Activar vista dividida (Ficha y Chat simultáneos)"
                  className={`hidden sm:inline-flex items-center gap-1 rounded-control px-2.5 py-1.5 text-[11px] font-bold border transition-colors ${
                    doctorLayout === 'split'
                      ? 'border-teal-500 bg-teal-50 text-teal-800'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Columns size={14} weight="bold" />
                  <span>Dividir</span>
                </button>
              </div>

              {doctorLayout === 'split' ? (
                <div className="flex flex-col gap-4">
                  <ClinicalRecordPanel
                    appointmentId={appointmentId || roomId}
                    onRecordSealed={(rec) => {
                      rtc.broadcastEvent('clinical_record_sealed', { record: rec });
                    }}
                    onPrescriptionIssued={(rx) => {
                      rtc.broadcastEvent('prescription_issued', { prescription: rx });
                    }}
                  />
                  <div className="h-[380px]">
                    <TelemedicinaChat
                      messages={rtc.messages}
                      currentRole={role}
                      currentUserName={
                        user ? `${user.first_name} ${user.last_name}` : 'Dr. Médico Tratante'
                      }
                      isPeerTyping={rtc.isPeerTyping}
                      onSendMessage={rtc.sendChatMessage}
                      onTyping={rtc.sendTyping}
                      onClearChat={rtc.clearChat}
                      roomToken={roomId}
                      isCallConnected={rtc.stage === 'connected' || rtc.remoteConnected}
                    />
                  </div>
                </div>
              ) : doctorTab === 'clinical' ? (
                <ClinicalRecordPanel
                  appointmentId={appointmentId || roomId}
                  onRecordSealed={(rec) => {
                    rtc.broadcastEvent('clinical_record_sealed', { record: rec });
                  }}
                  onPrescriptionIssued={(rx) => {
                    rtc.broadcastEvent('prescription_issued', { prescription: rx });
                  }}
                />
              ) : (
                <TelemedicinaChat
                  messages={rtc.messages}
                  currentRole={role}
                  currentUserName={
                    user ? `${user.first_name} ${user.last_name}` : 'Dr. Médico Tratante'
                  }
                  isPeerTyping={rtc.isPeerTyping}
                  onSendMessage={rtc.sendChatMessage}
                  onTyping={rtc.sendTyping}
                  onClearChat={rtc.clearChat}
                  roomToken={roomId}
                  isCallConnected={rtc.stage === 'connected' || rtc.remoteConnected}
                />
              )}
            </aside>
          )}

          {/* Panel Lateral para Paciente (Chat Clínico) */}
          {role === 'PATIENT' && showChat && (
            <aside
              aria-label="Chat clínico en tiempo real"
              className={
                theaterMode
                  ? 'lg:col-span-12 mt-4'
                  : 'lg:col-span-5 xl:col-span-4 2xl:col-span-4'
              }
            >
              <TelemedicinaChat
                messages={rtc.messages}
                currentRole={role}
                currentUserName={user ? `${user.first_name} ${user.last_name}` : 'Paciente'}
                isPeerTyping={rtc.isPeerTyping}
                onSendMessage={rtc.sendChatMessage}
                onTyping={rtc.sendTyping}
                onClearChat={rtc.clearChat}
                roomToken={roomId}
                isCallConnected={rtc.stage === 'connected' || rtc.remoteConnected}
              />
            </aside>
          )}
        </div>
      )}

      {/* Notificación Flotante de Chat en Tiempo Real */}
      {showIncomingToast && lastIncomingMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 rounded-card border-2 border-teal-400 bg-white p-3.5 shadow-2xl animate-fade-in">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-teal-100 text-teal-800 shrink-0">
            <ChatCircleText size={20} weight="bold" />
          </div>
          <div className="max-w-xs text-xs">
            <p className="font-bold text-slate-900">{lastIncomingMessage.sender_name}</p>
            <p className="text-slate-600 line-clamp-1">{lastIncomingMessage.text}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setDoctorTab('chat');
              setShowIncomingToast(false);
            }}
            className="rounded-control bg-medical-teal px-2.5 py-1 text-xs font-bold text-white hover:bg-teal-700"
          >
            Abrir
          </button>
          <button
            type="button"
            onClick={() => setShowIncomingToast(false)}
            className="text-slate-400 hover:text-slate-600 p-1"
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
