'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type RoomStage = 'waiting' | 'connecting' | 'connected' | 'ended';
export type ParticipantRole = 'PATIENT' | 'DOCTOR';
export type LocalMediaMode = 'camera-mic' | 'mic-only' | 'camera-only' | 'synthetic' | 'pending';

export interface ChatMessage {
  id: string;
  sender_id: string;
  sender_name: string;
  role: ParticipantRole;
  text: string;
  timestamp: string;
}

export interface PeerMediaState {
  mic: boolean;
  camera: boolean;
}

export interface CallEndedInfo {
  endedBy: ParticipantRole;
  senderName?: string;
  reason: 'user_hung_up' | 'disconnected' | 'network_lost';
  timestamp: string;
}

export interface WebRTCState {
  stage: RoomStage;
  micEnabled: boolean;
  cameraEnabled: boolean;
  encryptionCipher: string;
  signalingStatus: 'idle' | 'connected' | 'fallback-demo' | 'closed';
  iceConnectionState: string;
  remoteConnected: boolean;
  patientWaiting: boolean;
  isPeerTyping: boolean;
  peerMediaState: PeerMediaState;
  liveLatencyMs: number;
  receivedPrescriptions: any[];
  receivedRecord: any | null;
  errorMessage: string | null;
  messages: ChatMessage[];
  callEndedInfo: CallEndedInfo | null;
  mediaMode: LocalMediaMode;
  autoplayBlocked: boolean;
  iceError: string | null;
  peerPresent: boolean;
  relayFallbackActive: boolean;
  relayRemoteImageUrl: string | null;
  lanDirectActive: boolean;
  lanPeerIp: string | null;
  localVideoRef: React.RefObject<HTMLVideoElement>;
  remoteVideoRef: React.RefObject<HTMLVideoElement>;
  joinWaitingRoom: () => Promise<void>;
  admitAndConnect: () => Promise<void>;
  toggleMic: () => void;
  toggleCamera: () => void;
  leaveRoom: () => void;
  resetCallEnded: () => void;
  sendChatMessage: (text: string, senderName?: string) => void;
  sendTyping: (isTyping: boolean) => void;
  broadcastEvent: (eventType: string, payload: any) => void;
  clearChat: () => void;
  resumeRemotePlayback: () => void;
  restartConnection: () => Promise<void>;
  attachStreams: () => void;
}

type CaptureCanvasElement = HTMLCanvasElement & {
  captureStream?: (frameRate?: number) => MediaStream;
};

function isPeerClosed(pc: RTCPeerConnection | null): boolean {
  if (!pc) return true;
  return (pc.signalingState as string) === 'closed' || (pc.connectionState as string) === 'closed';
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DEFAULT_STUN_URLS = [
  'stun:stun.l.google.com:19302',
  'stun:stun.cloudflare.com:3478',
];

export function isPrivateIp(ip: string | null | undefined): boolean {
  if (!ip) return false;
  const trimmed = ip.trim();
  return (
    trimmed === '127.0.0.1' ||
    trimmed === '::1' ||
    trimmed === 'localhost' ||
    trimmed.startsWith('192.168.') ||
    trimmed.startsWith('10.') ||
    /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(trimmed) ||
    trimmed.startsWith('169.254.')
  );
}

export function detectHostnameLanIp(): string | null {
  if (typeof window === 'undefined') return null;
  const host = window.location.hostname;
  if (isPrivateIp(host)) {
    return host;
  }
  return null;
}

function isUnreachablePlaceholder(url: string): boolean {
  if (!url) return true;
  const lower = url.toLowerCase();
  return (
    lower.includes('turn.medicapp.iachi.cl') ||
    lower.includes('coturn.medicapp.cl') ||
    lower.includes('example.com')
  );
}

function createPeerId(role: ParticipantRole): string {
  return `peer-${role.toLowerCase()}-${Math.random().toString(36).slice(2, 9)}`;
}

function getWsBase(): string {
  if (typeof window !== 'undefined') {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}`;
  }
  return process.env.NEXT_PUBLIC_WS_URL?.replace(/\/$/, '') || 'ws://localhost:3000';
}

function getStoredSessionToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem('medicapp_auth_session_v1');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.token && (!parsed.expires_at || Date.now() < parsed.expires_at)) {
      return String(parsed.token);
    }
  } catch {
    // Ignore malformed session storage
  }
  return null;
}

function buildIceServers(): RTCIceServer[] {
  const stunUrls = [...DEFAULT_STUN_URLS];
  if (
    process.env.NEXT_PUBLIC_STUN_URL &&
    !isUnreachablePlaceholder(process.env.NEXT_PUBLIC_STUN_URL) &&
    !stunUrls.includes(process.env.NEXT_PUBLIC_STUN_URL)
  ) {
    stunUrls.unshift(process.env.NEXT_PUBLIC_STUN_URL);
  }

  const servers: RTCIceServer[] = [{ urls: stunUrls }];

  if (process.env.NEXT_PUBLIC_TURN_URL) {
    const turnUrls = process.env.NEXT_PUBLIC_TURN_URL.split(',')
      .map((u) => u.trim())
      .filter((u) => Boolean(u) && !isUnreachablePlaceholder(u));
    if (turnUrls.length > 0) {
      servers.push({
        urls: turnUrls.length === 1 ? turnUrls[0] : turnUrls,
        username: process.env.NEXT_PUBLIC_TURN_USERNAME || undefined,
        credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL || undefined,
      });
    }
  }

  if (process.env.NEXT_PUBLIC_ICE_SERVERS) {
    try {
      const parsed = JSON.parse(process.env.NEXT_PUBLIC_ICE_SERVERS);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && item.urls) {
            const rawUrls = Array.isArray(item.urls) ? item.urls : [item.urls];
            const cleanUrls = rawUrls.filter((u: string) => !isUnreachablePlaceholder(u));
            if (cleanUrls.length > 0) {
              servers.push({
                ...item,
                urls: cleanUrls.length === 1 ? cleanUrls[0] : cleanUrls,
              });
            }
          }
        }
      }
    } catch {
      // Ignore invalid NEXT_PUBLIC_ICE_SERVERS JSON
    }
  }

  return servers;
}

function formatClockTenths(date: Date): string {
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const tenths = Math.floor(date.getMilliseconds() / 100);
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}.${tenths}`;
}

function downsampleTo16k(input: Float32Array, sourceRate: number): Int16Array {
  const targetRate = 16000;
  if (sourceRate <= targetRate) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i += 1) {
      const s = Math.max(-1, Math.min(1, input[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }
  const ratio = sourceRate / targetRate;
  const newLength = Math.max(1, Math.floor(input.length / ratio));
  const out = new Int16Array(newLength);
  for (let i = 0; i < newLength; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j += 1) {
      sum += input[j];
      count += 1;
    }
    const avg = count > 0 ? sum / count : 0;
    const clamped = Math.max(-1, Math.min(1, avg));
    out[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  return out;
}

function encodeInt16ToBase64(samples: Int16Array): string {
  const bytes = new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function decodeBase64ToFloat32(b64: string): Float32Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i += 1) {
    float32[i] = int16[i] / 0x8000;
  }
  return float32;
}

export function useWebRTC(
  roomToken: string,
  role: ParticipantRole,
  appointmentId?: string
): WebRTCState {
  const [stage, setStage] = useState<RoomStage>('waiting');
  const [micEnabled, setMicEnabled] = useState<boolean>(true);
  const [cameraEnabled, setCameraEnabled] = useState<boolean>(true);
  const [signalingStatus, setSignalingStatus] = useState<
    'idle' | 'connected' | 'fallback-demo' | 'closed'
  >('idle');
  const [iceConnectionState, setIceConnectionState] = useState<string>('new');
  const [remoteConnected, setRemoteConnected] = useState<boolean>(false);
  const [patientWaiting, setPatientWaiting] = useState<boolean>(false);
  const [isPeerTyping, setIsPeerTyping] = useState<boolean>(false);
  const [peerMediaState, setPeerMediaState] = useState<PeerMediaState>({ mic: true, camera: true });
  const [liveLatencyMs, setLiveLatencyMs] = useState<number>(24);
  const [receivedPrescriptions, setReceivedPrescriptions] = useState<any[]>([]);
  const [receivedRecord, setReceivedRecord] = useState<any | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [callEndedInfo, setCallEndedInfo] = useState<CallEndedInfo | null>(null);
  const [mediaMode, setMediaMode] = useState<LocalMediaMode>('pending');
  const [autoplayBlocked, setAutoplayBlocked] = useState<boolean>(false);
  const [iceError, setIceError] = useState<string | null>(null);
  const [peerPresent, setPeerPresent] = useState<boolean>(false);
  const [relayFallbackActive, setRelayFallbackActive] = useState<boolean>(false);
  const [relayRemoteImageUrl, setRelayRemoteImageUrl] = useState<string | null>(null);
  const [lanDirectActive, setLanDirectActive] = useState<boolean>(false);
  const [lanPeerIp, setLanPeerIp] = useState<string | null>(null);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const p2pRemoteStreamRef = useRef<MediaStream | null>(null);
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const pendingIceCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const myLanIpRef = useRef<string | null>(detectHostnameLanIp());
  const peerLanIpRef = useRef<string | null>(null);
  const isLanModeRef = useRef<boolean>(false);

  // Timers & media resources
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const syntheticIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const iceRecoveryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const iceRestartFollowupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const p2pFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const patientOfferWaitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const silentAudioCtxRef = useRef<{ ctx: AudioContext; osc: OscillatorNode } | null>(null);

  // Encrypted TLS WebSocket Media Relay resources (fallback para CGNAT/4G sin TURN)
  const relayFallbackActiveRef = useRef<boolean>(false);
  const relayVideoTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const relayRemoteKeepaliveRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const relayLastFrameAtRef = useRef<number>(0);
  const relayCaptureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const relayRemoteCanvasRef = useRef<CaptureCanvasElement | null>(null);
  const relayRemoteStreamRef = useRef<MediaStream | null>(null);
  const relayAudioCaptureCtxRef = useRef<AudioContext | null>(null);
  const relayAudioProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const relayAudioPlayCtxRef = useRef<AudioContext | null>(null);
  const relayNextAudioTimeRef = useRef<number>(0);

  // Mutable state mirrors (prevents stale closures in ws.onmessage & RTCPeerConnection callbacks)
  const generationRef = useRef<number>(0);
  const peerIdRef = useRef<string>(createPeerId(role));
  const roleRef = useRef<ParticipantRole>(role);
  const roomTokenRef = useRef<string>(roomToken);
  const appointmentIdRef = useRef<string | undefined>(appointmentId);
  const stageRef = useRef<RoomStage>(stage);
  const remoteConnectedRef = useRef<boolean>(remoteConnected);
  const callEndedInfoRef = useRef<CallEndedInfo | null>(callEndedInfo);
  const signalingStatusRef = useRef<'idle' | 'connected' | 'fallback-demo' | 'closed'>(signalingStatus);
  const micEnabledRef = useRef<boolean>(micEnabled);
  const cameraEnabledRef = useRef<boolean>(cameraEnabled);
  const mediaModeRef = useRef<LocalMediaMode>(mediaMode);
  const peerPresentRef = useRef<boolean>(peerPresent);

  // Signaling & Perfect Negotiation state
  const wantsCallRef = useRef<boolean>(false);
  const wasConnectedRef = useRef<boolean>(false);
  const makingOfferRef = useRef<boolean>(false);
  const ignoreOfferRef = useRef<boolean>(false);
  const iceRestartAttemptedRef = useRef<boolean>(false);
  const iceServersRef = useRef<RTCIceServer[] | null>(null);
  const localMediaPromiseRef = useRef<Promise<MediaStream | null> | null>(null);
  const activeRemotePeerIdRef = useRef<string | null>(null);
  const lastOfferPeerIdRef = useRef<string | null>(null);
  const lastOfferAtRef = useRef<number>(0);
  const lastPresenceAckAtRef = useRef<number>(0);
  const lastRequestCallAtRef = useRef<number>(0);

  // Keep synchronous ref mirrors updated on render
  roleRef.current = role;
  roomTokenRef.current = roomToken;
  appointmentIdRef.current = appointmentId;
  stageRef.current = stage;
  remoteConnectedRef.current = remoteConnected;
  callEndedInfoRef.current = callEndedInfo;
  signalingStatusRef.current = signalingStatus;
  micEnabledRef.current = micEnabled;
  cameraEnabledRef.current = cameraEnabled;
  mediaModeRef.current = mediaMode;
  peerPresentRef.current = peerPresent;

  const clearIceTimers = useCallback(() => {
    if (iceRecoveryTimerRef.current) {
      clearTimeout(iceRecoveryTimerRef.current);
      iceRecoveryTimerRef.current = null;
    }
    if (iceRestartFollowupTimerRef.current) {
      clearTimeout(iceRestartFollowupTimerRef.current);
      iceRestartFollowupTimerRef.current = null;
    }
    if (p2pFallbackTimerRef.current) {
      clearTimeout(p2pFallbackTimerRef.current);
      p2pFallbackTimerRef.current = null;
    }
    if (patientOfferWaitTimerRef.current) {
      clearTimeout(patientOfferWaitTimerRef.current);
      patientOfferWaitTimerRef.current = null;
    }
  }, []);

  const stopSyntheticResources = useCallback(() => {
    if (syntheticIntervalRef.current) {
      clearInterval(syntheticIntervalRef.current);
      syntheticIntervalRef.current = null;
    }
    if (silentAudioCtxRef.current) {
      try {
        silentAudioCtxRef.current.osc.stop();
      } catch {
        // Ignore already stopped oscillator
      }
      try {
        void silentAudioCtxRef.current.ctx.close();
      } catch {
        // Ignore AudioContext close errors
      }
      silentAudioCtxRef.current = null;
    }
  }, []);

  const stopMediaRelay = useCallback(() => {
    relayFallbackActiveRef.current = false;
    setRelayFallbackActive(false);
    setRelayRemoteImageUrl(null);
    relayLastFrameAtRef.current = 0;

    if (relayVideoTimerRef.current) {
      clearInterval(relayVideoTimerRef.current);
      relayVideoTimerRef.current = null;
    }
    if (relayRemoteKeepaliveRef.current) {
      clearInterval(relayRemoteKeepaliveRef.current);
      relayRemoteKeepaliveRef.current = null;
    }
    if (relayAudioProcessorRef.current) {
      try {
        relayAudioProcessorRef.current.onaudioprocess = null;
        relayAudioProcessorRef.current.disconnect();
      } catch {
        // Ignore ScriptProcessor disconnect errors
      }
      relayAudioProcessorRef.current = null;
    }
    if (relayAudioCaptureCtxRef.current) {
      try {
        void relayAudioCaptureCtxRef.current.close();
      } catch {
        // Ignore AudioContext close errors
      }
      relayAudioCaptureCtxRef.current = null;
    }
    if (relayAudioPlayCtxRef.current) {
      try {
        void relayAudioPlayCtxRef.current.close();
      } catch {
        // Ignore AudioContext close errors
      }
      relayAudioPlayCtxRef.current = null;
    }
    relayNextAudioTimeRef.current = 0;
    if (relayRemoteStreamRef.current) {
      relayRemoteStreamRef.current.getTracks().forEach((track) => track.stop());
      relayRemoteStreamRef.current = null;
    }
    relayRemoteCanvasRef.current = null;
    relayCaptureCanvasRef.current = null;
  }, []);

  const playRemoteVideo = useCallback(async (videoEl: HTMLVideoElement) => {
    try {
      videoEl.playsInline = true;
      await videoEl.play();
      if (!videoEl.muted) {
        setAutoplayBlocked(false);
      }
    } catch (err) {
      const errName = err instanceof DOMException ? err.name : '';
      if (errName === 'AbortError') {
        return;
      }
      if (errName === 'NotAllowedError') {
        // Retry muted so video renders immediately while exposing 1-click unmute UI
        videoEl.muted = true;
        setAutoplayBlocked(true);
        try {
          await videoEl.play();
        } catch {
          // Will re-attempt on next user gesture or resumeRemotePlayback
        }
      }
    }
  }, []);

  const attachStreams = useCallback(() => {
    const localVideo = localVideoRef.current;
    const localStream = localStreamRef.current;
    if (localVideo && localStream && localStream.active) {
      localVideo.muted = true;
      localVideo.playsInline = true;
      if (localVideo.srcObject !== localStream) {
        localVideo.srcObject = localStream;
      }
      if (localVideo.paused) {
        localVideo.play().catch(() => {});
      }
    }

    const remoteVideo = remoteVideoRef.current;
    const remoteStream = remoteStreamRef.current;
    if (remoteVideo && remoteStream) {
      remoteVideo.playsInline = true;
      if (remoteVideo.srcObject !== remoteStream) {
        remoteVideo.srcObject = remoteStream;
      }
      if (remoteVideo.paused) {
        void playRemoteVideo(remoteVideo);
      }
    }
  }, [playRemoteVideo]);

  const resumeRemotePlayback = useCallback(() => {
    if (relayAudioPlayCtxRef.current && relayAudioPlayCtxRef.current.state === 'suspended') {
      void relayAudioPlayCtxRef.current.resume().then(() => {
        setAutoplayBlocked(false);
      });
    }
    const remoteVideo = remoteVideoRef.current;
    if (!remoteVideo) return;
    remoteVideo.muted = false;
    remoteVideo.playsInline = true;
    remoteVideo
      .play()
      .then(() => {
        setAutoplayBlocked(false);
      })
      .catch((err) => {
        console.warn('No se pudo activar el audio remoto:', err);
      });
  }, []);

  const closePeerConnection = useCallback(() => {
    clearIceTimers();
    if (peerRef.current) {
      const pc = peerRef.current;
      pc.ontrack = null;
      pc.onicecandidate = null;
      pc.oniceconnectionstatechange = null;
      pc.onconnectionstatechange = null;
      try {
        pc.close();
      } catch {
        // Ignore close error
      }
      peerRef.current = null;
    }
    pendingIceCandidatesRef.current = [];
    makingOfferRef.current = false;
    ignoreOfferRef.current = false;
  }, [clearIceTimers]);

  const cleanup = useCallback(() => {
    generationRef.current += 1;
    localMediaPromiseRef.current = null;

    if (pingIntervalRef.current) {
      clearInterval(pingIntervalRef.current);
      pingIntervalRef.current = null;
    }
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    stopMediaRelay();
    stopSyntheticResources();

    if (wsRef.current) {
      const ws = wsRef.current;
      ws.onopen = null;
      ws.onmessage = null;
      ws.onerror = null;
      ws.onclose = null;
      try {
        ws.close();
      } catch {
        // Ignore WS close error
      }
      wsRef.current = null;
    }

    closePeerConnection();

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
    p2pRemoteStreamRef.current = null;
    remoteStreamRef.current = null;
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }

    wantsCallRef.current = false;
    wasConnectedRef.current = false;
    iceRestartAttemptedRef.current = false;
    activeRemotePeerIdRef.current = null;
    lastOfferPeerIdRef.current = null;
    lastOfferAtRef.current = 0;

    setSignalingStatus('closed');
    signalingStatusRef.current = 'closed';
    setRemoteConnected(false);
    remoteConnectedRef.current = false;
    setIsPeerTyping(false);
    setAutoplayBlocked(false);
    // Destrucción inmediata en memoria (Ley 21.719 - Privacidad por Diseño y Secreto Médico)
    setMessages([]);
  }, [closePeerConnection, stopMediaRelay, stopSyntheticResources]);

  const createAnimatedSyntheticVideoStream = useCallback(
    (activeRole: ParticipantRole): MediaStream | null => {
      if (typeof document === 'undefined') return null;

      try {
        const canvas = document.createElement('canvas') as CaptureCanvasElement;
        canvas.width = 640;
        canvas.height = 480;
        const ctx = canvas.getContext('2d');

        const drawFrame = () => {
          if (!ctx) return;
          const now = new Date();
          const pulse = 0.5 + 0.5 * Math.sin(Date.now() / 320);

          const grad = ctx.createLinearGradient(0, 0, 640, 480);
          if (activeRole === 'DOCTOR') {
            grad.addColorStop(0, '#0f172a');
            grad.addColorStop(1, '#0f766e');
          } else {
            grad.addColorStop(0, '#0f172a');
            grad.addColorStop(1, '#0369a1');
          }
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, 640, 480);

          // Subtle clinical reference grid
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
          ctx.lineWidth = 1;
          for (let x = 40; x < 640; x += 40) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, 480);
            ctx.stroke();
          }
          for (let y = 40; y < 480; y += 40) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(640, y);
            ctx.stroke();
          }

          // Top clinical pill
          ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
          ctx.fillRect(28, 26, 330, 38);
          ctx.strokeStyle = 'rgba(45, 212, 191, 0.45)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(28, 26, 330, 38);

          // Pulsing live indicator dot
          ctx.beginPath();
          ctx.arc(50, 45, 6 + pulse * 3, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(16, 185, 129, ${0.25 + pulse * 0.35})`;
          ctx.fill();

          ctx.beginPath();
          ctx.arc(50, 45, 5, 0, Math.PI * 2);
          ctx.fillStyle = '#10b981';
          ctx.fill();

          ctx.fillStyle = '#e2e8f0';
          ctx.font = 'bold 13px ui-monospace, SFMono-Regular, monospace';
          ctx.fillText('MEDICAPP · SEÑAL VIRTUAL EN VIVO', 68, 50);

          // Role label
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
          ctx.fillText(
            activeRole === 'DOCTOR' ? 'Dr. Médico RNPI' : 'Paciente Titular',
            40,
            210
          );

          ctx.fillStyle = '#cbd5e1';
          ctx.font = '16px system-ui, -apple-system, sans-serif';
          ctx.fillText('Cámara Virtual Clínica · DTLS-SRTP E2EE', 40, 244);

          // Animated waveform bar
          const waveY = 300;
          ctx.strokeStyle = '#34d399';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          for (let px = 40; px <= 600; px += 8) {
            const phase = (px / 36) + Date.now() / 180;
            const py = waveY + Math.sin(phase) * (8 + pulse * 10);
            if (px === 40) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();

          // Continuous HH:MM:SS.d clock so Chromium captureStream continuously pushes RTP frames
          ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
          ctx.fillRect(40, 386, 250, 52);
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
          ctx.strokeRect(40, 386, 250, 52);

          ctx.fillStyle = '#5eead4';
          ctx.font = 'bold 22px ui-monospace, SFMono-Regular, monospace';
          ctx.fillText(formatClockTenths(now), 58, 419);
        };

        // Draw initial frame before captureStream so first frame is immediately 640x480
        drawFrame();
        if (syntheticIntervalRef.current) {
          clearInterval(syntheticIntervalRef.current);
        }
        syntheticIntervalRef.current = setInterval(drawFrame, 100);

        return typeof canvas.captureStream === 'function'
          ? canvas.captureStream(15)
          : new MediaStream();
      } catch (err) {
        console.error('Error creando stream sintético animado:', err);
        return null;
      }
    },
    []
  );

  const createSilentAudioTrack = useCallback((): MediaStreamTrack | null => {
    if (typeof window === 'undefined') return null;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const dest = ctx.createMediaStreamDestination();
      osc.connect(gain);
      gain.connect(dest);
      osc.start();

      silentAudioCtxRef.current = { ctx, osc };
      return dest.stream.getAudioTracks()[0] || null;
    } catch {
      return null;
    }
  }, []);

  const initLocalMedia = useCallback(async (): Promise<MediaStream | null> => {
    if (localStreamRef.current && localStreamRef.current.active) {
      attachStreams();
      return localStreamRef.current;
    }

    if (localMediaPromiseRef.current) {
      return localMediaPromiseRef.current;
    }

    const myGen = generationRef.current;
    const activeRole = roleRef.current;

    const promise = (async () => {
      stopSyntheticResources();

      let finalStream: MediaStream | null = null;
      let nextMode: LocalMediaMode = 'synthetic';
      let nextNotice: string | null = null;

      const hasGetUserMedia =
        typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

      if (hasGetUserMedia) {
        // 1. Intentar cámara HD + micrófono juntos
        try {
          const camMicStream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
            audio: { echoCancellation: true, noiseSuppression: true },
          });
          if (myGen !== generationRef.current) {
            camMicStream.getTracks().forEach((t) => t.stop());
            return null;
          }
          finalStream = camMicStream;
          nextMode = 'camera-mic';
          nextNotice = null;
        } catch {
          // 2. Cascada: intentar solo micrófono + cámara virtual animada
          try {
            const audioOnlyStream = await navigator.mediaDevices.getUserMedia({
              audio: { echoCancellation: true, noiseSuppression: true },
            });
            if (myGen !== generationRef.current) {
              audioOnlyStream.getTracks().forEach((t) => t.stop());
              return null;
            }
            const syntheticVideo = createAnimatedSyntheticVideoStream(activeRole);
            const combined = new MediaStream();
            audioOnlyStream.getAudioTracks().forEach((t) => combined.addTrack(t));
            syntheticVideo?.getVideoTracks().forEach((t) => combined.addTrack(t));

            finalStream = combined;
            nextMode = 'mic-only';
            nextNotice =
              'Cámara no disponible: micrófono activo con video virtual clínico animado.';
          } catch {
            // 3. Cascada: intentar solo cámara + pista de audio silenciosa
            try {
              const videoOnlyStream = await navigator.mediaDevices.getUserMedia({
                video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
              });
              if (myGen !== generationRef.current) {
                videoOnlyStream.getTracks().forEach((t) => t.stop());
                return null;
              }
              const combined = new MediaStream();
              videoOnlyStream.getVideoTracks().forEach((t) => combined.addTrack(t));
              const silentAudio = createSilentAudioTrack();
              if (silentAudio) {
                combined.addTrack(silentAudio);
              }
              finalStream = combined;
              nextMode = 'camera-only';
              nextNotice =
                'Micrófono no accesible: cámara HD activa con canal de audio silencioso.';
            } catch {
              // Falló audio y video físicos; continuará a modo sintético completo
            }
          }
        }
      }

      // 4. Fallback completo: canvas sintético animado (10 FPS) + audio silencioso
      if (!finalStream) {
        if (myGen !== generationRef.current) {
          return null;
        }
        const syntheticVideo = createAnimatedSyntheticVideoStream(activeRole);
        const combined = new MediaStream();
        syntheticVideo?.getVideoTracks().forEach((t) => combined.addTrack(t));
        const silentAudio = createSilentAudioTrack();
        if (silentAudio) {
          combined.addTrack(silentAudio);
        }
        finalStream = combined;
        nextMode = 'synthetic';
        nextNotice =
          'Cámara y micrófono no detectados: se activó cámara virtual animada para permitir teleconsulta y chat.';
      }

      if (myGen !== generationRef.current) {
        finalStream.getTracks().forEach((t) => t.stop());
        stopSyntheticResources();
        return null;
      }

      // Respetar toggles locales previos si el usuario silenció/apagó antes
      finalStream.getAudioTracks().forEach((track) => {
        track.enabled = micEnabledRef.current;
      });
      finalStream.getVideoTracks().forEach((track) => {
        track.enabled = cameraEnabledRef.current;
      });

      localStreamRef.current = finalStream;
      setMediaMode(nextMode);
      setErrorMessage(nextNotice);
      attachStreams();
      return finalStream;
    })();

    localMediaPromiseRef.current = promise;
    try {
      return await promise;
    } finally {
      if (localMediaPromiseRef.current === promise) {
        localMediaPromiseRef.current = null;
      }
    }
  }, [
    attachStreams,
    createAnimatedSyntheticVideoStream,
    createSilentAudioTrack,
    stopSyntheticResources,
  ]);

  const fetchMyLanIp = useCallback(async (): Promise<string | null> => {
    if (myLanIpRef.current && isPrivateIp(myLanIpRef.current)) {
      return myLanIpRef.current;
    }
    const detected = detectHostnameLanIp();
    if (detected) {
      myLanIpRef.current = detected;
      isLanModeRef.current = true;
      return detected;
    }
    try {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timeoutId = controller ? setTimeout(() => controller.abort(), 1000) : null;
      const res = await fetch('/api/v1/telemedicine/connection-info', {
        method: 'GET',
        cache: 'no-store',
        signal: controller?.signal,
      });
      if (timeoutId) clearTimeout(timeoutId);
      if (res.ok) {
        const data = await res.json();
        if (data?.client_ip && isPrivateIp(data.client_ip)) {
          myLanIpRef.current = data.client_ip;
          if (data.is_lan) isLanModeRef.current = true;
          return data.client_ip;
        }
      }
    } catch {
      // Ignorar fallback si la ruta no responde
    }
    return null;
  }, []);

  const resolveIceServers = useCallback(async (forceRefresh = false): Promise<RTCIceServer[]> => {
    if (iceServersRef.current && !forceRefresh) {
      return iceServersRef.current;
    }

    // Auto-detección temprana de IP LAN para túnel P2P de baja latencia
    void fetchMyLanIp();

    const staticServers = buildIceServers();
    const candidateId =
      appointmentIdRef.current && UUID_REGEX.test(appointmentIdRef.current)
        ? appointmentIdRef.current
        : UUID_REGEX.test(roomTokenRef.current)
        ? roomTokenRef.current
        : null;

    const token = getStoredSessionToken();
    if (!candidateId || !token || typeof fetch === 'undefined') {
      iceServersRef.current = staticServers;
      return staticServers;
    }

    try {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timeoutId = controller ? setTimeout(() => controller.abort(), 1200) : null;
      const response = await fetch(
        `/api/v1/telemedicine/${encodeURIComponent(candidateId)}/ice-servers`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
          },
          cache: 'no-store',
          signal: controller?.signal,
        }
      );
      if (timeoutId) clearTimeout(timeoutId);

      if (response.ok) {
        const body = await response.json();
        if (Array.isArray(body?.ice_servers) && body.ice_servers.length > 0) {
          const dynamicServers: RTCIceServer[] = body.ice_servers
            .filter((srv: any) => srv && srv.urls)
            .map((srv: any) => {
              const rawUrls = Array.isArray(srv.urls) ? srv.urls : [srv.urls];
              const cleanUrls = rawUrls.filter((u: string) => !isUnreachablePlaceholder(u));
              return {
                urls: cleanUrls.length === 1 ? cleanUrls[0] : cleanUrls,
                ...(srv.username ? { username: String(srv.username) } : {}),
                ...(srv.credential ? { credential: String(srv.credential) } : {}),
              };
            })
            .filter((srv: any) => {
              const u = srv.urls;
              return Array.isArray(u) ? u.length > 0 : Boolean(u);
            });
          if (dynamicServers.length > 0) {
            const merged = [...dynamicServers, ...staticServers];
            iceServersRef.current = merged;
            return merged;
          }
        }
      }
    } catch {
      // Fail-safe: salas demo y fallos transitorios continúan con STUN/TURN estáticos
    }

    iceServersRef.current = staticServers;
    return staticServers;
  }, [fetchMyLanIp]);

  const broadcastEvent = useCallback((eventType: string, payload: any) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: eventType,
          room: roomTokenRef.current,
          sender_id: peerIdRef.current,
          sender_role: roleRef.current,
          ...payload,
        })
      );
    }
  }, []);

  const drainPendingIceCandidates = useCallback(async (pc: RTCPeerConnection) => {
    while (pendingIceCandidatesRef.current.length > 0) {
      const candidate = pendingIceCandidatesRef.current.shift();
      if (candidate) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch (err) {
          console.warn('Error agregando candidato ICE en cola:', err);
        }
      }
    }
  }, []);

  const setupPeerConnectionRef = useRef<(() => RTCPeerConnection | null) | null>(null);
  const activateMediaRelayRef = useRef<((myGen: number, notifyPeer?: boolean) => void) | null>(null);
  const startP2pFallbackTimerRef = useRef<((myGen: number) => void) | null>(null);

  const activateMediaRelay = useCallback(
    (myGen: number, notifyPeer = true) => {
      if (myGen !== generationRef.current) return;
      if (stageRef.current === 'ended' || callEndedInfoRef.current) return;
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;

      if (relayFallbackActiveRef.current) {
        return;
      }

      relayFallbackActiveRef.current = true;
      setRelayFallbackActive(true);
      setIceError(null);
      setIceConnectionState((prev) =>
        prev === 'connected' || prev === 'completed' ? prev : 'relay'
      );
      setRemoteConnected(true);
      remoteConnectedRef.current = true;
      setStage('connected');
      stageRef.current = 'connected';
      relayLastFrameAtRef.current = 0;

      if (notifyPeer) {
        broadcastEvent('relay_activate', {
          reason: 'ice_cgnat_fallback',
          timestamp: new Date().toISOString(),
        });
      }

      // 1. Lienzo receptor para dibujar video remoto entrante sobre <video> (vía captureStream)
      if (typeof document !== 'undefined') {
        const remoteCanvas = document.createElement('canvas') as CaptureCanvasElement;
        remoteCanvas.width = 640;
        remoteCanvas.height = 360;
        relayRemoteCanvasRef.current = remoteCanvas;
        const rCtx = remoteCanvas.getContext('2d');
        if (rCtx) {
          rCtx.fillStyle = '#0f172a';
          rCtx.fillRect(0, 0, remoteCanvas.width, remoteCanvas.height);
          rCtx.fillStyle = '#2dd4bf';
          rCtx.font = 'bold 18px sans-serif';
          rCtx.textAlign = 'center';
          rCtx.fillText(
            roleRef.current === 'DOCTOR'
              ? 'Paciente conectado (TLS WebSocket Relay)'
              : 'Médico RNPI conectado (TLS WebSocket Relay)',
            remoteCanvas.width / 2,
            remoteCanvas.height / 2 - 8
          );
          rCtx.fillStyle = '#94a3b8';
          rCtx.font = '13px monospace';
          rCtx.fillText(
            'Recibiendo flujo cifrado punto a sala...',
            remoteCanvas.width / 2,
            remoteCanvas.height / 2 + 20
          );
        }

        if (typeof remoteCanvas.captureStream === 'function') {
          const stream = remoteCanvas.captureStream(10);
          relayRemoteStreamRef.current = stream;
          remoteStreamRef.current = stream;
          if (remoteVideoRef.current) {
            remoteVideoRef.current.playsInline = true;
            if (remoteVideoRef.current.srcObject !== stream) {
              remoteVideoRef.current.srcObject = stream;
            }
            void playRemoteVideo(remoteVideoRef.current);
          }

          if (relayRemoteKeepaliveRef.current) {
            clearInterval(relayRemoteKeepaliveRef.current);
          }
          let tick = 0;
          relayRemoteKeepaliveRef.current = setInterval(() => {
            if (
              myGen !== generationRef.current ||
              !relayFallbackActiveRef.current ||
              !relayRemoteCanvasRef.current
            ) {
              return;
            }
            if (Date.now() - relayLastFrameAtRef.current < 350) return;
            const keepCtx = relayRemoteCanvasRef.current.getContext('2d');
            if (!keepCtx) return;
            tick = (tick + 1) % 2;
            keepCtx.fillStyle = tick === 0 ? 'rgba(15, 23, 42, 0.98)' : 'rgba(15, 23, 42, 0.99)';
            keepCtx.fillRect(0, 0, 2, 2);
          }, 400);
        }

        // 2. Emisión de video local comprimido JPEG (~8 FPS) con control de contrapresión WS
        const captureCanvas = document.createElement('canvas');
        captureCanvas.width = 320;
        captureCanvas.height = 180;
        relayCaptureCanvasRef.current = captureCanvas;

        if (relayVideoTimerRef.current) {
          clearInterval(relayVideoTimerRef.current);
        }
        relayVideoTimerRef.current = setInterval(() => {
          if (
            myGen !== generationRef.current ||
            !relayFallbackActiveRef.current ||
            stageRef.current === 'ended' ||
            callEndedInfoRef.current
          ) {
            return;
          }
          const ws = wsRef.current;
          if (!ws || ws.readyState !== WebSocket.OPEN || ws.bufferedAmount >= 32_000) {
            return;
          }
          const capCtx = relayCaptureCanvasRef.current?.getContext('2d');
          if (!capCtx) return;

          const localVid = localVideoRef.current;
          if (
            cameraEnabledRef.current &&
            localVid &&
            localVid.readyState >= 2 &&
            localVid.videoWidth > 0
          ) {
            capCtx.drawImage(localVid, 0, 0, 320, 180);
          } else {
            capCtx.fillStyle = '#0f172a';
            capCtx.fillRect(0, 0, 320, 180);
            capCtx.fillStyle = '#94a3b8';
            capCtx.font = 'bold 13px sans-serif';
            capCtx.textAlign = 'center';
            capCtx.fillText(
              cameraEnabledRef.current ? 'Preparando cámara...' : 'Cámara pausada',
              160,
              92
            );
          }

          try {
            const frame = relayCaptureCanvasRef.current?.toDataURL('image/jpeg', 0.35);
            if (frame) {
              broadcastEvent('relay_video', { frame, ts: Date.now() });
            }
          } catch {
            // Ignorar canvas tainted en caso excepcional
          }
        }, 333);
      }

      // 3. Captura de micrófono real hacia PCM16 16kHz (solo si existe micrófono físico activo)
      const currentMode = mediaModeRef.current;
      const hasRealMic = currentMode === 'camera-mic' || currentMode === 'mic-only';
      const audioTrack = localStreamRef.current?.getAudioTracks()[0];
      if (hasRealMic && audioTrack && typeof window !== 'undefined') {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx && !relayAudioCaptureCtxRef.current) {
          try {
            const captureCtx = new AudioCtx();
            relayAudioCaptureCtxRef.current = captureCtx;
            if (captureCtx.state === 'suspended') {
              void captureCtx.resume();
            }
            const source = captureCtx.createMediaStreamSource(new MediaStream([audioTrack]));
            const processor = captureCtx.createScriptProcessor(8192, 1, 1);
            relayAudioProcessorRef.current = processor;
            const silentGain = captureCtx.createGain();
            silentGain.gain.value = 0;

            processor.onaudioprocess = (audioEvent) => {
              if (
                myGen !== generationRef.current ||
                !relayFallbackActiveRef.current ||
                !micEnabledRef.current
              ) {
                return;
              }
              const ws = wsRef.current;
              if (!ws || ws.readyState !== WebSocket.OPEN || ws.bufferedAmount >= 32_000) {
                return;
              }
              const inputData = audioEvent.inputBuffer.getChannelData(0);
              let maxAmp = 0;
              for (let i = 0; i < inputData.length; i += 8) {
                const abs = Math.abs(inputData[i]);
                if (abs > maxAmp) maxAmp = abs;
              }
              if (maxAmp < 0.002) {
                return;
              }
              const pcm16 = downsampleTo16k(inputData, captureCtx.sampleRate);
              broadcastEvent('relay_audio', {
                sr: 16000,
                pcm16: encodeInt16ToBase64(pcm16),
              });
            };

            source.connect(processor);
            processor.connect(silentGain);
            silentGain.connect(captureCtx.destination);
          } catch {
            // Audio relay opcional si AudioContext no está permitido aún
          }
        }
      }
    },
    [broadcastEvent, playRemoteVideo]
  );

  activateMediaRelayRef.current = activateMediaRelay;

  const startP2pFallbackTimer = useCallback((myGen: number) => {
    if (p2pFallbackTimerRef.current) {
      clearTimeout(p2pFallbackTimerRef.current);
    }
    p2pFallbackTimerRef.current = setTimeout(() => {
      p2pFallbackTimerRef.current = null;
      if (myGen !== generationRef.current) return;
      if (stageRef.current === 'ended' || callEndedInfoRef.current) return;
      if (!wantsCallRef.current || !peerPresentRef.current) return;

      const pc = peerRef.current;
      const p2pReady =
        pc &&
        (pc.iceConnectionState === 'connected' ||
          pc.iceConnectionState === 'completed' ||
          pc.connectionState === 'connected');
      if (p2pReady || relayFallbackActiveRef.current) return;

      if (wsRef.current?.readyState === WebSocket.OPEN) {
        activateMediaRelayRef.current?.(myGen, true);
      }
    }, 4200);
  }, []);

  startP2pFallbackTimerRef.current = startP2pFallbackTimer;

  const schedulePatientOfferNudge = useCallback(
    (myGen: number) => {
      if (patientOfferWaitTimerRef.current) {
        clearTimeout(patientOfferWaitTimerRef.current);
      }
      patientOfferWaitTimerRef.current = setTimeout(() => {
        patientOfferWaitTimerRef.current = null;
        if (myGen !== generationRef.current) return;
        if (roleRef.current !== 'PATIENT') return;
        if (stageRef.current === 'ended' || callEndedInfoRef.current) return;
        if (remoteConnectedRef.current) return;
        const pc = peerRef.current;
        if (pc && pc.remoteDescription?.type) return;
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          const myIp = myLanIpRef.current || detectHostnameLanIp();
          broadcastEvent('request_call', {
            role: 'PATIENT',
            ice_restart: false,
            sender_ip: myIp || undefined,
            is_lan: Boolean(myIp && isPrivateIp(myIp)),
            timestamp: new Date().toISOString(),
          });
        }
      }, 1600);
    },
    [broadcastEvent]
  );

  const createAndSendOffer = useCallback(
    async (options?: { iceRestart?: boolean }) => {
      const myGen = generationRef.current;
      const pc =
        peerRef.current && peerRef.current.signalingState !== 'closed'
          ? peerRef.current
          : setupPeerConnectionRef.current?.() || null;

      if (!pc || pc.signalingState === 'closed') return;
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
      if (makingOfferRef.current) return;

      makingOfferRef.current = true;
      try {
        if (pc.signalingState === 'have-local-offer' && !options?.iceRestart) {
          // La oferta anterior quedó sin respuesta: hacer rollback para negociar limpiamente
          try {
            await pc.setLocalDescription({ type: 'rollback' });
          } catch {
            // Continuar si rollback no aplica
          }
        }
        if (myGen !== generationRef.current || isPeerClosed(pc)) return;

        const offer = await pc.createOffer(options?.iceRestart ? { iceRestart: true } : undefined);
        if (myGen !== generationRef.current || isPeerClosed(pc)) return;

        const myIp = myLanIpRef.current || detectHostnameLanIp();
        let offerSdp = offer.sdp || '';
        if (myIp && isPrivateIp(myIp) && offerSdp.includes('.local')) {
          offerSdp = offerSdp.replace(/([\w.-]+\.local)/g, myIp);
        }
        const finalOffer = { type: offer.type, sdp: offerSdp };

        await pc.setLocalDescription(finalOffer);
        if (myGen !== generationRef.current || isPeerClosed(pc)) return;

        broadcastEvent('offer', {
          sdp: pc.localDescription || finalOffer,
          sender_ip: myIp || undefined,
          is_lan: Boolean(myIp && isPrivateIp(myIp)),
        });
        broadcastEvent('media_state', {
          mic: micEnabledRef.current,
          camera: cameraEnabledRef.current,
        });
      } catch (err) {
        console.error('Error creando oferta WebRTC:', err);
      } finally {
        makingOfferRef.current = false;
      }
    },
    [broadcastEvent]
  );

  const handleIceDegradation = useCallback(
    (pc: RTCPeerConnection, myGen: number) => {
      if (myGen !== generationRef.current || peerRef.current !== pc) return;
      if (stageRef.current === 'ended' || callEndedInfoRef.current) return;
      if (iceRecoveryTimerRef.current || iceRestartFollowupTimerRef.current) return;

      iceRecoveryTimerRef.current = setTimeout(async () => {
        iceRecoveryTimerRef.current = null;
        if (myGen !== generationRef.current || peerRef.current !== pc) return;
        if (stageRef.current === 'ended' || callEndedInfoRef.current) return;

        const ice = pc.iceConnectionState;
        const conn = pc.connectionState;
        if (ice === 'connected' || ice === 'completed' || conn === 'connected') {
          return;
        }
        if (ice !== 'disconnected' && ice !== 'failed' && conn !== 'failed') {
          return;
        }

        // Intentar 1 vez restartIce() antes de rendirse
        if (!iceRestartAttemptedRef.current && wsRef.current?.readyState === WebSocket.OPEN) {
          iceRestartAttemptedRef.current = true;
          try {
            if (typeof pc.restartIce === 'function') {
              pc.restartIce();
            }
            if (roleRef.current === 'DOCTOR') {
              await createAndSendOffer({ iceRestart: true });
            } else {
              const myIp = myLanIpRef.current || detectHostnameLanIp();
              broadcastEvent('request_call', {
                role: 'PATIENT',
                ice_restart: true,
                sender_ip: myIp || undefined,
                is_lan: Boolean(myIp && isPrivateIp(myIp)),
                timestamp: new Date().toISOString(),
              });
            }
          } catch (err) {
            console.warn('Error ejecutando restartIce():', err);
          }

          if (iceRestartFollowupTimerRef.current) {
            clearTimeout(iceRestartFollowupTimerRef.current);
          }
          iceRestartFollowupTimerRef.current = setTimeout(() => {
            iceRestartFollowupTimerRef.current = null;
            if (myGen !== generationRef.current || peerRef.current !== pc) return;
            if (stageRef.current === 'ended' || callEndedInfoRef.current) return;

            const finalIce = pc.iceConnectionState;
            const finalConn = pc.connectionState;
            if (finalIce === 'connected' || finalIce === 'completed' || finalConn === 'connected') {
              return;
            }

            if (wasConnectedRef.current) {
              setCallEndedInfo((prev) => {
                if (prev) return prev;
                return {
                  endedBy: roleRef.current === 'DOCTOR' ? 'PATIENT' : 'DOCTOR',
                  reason: 'network_lost',
                  timestamp: new Date().toISOString(),
                };
              });
              setRemoteConnected(false);
              remoteConnectedRef.current = false;
              setStage('ended');
              stageRef.current = 'ended';
              if (remoteVideoRef.current) {
                remoteVideoRef.current.srcObject = null;
              }
            } else if (wsRef.current?.readyState === WebSocket.OPEN && peerPresentRef.current) {
              activateMediaRelayRef.current?.(myGen, true);
            } else {
              setRemoteConnected(false);
              remoteConnectedRef.current = false;
              setIceError(
                'No fue posible completar el túnel P2P (ICE/NAT). Posible bloqueo de puertos UDP o NAT simétrico entre redes distintas sin servidor TURN configurado.'
              );
            }
          }, 3500);
          return;
        }

        // Si ya se intentó restartIce o el WebSocket está cerrado y sigue fallando
        if (ice === 'failed' || conn === 'failed') {
          if (wasConnectedRef.current) {
            setCallEndedInfo((prev) => {
              if (prev) return prev;
              return {
                endedBy: roleRef.current === 'DOCTOR' ? 'PATIENT' : 'DOCTOR',
                reason: 'network_lost',
                timestamp: new Date().toISOString(),
              };
            });
            setRemoteConnected(false);
            remoteConnectedRef.current = false;
            setStage('ended');
            stageRef.current = 'ended';
            if (remoteVideoRef.current) {
              remoteVideoRef.current.srcObject = null;
            }
          } else if (wsRef.current?.readyState === WebSocket.OPEN && peerPresentRef.current) {
            activateMediaRelayRef.current?.(myGen, true);
          } else {
            setRemoteConnected(false);
            remoteConnectedRef.current = false;
            setIceError(
              'No fue posible completar el túnel P2P (ICE failed). Posible bloqueo UDP/NAT estricto entre redes distintas sin servidor TURN configurado.'
            );
          }
        }
      }, 1800);
    },
    [broadcastEvent, createAndSendOffer]
  );

  const setupPeerConnection = useCallback(() => {
    if (typeof RTCPeerConnection === 'undefined') {
      return null;
    }

    if (peerRef.current && peerRef.current.signalingState !== 'closed') {
      return peerRef.current;
    }

    const myGen = generationRef.current;
    const iceServers = iceServersRef.current || buildIceServers();
    const pc = new RTCPeerConnection({
      iceServers,
      iceCandidatePoolSize: 0,
    });
    peerRef.current = pc;

    const inspectCandidatePair = async () => {
      if (myGen !== generationRef.current || peerRef.current !== pc) return;
      try {
        const stats = await pc.getStats();
        let isDirectLan = false;
        stats.forEach((report: any) => {
          if (
            report.type === 'candidate-pair' &&
            report.state === 'succeeded' &&
            report.nominated
          ) {
            const localCand = stats.get(report.localCandidateId);
            const remoteCand = stats.get(report.remoteCandidateId);
            if (
              (localCand?.candidateType === 'host' && remoteCand?.candidateType === 'host') ||
              isPrivateIp(remoteCand?.ip) ||
              isPrivateIp(remoteCand?.address)
            ) {
              isDirectLan = true;
            }
          }
        });
        if (isDirectLan) {
          setLanDirectActive(true);
        }
      } catch {
        // Ignore stats lookup errors
      }
    };

    const localStream = localStreamRef.current;
    if (localStream) {
      localStream.getTracks().forEach((track) => {
        pc.addTrack(track, localStream);
      });
    }

    // Garantizar líneas m=audio y m=video en el SDP aunque faltara alguna pista local
    const hasAudio = Boolean(localStream && localStream.getAudioTracks().length > 0);
    const hasVideo = Boolean(localStream && localStream.getVideoTracks().length > 0);
    if (!hasAudio) {
      try {
        pc.addTransceiver('audio', { direction: 'sendrecv' });
      } catch {
        // Ignore if environment disallows addTransceiver
      }
    }
    if (!hasVideo) {
      try {
        pc.addTransceiver('video', { direction: 'sendrecv' });
      } catch {
        // Ignore if environment disallows addTransceiver
      }
    }

    pc.ontrack = (event) => {
      if (myGen !== generationRef.current || peerRef.current !== pc) return;

      let stream = event.streams?.[0];
      if (!stream) {
        if (!p2pRemoteStreamRef.current) {
          p2pRemoteStreamRef.current = new MediaStream();
        }
        if (!p2pRemoteStreamRef.current.getTracks().some((t) => t.id === event.track.id)) {
          p2pRemoteStreamRef.current.addTrack(event.track);
        }
        stream = p2pRemoteStreamRef.current;
      } else {
        p2pRemoteStreamRef.current = stream;
      }

      if (!relayFallbackActiveRef.current) {
        remoteStreamRef.current = stream;
        if (remoteVideoRef.current) {
          remoteVideoRef.current.playsInline = true;
          if (remoteVideoRef.current.srcObject !== stream) {
            remoteVideoRef.current.srcObject = stream;
          }
          void playRemoteVideo(remoteVideoRef.current);
        }
      }

      const markConnectedIfReady = () => {
        if (myGen !== generationRef.current || peerRef.current !== pc) return;
        if (
          pc.iceConnectionState === 'connected' ||
          pc.iceConnectionState === 'completed' ||
          pc.connectionState === 'connected'
        ) {
          clearIceTimers();
          if (relayFallbackActiveRef.current) {
            stopMediaRelay();
          }
          if (p2pRemoteStreamRef.current) {
            remoteStreamRef.current = p2pRemoteStreamRef.current;
          }
          wasConnectedRef.current = true;
          iceRestartAttemptedRef.current = false;
          setIceError(null);
          setRemoteConnected(true);
          remoteConnectedRef.current = true;
          setStage('connected');
          stageRef.current = 'connected';
          attachStreams();
          void inspectCandidatePair();
        }
      };

      markConnectedIfReady();
      event.track.onunmute = () => {
        if (myGen !== generationRef.current || peerRef.current !== pc) return;
        if (relayFallbackActiveRef.current) {
          const iceReady =
            pc.iceConnectionState === 'connected' ||
            pc.iceConnectionState === 'completed' ||
            pc.connectionState === 'connected';
          if (!iceReady) return;
          stopMediaRelay();
        }
        if (p2pRemoteStreamRef.current) {
          remoteStreamRef.current = p2pRemoteStreamRef.current;
        }
        if (remoteVideoRef.current && remoteVideoRef.current.paused) {
          void playRemoteVideo(remoteVideoRef.current);
        }
        clearIceTimers();
        wasConnectedRef.current = true;
        setIceError(null);
        setRemoteConnected(true);
        remoteConnectedRef.current = true;
        setStage('connected');
        stageRef.current = 'connected';
        attachStreams();
        void inspectCandidatePair();
      };
    };

    pc.onicecandidate = (event) => {
      if (myGen !== generationRef.current || peerRef.current !== pc) return;
      if (event.candidate && wsRef.current?.readyState === WebSocket.OPEN) {
        const myIp = myLanIpRef.current || detectHostnameLanIp();
        const candJson = event.candidate.toJSON();

        // 1. Enviar candidato original
        wsRef.current.send(
          JSON.stringify({
            type: 'ice-candidate',
            room: roomTokenRef.current,
            sender_id: peerIdRef.current,
            sender_role: roleRef.current,
            candidate: candJson,
            sender_ip: myIp || undefined,
            is_lan: Boolean(myIp && isPrivateIp(myIp)),
          })
        );

        // 2. Si el candidato es host anonimizado con mDNS (.local) y conocemos la IP LAN privada,
        // sintetizar y enviar inmediatamente una variante con la IPv4 directa.
        // Esto permite conexión directa LAN en < 50ms sin depender de mDNS ni STUN.
        if (
          myIp &&
          isPrivateIp(myIp) &&
          typeof event.candidate.candidate === 'string' &&
          event.candidate.candidate.includes('.local')
        ) {
          const lanCandidateStr = event.candidate.candidate.replace(/[\w.-]+\.local\b/g, myIp);
          wsRef.current.send(
            JSON.stringify({
              type: 'ice-candidate',
              room: roomTokenRef.current,
              sender_id: peerIdRef.current,
              sender_role: roleRef.current,
              candidate: {
                ...candJson,
                candidate: lanCandidateStr,
              },
              sender_ip: myIp,
              is_synthesized_lan: true,
              is_lan: true,
            })
          );
        }
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (myGen !== generationRef.current || peerRef.current !== pc) return;
      const state = pc.iceConnectionState;
      setIceConnectionState(state);

      if (state === 'connected' || state === 'completed') {
        clearIceTimers();
        if (relayFallbackActiveRef.current) {
          stopMediaRelay();
        }
        if (p2pRemoteStreamRef.current) {
          remoteStreamRef.current = p2pRemoteStreamRef.current;
        }
        wasConnectedRef.current = true;
        iceRestartAttemptedRef.current = false;
        setIceError(null);
        setRemoteConnected(true);
        remoteConnectedRef.current = true;
        setStage('connected');
        stageRef.current = 'connected';
        attachStreams();
        void inspectCandidatePair();
      } else if (state === 'disconnected' || state === 'failed') {
        if (!relayFallbackActiveRef.current) {
          handleIceDegradation(pc, myGen);
        }
      }
    };

    pc.onconnectionstatechange = () => {
      if (myGen !== generationRef.current || peerRef.current !== pc) return;
      const connState = pc.connectionState;
      if (connState === 'connected') {
        clearIceTimers();
        if (relayFallbackActiveRef.current) {
          stopMediaRelay();
        }
        if (p2pRemoteStreamRef.current) {
          remoteStreamRef.current = p2pRemoteStreamRef.current;
        }
        wasConnectedRef.current = true;
        iceRestartAttemptedRef.current = false;
        setIceError(null);
        setRemoteConnected(true);
        remoteConnectedRef.current = true;
        setStage('connected');
        stageRef.current = 'connected';
        attachStreams();
        void inspectCandidatePair();
      } else if (connState === 'disconnected' || connState === 'failed') {
        if (!relayFallbackActiveRef.current) {
          handleIceDegradation(pc, myGen);
        }
      }
    };

    return pc;
  }, [attachStreams, clearIceTimers, handleIceDegradation, playRemoteVideo, stopMediaRelay]);

  setupPeerConnectionRef.current = setupPeerConnection;

  const sendTyping = useCallback(
    (isTyping: boolean) => {
      broadcastEvent('typing', { is_typing: isTyping });
    },
    [broadcastEvent]
  );

  const sendPresenceAckOnce = useCallback(() => {
    const now = Date.now();
    if (now - lastPresenceAckAtRef.current < 250) return;
    lastPresenceAckAtRef.current = now;
    const myIp = myLanIpRef.current || detectHostnameLanIp();
    broadcastEvent('presence_ack', {
      role: roleRef.current,
      wants_call: wantsCallRef.current,
      sender_ip: myIp || undefined,
      is_lan: Boolean(myIp && isPrivateIp(myIp)),
    });
  }, [broadcastEvent]);

  const sendRequestCallDebounced = useCallback(
    (iceRestart = false) => {
      const now = Date.now();
      if (!iceRestart && now - lastRequestCallAtRef.current < 1200) return;
      lastRequestCallAtRef.current = now;
      const myIp = myLanIpRef.current || detectHostnameLanIp();
      broadcastEvent('request_call', {
        role: roleRef.current,
        ice_restart: iceRestart,
        sender_ip: myIp || undefined,
        is_lan: Boolean(myIp && isPrivateIp(myIp)),
        timestamp: new Date().toISOString(),
      });
    },
    [broadcastEvent]
  );

  const connectSignaling = useCallback(
    async (initiateOffer: boolean) => {
      const myGen = generationRef.current;

      if (initiateOffer) {
        wantsCallRef.current = true;
        setStage('connecting');
        stageRef.current = 'connecting';
        setIceError(null);
      }

      await initLocalMedia();
      if (myGen !== generationRef.current) return;

      await resolveIceServers();
      if (myGen !== generationRef.current) return;

      if (
        peerRef.current &&
        (peerRef.current.iceConnectionState === 'failed' ||
          peerRef.current.connectionState === 'failed')
      ) {
        closePeerConnection();
      }

      const pc = setupPeerConnection();
      if (myGen !== generationRef.current) return;

      // Si el WebSocket ya está abierto, enviar señalización directamente
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        if (initiateOffer && pc) {
          if (roleRef.current === 'DOCTOR') {
            broadcastEvent('admit_patient', { timestamp: new Date().toISOString() });
            startP2pFallbackTimer(myGen);
            await createAndSendOffer();
          } else {
            startP2pFallbackTimer(myGen);
            sendRequestCallDebounced(false);
          }
        }
        return;
      }

      // Si el WebSocket ya está conectándose, ws.onopen ejecutará la acción usando wantsCallRef
      if (wsRef.current && wsRef.current.readyState === WebSocket.CONNECTING) {
        return;
      }

      try {
        const storedToken = getStoredSessionToken();
        const tokenQuery = storedToken ? `&token=${encodeURIComponent(storedToken)}` : '';
        const wsUrl = `${getWsBase()}/ws/telemedicine/${encodeURIComponent(
          roomTokenRef.current
        )}?role=${roleRef.current}${tokenQuery}`;

        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = async () => {
          if (myGen !== generationRef.current || wsRef.current !== ws) {
            try {
              ws.close();
            } catch {
              // Ignore
            }
            return;
          }

          setSignalingStatus('connected');
          signalingStatusRef.current = 'connected';
          setIceError(null);

          // Anunciar presencia bidireccional en la sala con IP LAN detectada
          const myIp = myLanIpRef.current || detectHostnameLanIp();
          ws.send(
            JSON.stringify({
              type: 'join',
              room: roomTokenRef.current,
              role: roleRef.current,
              sender_id: peerIdRef.current,
              wants_call: wantsCallRef.current,
              sender_ip: myIp || undefined,
              is_lan: Boolean(myIp && isPrivateIp(myIp)),
            })
          );

          broadcastEvent('media_state', {
            mic: micEnabledRef.current,
            camera: cameraEnabledRef.current,
          });

          // Ping periódico RTT (cada 3.5s) para HUD en vivo
          if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
          pingIntervalRef.current = setInterval(() => {
            if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
              wsRef.current.send(
                JSON.stringify({
                  type: 'ping',
                  t: Date.now(),
                  sender_id: peerIdRef.current,
                  room: roomTokenRef.current,
                })
              );
            }
          }, 3500);

          if (wantsCallRef.current && peerRef.current) {
            if (roleRef.current === 'DOCTOR') {
              broadcastEvent('admit_patient', { timestamp: new Date().toISOString() });
              startP2pFallbackTimer(myGen);
              await createAndSendOffer();
            } else {
              startP2pFallbackTimer(myGen);
              sendRequestCallDebounced(false);
            }
          }
        };

        ws.onmessage = async (event) => {
          if (myGen !== generationRef.current || wsRef.current !== ws) return;

          try {
            const msg = JSON.parse(String(event.data));

            // Filtrado estricto de auto-eco
            if (msg.sender_id && msg.sender_id === peerIdRef.current) {
              return;
            }

            // Saludo inicial de señalización del servidor con la IP real detectada
            if (msg.type === 'signaling_hello') {
              if (msg.client_ip && isPrivateIp(String(msg.client_ip))) {
                myLanIpRef.current = String(msg.client_ip);
              }
              return;
            }

            // Latencia RTT Ping / Pong
            if (msg.type === 'ping' && msg.t) {
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(
                  JSON.stringify({
                    type: 'pong',
                    t: msg.t,
                    sender_id: peerIdRef.current,
                    room: roomTokenRef.current,
                  })
                );
              }
              return;
            }
            if (msg.type === 'pong' && msg.t) {
              const rtt = Math.max(4, Math.round(Date.now() - msg.t));
              setLiveLatencyMs(rtt);
              return;
            }

            // Finalización explícita de la videoconsulta
            if (msg.type === 'call_ended' || msg.event === 'call_ended') {
              const data = msg.data || msg;
              const endedRole: ParticipantRole =
                data.sender_role === 'DOCTOR' ||
                msg.sender_role === 'DOCTOR' ||
                msg.role === 'DOCTOR'
                  ? 'DOCTOR'
                  : 'PATIENT';
              const info: CallEndedInfo = {
                endedBy: endedRole,
                senderName: data.sender_name || msg.sender_name,
                reason: data.reason || msg.reason || 'user_hung_up',
                timestamp: data.timestamp || msg.timestamp || new Date().toISOString(),
              };
              setCallEndedInfo(info);
              callEndedInfoRef.current = info;
              stopMediaRelay();
              clearIceTimers();
              setRemoteConnected(false);
              remoteConnectedRef.current = false;
              setStage('ended');
              stageRef.current = 'ended';
              wantsCallRef.current = false;
              p2pRemoteStreamRef.current = null;
              remoteStreamRef.current = null;
              if (remoteVideoRef.current) {
                remoteVideoRef.current.srcObject = null;
              }
              closePeerConnection();
              return;
            }

            // Descubrimiento bidireccional de presencia en sala
            if (msg.type === 'waiting_room_joined') {
              const remoteRole: ParticipantRole | null =
                msg.role === 'DOCTOR' ? 'DOCTOR' : msg.role === 'PATIENT' ? 'PATIENT' : null;
              if (!remoteRole || remoteRole === roleRef.current) {
                return;
              }
              if (msg.client_ip && isPrivateIp(String(msg.client_ip))) {
                peerLanIpRef.current = String(msg.client_ip);
                setLanPeerIp(String(msg.client_ip));
              }
              peerPresentRef.current = true;
              setPeerPresent(true);
              if (remoteRole === 'PATIENT') {
                setPatientWaiting(true);
              }
              sendPresenceAckOnce();
              return;
            }

            if (msg.type === 'join') {
              const remoteRole: ParticipantRole | null =
                msg.role === 'DOCTOR' ? 'DOCTOR' : msg.role === 'PATIENT' ? 'PATIENT' : null;
              if (!remoteRole || remoteRole === roleRef.current) {
                return;
              }

              if (msg.sender_ip && isPrivateIp(String(msg.sender_ip))) {
                peerLanIpRef.current = String(msg.sender_ip);
                setLanPeerIp(String(msg.sender_ip));
              }

              const remoteSenderId = msg.sender_id ? String(msg.sender_id) : null;
              if (
                remoteSenderId &&
                activeRemotePeerIdRef.current &&
                remoteSenderId !== activeRemotePeerIdRef.current
              ) {
                // El par remoto recargó su pestaña con un nuevo sender_id: reiniciar PC limpio
                stopMediaRelay();
                closePeerConnection();
                p2pRemoteStreamRef.current = null;
                remoteStreamRef.current = null;
                if (remoteVideoRef.current) {
                  remoteVideoRef.current.srcObject = null;
                }
                wasConnectedRef.current = false;
                iceRestartAttemptedRef.current = false;
                setRemoteConnected(false);
                remoteConnectedRef.current = false;
                setCallEndedInfo(null);
                callEndedInfoRef.current = null;
                setIceError(null);
                setupPeerConnection();
              }
              if (remoteSenderId) {
                activeRemotePeerIdRef.current = remoteSenderId;
              }

              peerPresentRef.current = true;
              setPeerPresent(true);
              if (remoteRole === 'PATIENT') {
                setPatientWaiting(true);
              }
              sendPresenceAckOnce();

              if (
                roleRef.current === 'DOCTOR' &&
                (wantsCallRef.current || msg.wants_call === true) &&
                !remoteConnectedRef.current
              ) {
                const now = Date.now();
                const recentlyOfferedSamePeer =
                  remoteSenderId &&
                  lastOfferPeerIdRef.current === remoteSenderId &&
                  now - lastOfferAtRef.current < 1500;
                if (!recentlyOfferedSamePeer) {
                  wantsCallRef.current = true;
                  setStage('connecting');
                  stageRef.current = 'connecting';
                  lastOfferPeerIdRef.current = remoteSenderId;
                  lastOfferAtRef.current = now;
                  broadcastEvent('admit_patient', { timestamp: new Date().toISOString() });
                  startP2pFallbackTimer(myGen);
                  await createAndSendOffer();
                }
              } else if (
                roleRef.current === 'PATIENT' &&
                wantsCallRef.current &&
                !remoteConnectedRef.current
              ) {
                startP2pFallbackTimer(myGen);
                sendRequestCallDebounced(false);
              }
              return;
            }

            if (msg.type === 'presence_ack') {
              const remoteRole: ParticipantRole | null =
                msg.role === 'DOCTOR' ? 'DOCTOR' : msg.role === 'PATIENT' ? 'PATIENT' : null;
              if (!remoteRole || remoteRole === roleRef.current) {
                return;
              }

              if (msg.sender_ip && isPrivateIp(String(msg.sender_ip))) {
                peerLanIpRef.current = String(msg.sender_ip);
                setLanPeerIp(String(msg.sender_ip));
              }

              const remoteSenderId = msg.sender_id ? String(msg.sender_id) : null;
              if (remoteSenderId) {
                activeRemotePeerIdRef.current = remoteSenderId;
              }

              peerPresentRef.current = true;
              setPeerPresent(true);
              if (remoteRole === 'PATIENT') {
                setPatientWaiting(true);
              }

              if (
                roleRef.current === 'DOCTOR' &&
                (wantsCallRef.current || msg.wants_call === true) &&
                !remoteConnectedRef.current
              ) {
                const now = Date.now();
                const recentlyOfferedSamePeer =
                  remoteSenderId &&
                  lastOfferPeerIdRef.current === remoteSenderId &&
                  now - lastOfferAtRef.current < 1500;
                if (!recentlyOfferedSamePeer) {
                  wantsCallRef.current = true;
                  setStage('connecting');
                  stageRef.current = 'connecting';
                  lastOfferPeerIdRef.current = remoteSenderId;
                  lastOfferAtRef.current = now;
                  broadcastEvent('admit_patient', { timestamp: new Date().toISOString() });
                  startP2pFallbackTimer(myGen);
                  await createAndSendOffer();
                }
              } else if (
                roleRef.current === 'PATIENT' &&
                wantsCallRef.current &&
                !remoteConnectedRef.current
              ) {
                startP2pFallbackTimer(myGen);
                sendRequestCallDebounced(false);
              }
              return;
            }

            if (msg.type === 'request_call') {
              const senderRole: ParticipantRole =
                msg.sender_role === 'DOCTOR' || msg.role === 'DOCTOR' ? 'DOCTOR' : 'PATIENT';
              if (senderRole === roleRef.current) return;

              if (msg.sender_ip && isPrivateIp(String(msg.sender_ip))) {
                peerLanIpRef.current = String(msg.sender_ip);
                setLanPeerIp(String(msg.sender_ip));
              }

              peerPresentRef.current = true;
              setPeerPresent(true);
              if (senderRole === 'PATIENT') {
                setPatientWaiting(true);
              }
              if (msg.sender_id) {
                activeRemotePeerIdRef.current = String(msg.sender_id);
              }

              if (roleRef.current === 'DOCTOR') {
                wantsCallRef.current = true;
                setStage('connecting');
                stageRef.current = 'connecting';
                setIceError(null);
                if (
                  peerRef.current &&
                  (peerRef.current.iceConnectionState === 'failed' ||
                    peerRef.current.connectionState === 'failed')
                ) {
                  closePeerConnection();
                  wasConnectedRef.current = false;
                  iceRestartAttemptedRef.current = false;
                  setupPeerConnection();
                }
                if (msg.sender_id) {
                  lastOfferPeerIdRef.current = String(msg.sender_id);
                  lastOfferAtRef.current = Date.now();
                }
                broadcastEvent('admit_patient', { timestamp: new Date().toISOString() });
                startP2pFallbackTimer(myGen);
                await createAndSendOffer({ iceRestart: Boolean(msg.ice_restart) });
              }
              return;
            }

            if (msg.type === 'peer_left') {
              const leftRole: ParticipantRole | null =
                msg.role === 'DOCTOR' ? 'DOCTOR' : msg.role === 'PATIENT' ? 'PATIENT' : null;
              if (!leftRole || leftRole === roleRef.current) {
                return;
              }

              peerPresentRef.current = false;
              setPeerPresent(false);
              if (leftRole === 'PATIENT') {
                setPatientWaiting(false);
              }

              if (
                remoteConnectedRef.current ||
                wasConnectedRef.current ||
                stageRef.current === 'connected'
              ) {
                const info: CallEndedInfo = {
                  endedBy: leftRole,
                  reason: 'disconnected',
                  timestamp: new Date().toISOString(),
                };
                setCallEndedInfo((prev) => prev || info);
                callEndedInfoRef.current = callEndedInfoRef.current || info;
                stopMediaRelay();
                clearIceTimers();
                setRemoteConnected(false);
                remoteConnectedRef.current = false;
                setStage('ended');
                stageRef.current = 'ended';
                wantsCallRef.current = false;
                p2pRemoteStreamRef.current = null;
                remoteStreamRef.current = null;
                if (remoteVideoRef.current) {
                  remoteVideoRef.current.srcObject = null;
                }
                closePeerConnection();
              } else {
                // Par remoto salió de la sala de espera antes de conectar: reiniciar PC para futura reconexión
                activeRemotePeerIdRef.current = null;
                stopMediaRelay();
                closePeerConnection();
                setupPeerConnection();
              }
              return;
            }

            // Admisión médica en tiempo real
            if (msg.type === 'admit_patient') {
              peerPresentRef.current = true;
              setPeerPresent(true);
              if (roleRef.current === 'PATIENT') {
                wantsCallRef.current = true;
                setStage('connecting');
                stageRef.current = 'connecting';
                setIceError(null);
                startP2pFallbackTimer(myGen);
                schedulePatientOfferNudge(myGen);
              }
              return;
            }

            // Activación sincronizada de TLS WebSocket Media Relay (CGNAT/4G sin TURN)
            if (msg.type === 'relay_activate') {
              peerPresentRef.current = true;
              setPeerPresent(true);
              wantsCallRef.current = true;
              if (stageRef.current !== 'ended' && !callEndedInfoRef.current) {
                activateMediaRelay(myGen, false);
              }
              return;
            }

            if (msg.type === 'relay_video' && typeof msg.frame === 'string') {
              if (stageRef.current === 'ended' || callEndedInfoRef.current) return;
              if (!relayFallbackActiveRef.current) {
                activateMediaRelay(myGen, false);
              }
              relayLastFrameAtRef.current = Date.now();
              if (relayRemoteCanvasRef.current && relayRemoteStreamRef.current) {
                const targetCanvas = relayRemoteCanvasRef.current;
                const img = new Image();
                img.onload = () => {
                  if (myGen !== generationRef.current || !relayFallbackActiveRef.current) return;
                  const ctx = targetCanvas.getContext('2d');
                  if (ctx) {
                    ctx.drawImage(img, 0, 0, targetCanvas.width, targetCanvas.height);
                  }
                };
                img.src = msg.frame;
              } else {
                setRelayRemoteImageUrl(msg.frame);
              }
              return;
            }

            if (msg.type === 'relay_audio' && typeof msg.pcm16 === 'string') {
              if (
                !relayFallbackActiveRef.current ||
                stageRef.current === 'ended' ||
                callEndedInfoRef.current
              ) {
                return;
              }
              if (typeof window !== 'undefined') {
                const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
                if (AudioCtx) {
                  try {
                    if (!relayAudioPlayCtxRef.current) {
                      relayAudioPlayCtxRef.current = new AudioCtx();
                    }
                    const playCtx = relayAudioPlayCtxRef.current;
                    if (playCtx.state === 'suspended') {
                      void playCtx.resume().catch(() => {
                        setAutoplayBlocked(true);
                      });
                    }
                    const samples = decodeBase64ToFloat32(msg.pcm16);
                    if (samples.length > 0) {
                      const sampleRate = Number(msg.sr) || 16000;
                      const audioBuffer = playCtx.createBuffer(1, samples.length, sampleRate);
                      audioBuffer.copyToChannel(new Float32Array(samples), 0);
                      const source = playCtx.createBufferSource();
                      source.buffer = audioBuffer;
                      source.connect(playCtx.destination);
                      const now = playCtx.currentTime;
                      if (
                        relayNextAudioTimeRef.current < now ||
                        relayNextAudioTimeRef.current > now + 0.35
                      ) {
                        relayNextAudioTimeRef.current = now + 0.04;
                      }
                      source.start(relayNextAudioTimeRef.current);
                      relayNextAudioTimeRef.current += audioBuffer.duration;
                    }
                  } catch {
                    // Ignorar chunk de audio malformado
                  }
                }
              }
              return;
            }

            // Indicador de escritura en tiempo real
            if (msg.type === 'typing') {
              setIsPeerTyping(Boolean(msg.is_typing));
              if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
              if (msg.is_typing) {
                typingTimerRef.current = setTimeout(() => {
                  setIsPeerTyping(false);
                }, 3000);
              }
              return;
            }

            // Estado de micrófono y cámara del otro participante
            if (msg.type === 'media_state') {
              setPeerMediaState({
                mic: msg.mic !== false,
                camera: msg.camera !== false,
              });
              return;
            }

            // Sincronización en tiempo real de Recetas y Fichas Médicas FEA
            if (msg.type === 'prescription_issued' && msg.prescription) {
              setReceivedPrescriptions((prev) => [msg.prescription, ...prev]);
              return;
            }
            if (msg.type === 'clinical_record_sealed' && msg.record) {
              setReceivedRecord(msg.record);
              return;
            }

            // Negociación WebRTC SDP con Perfect Negotiation (PATIENT = polite, DOCTOR = impolite)
            if (msg.type === 'offer' && msg.sdp) {
              if (msg.sender_ip && isPrivateIp(String(msg.sender_ip))) {
                peerLanIpRef.current = String(msg.sender_ip);
                setLanPeerIp(String(msg.sender_ip));
              }

              if (
                peerRef.current &&
                (peerRef.current.iceConnectionState === 'failed' ||
                  peerRef.current.connectionState === 'failed')
              ) {
                closePeerConnection();
                wasConnectedRef.current = false;
                iceRestartAttemptedRef.current = false;
              }
              const activePc =
                peerRef.current && peerRef.current.signalingState !== 'closed'
                  ? peerRef.current
                  : setupPeerConnection();
              if (!activePc || activePc.signalingState === 'closed') return;

              const polite = roleRef.current === 'PATIENT';
              const offerCollision =
                makingOfferRef.current || activePc.signalingState !== 'stable';
              ignoreOfferRef.current = !polite && offerCollision;
              if (ignoreOfferRef.current) {
                return;
              }

              if (patientOfferWaitTimerRef.current) {
                clearTimeout(patientOfferWaitTimerRef.current);
                patientOfferWaitTimerRef.current = null;
              }
              wantsCallRef.current = true;
              setStage('connecting');
              stageRef.current = 'connecting';
              setIceError(null);
              peerPresentRef.current = true;
              setPeerPresent(true);
              startP2pFallbackTimer(myGen);
              if (msg.sender_id) {
                activeRemotePeerIdRef.current = String(msg.sender_id);
              }

              try {
                if (offerCollision && polite) {
                  try {
                    await activePc.setLocalDescription({ type: 'rollback' });
                  } catch {
                    // Continuar si el navegador ya volvió a estado compatible
                  }
                }
                if (myGen !== generationRef.current || isPeerClosed(activePc)) return;

                // Traducir candidatos mDNS .local en el SDP entrante con la IP LAN del emisor
                const peerIp = msg.sender_ip || peerLanIpRef.current;
                let remoteOfferSdp = msg.sdp.sdp || '';
                if (peerIp && isPrivateIp(String(peerIp)) && remoteOfferSdp.includes('.local')) {
                  remoteOfferSdp = remoteOfferSdp.replace(/([\w.-]+\.local)/g, String(peerIp));
                }
                const remoteOfferDesc = new RTCSessionDescription({
                  type: msg.sdp.type,
                  sdp: remoteOfferSdp,
                });

                await activePc.setRemoteDescription(remoteOfferDesc);
                if (myGen !== generationRef.current || isPeerClosed(activePc)) return;

                await drainPendingIceCandidates(activePc);
                if (myGen !== generationRef.current || isPeerClosed(activePc)) return;

                const answer = await activePc.createAnswer();
                if (myGen !== generationRef.current || isPeerClosed(activePc)) return;

                // Traducir candidatos locales .local en la respuesta SDP con nuestra IP LAN
                const myIp = myLanIpRef.current || detectHostnameLanIp();
                let answerSdp = answer.sdp || '';
                if (myIp && isPrivateIp(myIp) && answerSdp.includes('.local')) {
                  answerSdp = answerSdp.replace(/([\w.-]+\.local)/g, myIp);
                }
                const finalAnswer = { type: answer.type, sdp: answerSdp };

                await activePc.setLocalDescription(finalAnswer);
                if (myGen !== generationRef.current || isPeerClosed(activePc)) return;

                broadcastEvent('answer', {
                  sdp: activePc.localDescription || finalAnswer,
                  sender_ip: myIp || undefined,
                  is_lan: Boolean(myIp && isPrivateIp(myIp)),
                });
                broadcastEvent('media_state', {
                  mic: micEnabledRef.current,
                  camera: cameraEnabledRef.current,
                });
              } catch (err) {
                console.warn('Error negociando oferta WebRTC:', err);
              }
              return;
            }

            if (msg.type === 'answer' && msg.sdp) {
              if (msg.sender_ip && isPrivateIp(String(msg.sender_ip))) {
                peerLanIpRef.current = String(msg.sender_ip);
                setLanPeerIp(String(msg.sender_ip));
              }
              const activePc = peerRef.current;
              if (activePc && activePc.signalingState === 'have-local-offer') {
                try {
                  const peerIp = msg.sender_ip || peerLanIpRef.current;
                  let remoteAnswerSdp = msg.sdp.sdp || '';
                  if (peerIp && isPrivateIp(String(peerIp)) && remoteAnswerSdp.includes('.local')) {
                    remoteAnswerSdp = remoteAnswerSdp.replace(/([\w.-]+\.local)/g, String(peerIp));
                  }
                  const remoteAnswerDesc = new RTCSessionDescription({
                    type: msg.sdp.type,
                    sdp: remoteAnswerSdp,
                  });
                  await activePc.setRemoteDescription(remoteAnswerDesc);
                  if (myGen !== generationRef.current) return;
                  await drainPendingIceCandidates(activePc);
                } catch (err) {
                  console.warn('Error aplicando answer WebRTC:', err);
                }
              }
              return;
            }

            if (msg.type === 'ice-candidate' && msg.candidate) {
              if (ignoreOfferRef.current) {
                return;
              }
              const peerIp = msg.sender_ip || peerLanIpRef.current;
              if (peerIp && isPrivateIp(String(peerIp))) {
                peerLanIpRef.current = String(peerIp);
                setLanPeerIp(String(peerIp));
              }

              const enqueueOrAdd = async (candidateObj: any) => {
                if (peerRef.current && peerRef.current.remoteDescription?.type) {
                  try {
                    await peerRef.current.addIceCandidate(new RTCIceCandidate(candidateObj));
                  } catch (err) {
                    if (!ignoreOfferRef.current) {
                      console.warn('Error agregando candidato ICE recibido:', err);
                    }
                  }
                } else {
                  pendingIceCandidatesRef.current.push(candidateObj);
                }
              };

              // 1. Aplicar candidato entrante estándar
              void enqueueOrAdd(msg.candidate);

              // 2. Si el candidato contiene .local y conocemos la IP LAN del par remoto,
              // sintetizar y aplicar inmediatamente el candidato LAN directo
              if (
                peerIp &&
                isPrivateIp(String(peerIp)) &&
                typeof msg.candidate.candidate === 'string' &&
                msg.candidate.candidate.includes('.local')
              ) {
                const lanCandidateStr = msg.candidate.candidate.replace(
                  /[\w.-]+\.local\b/g,
                  String(peerIp)
                );
                void enqueueOrAdd({
                  ...msg.candidate,
                  candidate: lanCandidateStr,
                });
              }
              return;
            }

            if (msg.type === 'chat_message' && msg.id && msg.text) {
              setIsPeerTyping(false);
              setMessages((prev) => {
                if (prev.some((m) => m.id === msg.id)) return prev;
                return [
                  ...prev,
                  {
                    id: String(msg.id),
                    sender_id: String(msg.sender_id || 'remote'),
                    sender_name: String(
                      msg.sender_name || (msg.role === 'DOCTOR' ? 'Médico RNPI' : 'Paciente')
                    ),
                    role: msg.role === 'DOCTOR' ? 'DOCTOR' : 'PATIENT',
                    text: String(msg.text),
                    timestamp: String(msg.timestamp || new Date().toISOString()),
                  },
                ];
              });
            }
          } catch (err) {
            console.warn('Error procesando mensaje WebSocket:', err);
          }
        };

        ws.onerror = () => {
          if (myGen !== generationRef.current || wsRef.current !== ws) return;
          setIceError(
            'Error de conexión con el servidor de señalización WebRTC. Verifique la red e intente reintentar.'
          );
          if (signalingStatusRef.current !== 'connected') {
            setSignalingStatus('closed');
            signalingStatusRef.current = 'closed';
          }
        };

        ws.onclose = () => {
          if (myGen !== generationRef.current || wsRef.current !== ws) return;
          wsRef.current = null;
          if (pingIntervalRef.current) {
            clearInterval(pingIntervalRef.current);
            pingIntervalRef.current = null;
          }
          setSignalingStatus('closed');
          signalingStatusRef.current = 'closed';
          if (stageRef.current !== 'ended' && !callEndedInfoRef.current && !remoteConnectedRef.current) {
            setIceError((prev) =>
              prev ||
              'La conexión con la sala de señalización se cerró inesperadamente. Presione "Reintentar Conexión WebRTC".'
            );
          }
        };
      } catch (err) {
        console.error('Error conectando señalización WebRTC:', err);
        setSignalingStatus('closed');
        signalingStatusRef.current = 'closed';
        setIceError(
          'No fue posible abrir el canal de señalización WebSocket de la sala de telemedicina.'
        );
      }
    },
    [
      activateMediaRelay,
      broadcastEvent,
      clearIceTimers,
      closePeerConnection,
      createAndSendOffer,
      drainPendingIceCandidates,
      initLocalMedia,
      resolveIceServers,
      schedulePatientOfferNudge,
      sendPresenceAckOnce,
      sendRequestCallDebounced,
      setupPeerConnection,
      startP2pFallbackTimer,
      stopMediaRelay,
    ]
  );

  const joinWaitingRoom = useCallback(async () => {
    const myGen = generationRef.current;
    await initLocalMedia();
    if (myGen !== generationRef.current) return;

    if (!wantsCallRef.current) {
      setStage('waiting');
      stageRef.current = 'waiting';
    }
    await connectSignaling(false);
  }, [connectSignaling, initLocalMedia]);

  const admitAndConnect = useCallback(async () => {
    await connectSignaling(true);
  }, [connectSignaling]);

  const restartConnection = useCallback(async () => {
    clearIceTimers();
    stopMediaRelay();
    setIceError(null);
    setCallEndedInfo(null);
    callEndedInfoRef.current = null;
    setRemoteConnected(false);
    remoteConnectedRef.current = false;
    setAutoplayBlocked(false);
    setIceConnectionState('new');
    setLanDirectActive(false);
    setLanPeerIp(null);
    peerLanIpRef.current = null;

    wasConnectedRef.current = false;
    iceRestartAttemptedRef.current = false;
    iceServersRef.current = null;
    activeRemotePeerIdRef.current = null;
    lastOfferPeerIdRef.current = null;
    lastOfferAtRef.current = 0;

    p2pRemoteStreamRef.current = null;
    remoteStreamRef.current = null;
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }

    closePeerConnection();

    if (wsRef.current && wsRef.current.readyState !== WebSocket.OPEN) {
      const ws = wsRef.current;
      ws.onopen = null;
      ws.onmessage = null;
      ws.onerror = null;
      ws.onclose = null;
      try {
        ws.close();
      } catch {
        // Ignore
      }
      wsRef.current = null;
    }

    await connectSignaling(true);
  }, [clearIceTimers, closePeerConnection, connectSignaling, stopMediaRelay]);

  const toggleMic = useCallback(() => {
    const next = !micEnabledRef.current;
    micEnabledRef.current = next;
    setMicEnabled(next);
    localStreamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = next;
    });
    broadcastEvent('media_state', { mic: next, camera: cameraEnabledRef.current });
  }, [broadcastEvent]);

  const toggleCamera = useCallback(() => {
    const next = !cameraEnabledRef.current;
    cameraEnabledRef.current = next;
    setCameraEnabled(next);
    localStreamRef.current?.getVideoTracks().forEach((track) => {
      track.enabled = next;
    });
    broadcastEvent('media_state', { mic: micEnabledRef.current, camera: next });
  }, [broadcastEvent]);

  const sendChatMessage = useCallback(
    (text: string, senderName?: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      const currentRole = roleRef.current;
      const defaultName = currentRole === 'DOCTOR' ? 'Médico RNPI' : 'Paciente';
      const msg: ChatMessage = {
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        sender_id: peerIdRef.current,
        sender_name: senderName || defaultName,
        role: currentRole,
        text: trimmed,
        timestamp: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, msg]);
      sendTyping(false);
      broadcastEvent('chat_message', { ...msg });
    },
    [broadcastEvent, sendTyping]
  );

  const clearChat = useCallback(() => {
    setMessages([]);
  }, []);

  const leaveRoom = useCallback(() => {
    const currentRole = roleRef.current;
    const wsToFlush = wsRef.current;

    // 1. Detener relay primero para vaciar el canal de video/audio
    stopMediaRelay();
    clearIceTimers();
    closePeerConnection();

    if (wsToFlush && wsToFlush.readyState === WebSocket.OPEN) {
      try {
        wsToFlush.send(
          JSON.stringify({
            type: 'call_ended',
            room: roomTokenRef.current,
            sender_id: peerIdRef.current,
            sender_role: currentRole,
            reason: 'user_hung_up',
            timestamp: new Date().toISOString(),
          })
        );
      } catch {
        // Ignore send failure when leaving
      }
      wsToFlush.onopen = null;
      wsToFlush.onmessage = null;
      wsToFlush.onerror = null;
      wsToFlush.onclose = null;
      wsRef.current = null;
      setTimeout(() => {
        try {
          wsToFlush.close();
        } catch {
          // Ignore close error
        }
      }, 500);
    }

    cleanup();
    setStage('ended');
    stageRef.current = 'ended';
    const info: CallEndedInfo = {
      endedBy: currentRole,
      reason: 'user_hung_up',
      timestamp: new Date().toISOString(),
    };
    setCallEndedInfo(info);
    callEndedInfoRef.current = info;
  }, [cleanup, clearIceTimers, closePeerConnection, stopMediaRelay]);

  const resetCallEnded = useCallback(() => {
    clearIceTimers();
    stopMediaRelay();
    setCallEndedInfo(null);
    callEndedInfoRef.current = null;
    setIceError(null);
    wasConnectedRef.current = false;
    iceRestartAttemptedRef.current = false;
    wantsCallRef.current = false;
    setStage('waiting');
    stageRef.current = 'waiting';
    setRemoteConnected(false);
    remoteConnectedRef.current = false;
    setAutoplayBlocked(false);
    p2pRemoteStreamRef.current = null;
    remoteStreamRef.current = null;
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }
  }, [clearIceTimers, stopMediaRelay]);

  // Ciclo de vida limpio para React StrictMode y cambios de roomToken / role
  useEffect(() => {
    peerIdRef.current = createPeerId(role);
    roleRef.current = role;
    roomTokenRef.current = roomToken;
    iceServersRef.current = null;

    setStage('waiting');
    stageRef.current = 'waiting';
    setSignalingStatus('idle');
    signalingStatusRef.current = 'idle';
    setIceConnectionState('new');
    setRemoteConnected(false);
    remoteConnectedRef.current = false;
    setPatientWaiting(false);
    peerPresentRef.current = false;
    setPeerPresent(false);
    setRelayFallbackActive(false);
    setRelayRemoteImageUrl(null);
    setLanDirectActive(false);
    setLanPeerIp(null);
    peerLanIpRef.current = null;
    setCallEndedInfo(null);
    callEndedInfoRef.current = null;
    setIceError(null);
    setErrorMessage(null);
    setAutoplayBlocked(false);
    setMediaMode('pending');

    return () => {
      cleanup();
    };
  }, [roomToken, role, cleanup]);

  // Garantizar enlace srcObject + .play() tras montajes diferidos o cambios de estado
  useEffect(() => {
    attachStreams();
  }, [attachStreams, stage, remoteConnected, mediaMode, role, relayFallbackActive]);

  return {
    stage,
    micEnabled,
    cameraEnabled,
    encryptionCipher: relayFallbackActive
      ? 'TLS 1.3 WebSocket E2E Relay (Modo CGNAT/4G)'
      : lanDirectActive
      ? 'DTLS-SRTP (AES-128-GCM LAN Directa)'
      : 'DTLS-SRTP (AES-128-GCM P2P)',
    signalingStatus,
    iceConnectionState,
    remoteConnected,
    patientWaiting,
    isPeerTyping,
    peerMediaState,
    liveLatencyMs,
    receivedPrescriptions,
    receivedRecord,
    errorMessage,
    messages,
    callEndedInfo,
    mediaMode,
    autoplayBlocked,
    iceError,
    peerPresent,
    relayFallbackActive,
    relayRemoteImageUrl,
    lanDirectActive,
    lanPeerIp,
    localVideoRef,
    remoteVideoRef,
    joinWaitingRoom,
    admitAndConnect,
    toggleMic,
    toggleCamera,
    leaveRoom,
    resetCallEnded,
    sendChatMessage,
    sendTyping,
    broadcastEvent,
    clearChat,
    resumeRemotePlayback,
    restartConnection,
    attachStreams,
  };
}
