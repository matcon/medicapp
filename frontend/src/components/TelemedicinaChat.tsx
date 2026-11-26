'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ChatCircleText,
  DownloadSimple,
  LockKey,
  PaperPlaneRight,
  ShieldCheck,
  Stethoscope,
  Trash,
  User,
  Sparkle,
} from '@phosphor-icons/react';
import { ChatMessage, ParticipantRole } from '@/lib/useWebRTC';

interface TelemedicinaChatProps {
  messages: ChatMessage[];
  currentRole: ParticipantRole;
  currentUserName: string;
  isPeerTyping?: boolean;
  onSendMessage: (text: string, senderName?: string) => void;
  onTyping?: (isTyping: boolean) => void;
  onClearChat?: () => void;
  roomToken: string;
  isCallConnected: boolean;
}

const QUICK_CHIPS_DOCTOR = [
  '¿Desde cuándo presenta estos síntomas?',
  'Por favor respire profundo y mantenga la calma.',
  'Le enviaré la receta electrónica firmada.',
  'Entendido, revisaremos el tratamiento.',
];

const QUICK_CHIPS_PATIENT = [
  'Entendido, Doctor.',
  'El dolor comenzó hace 2 días.',
  'No presento alergias conocidas a medicamentos.',
  'Tengo la receta anterior a mano.',
];

function playMessageChime() {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  } catch {}
}

export function TelemedicinaChat({
  messages,
  currentRole,
  currentUserName,
  isPeerTyping = false,
  onSendMessage,
  onTyping,
  onClearChat,
  roomToken,
  isCallConnected,
}: TelemedicinaChatProps) {
  const [inputText, setInputText] = useState('');
  const [copiedNotice, setCopiedNotice] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const prevMessagesCountRef = useRef<number>(messages.length);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Reproducir chime cuando llega un nuevo mensaje del otro participante
  useEffect(() => {
    if (messages.length > prevMessagesCountRef.current) {
      const lastMsg = messages[messages.length - 1];
      if (lastMsg && lastMsg.role !== currentRole) {
        playMessageChime();
      }
    }
    prevMessagesCountRef.current = messages.length;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, currentRole]);

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    setInputText(e.target.value);
    if (onTyping) {
      onTyping(true);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        onTyping(false);
      }, 1500);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed) return;
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    onTyping?.(false);
    onSendMessage(trimmed, currentUserName);
    setInputText('');
  }

  function handleSelectChip(chip: string) {
    onSendMessage(chip, currentUserName);
  }

  function handleDownloadTranscript() {
    if (messages.length === 0) return;
    const header = [
      `=======================================================`,
      `MedicApp — Transcripción Confidencial de Teleconsulta`,
      `Sala WebRTC: ${roomToken}`,
      `Fecha de exportación: ${new Date().toLocaleString('es-CL')}`,
      `Aviso legal: Comunicación médica confidencial (Ley 20.584 y Ley 21.719).`,
      `Destrucción automática al finalizar la sesión sin persistencia.`,
      `=======================================================\n`,
    ].join('\n');

    const body = messages
      .map(
        (m) =>
          `[${new Date(m.timestamp).toLocaleTimeString('es-CL')}] ${m.sender_name} (${m.role}):\n${m.text}\n`
      )
      .join('\n');

    const blob = new Blob([header + body], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `medicapp-chat-${roomToken}-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    setCopiedNotice(true);
    setTimeout(() => setCopiedNotice(false), 3000);
  }

  const chips = currentRole === 'DOCTOR' ? QUICK_CHIPS_DOCTOR : QUICK_CHIPS_PATIENT;

  return (
    <div className="flex h-full flex-col rounded-card border border-slate-200 bg-white shadow-clinical-sm overflow-hidden">
      {/* Cabecera del Chat con Badges Normativos y Estado P2P */}
      <div className="border-b border-slate-200 bg-slate-50/80 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-slate-900">
            <span className="flex h-7 w-7 items-center justify-center rounded-control bg-sky-100 text-medical-blue">
              <ChatCircleText size={16} weight="bold" />
            </span>
            <div>
              <h3 className="text-sm font-bold flex items-center gap-2">
                Chat en Tiempo Real
                <span className="inline-block h-2 w-2 rounded-full bg-emerald-500 animate-pulse" title="Sincronización activa" />
              </h3>
            </div>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                isCallConnected
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-teal-50 text-teal-700 border border-teal-200'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isCallConnected ? 'bg-emerald-500 animate-pulse' : 'bg-teal-500'
                }`}
              />
              {isCallConnected ? 'P2P Activo' : 'En Línea'}
            </span>
          </div>

          <div className="flex items-center gap-1">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleDownloadTranscript}
                title="Descargar transcripción de la consulta"
                className="inline-flex items-center gap-1 rounded-control border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 shadow-xs"
              >
                <DownloadSimple size={14} weight="bold" />
                <span className="hidden sm:inline">Exportar</span>
              </button>
            )}
            {onClearChat && messages.length > 0 && (
              <button
                type="button"
                onClick={onClearChat}
                title="Limpiar historial en memoria"
                className="rounded-control border border-slate-200 bg-white p-1 text-xs text-slate-400 hover:bg-red-50 hover:text-red-600 shadow-xs"
              >
                <Trash size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Banner de Privacidad por Diseño (Ley 21.719 / Secreto Médico) */}
        <div className="mt-2 flex items-start gap-1.5 rounded-control bg-teal-50 border border-teal-200/70 p-2 text-[11px] text-teal-900 leading-snug">
          <LockKey size={14} weight="bold" className="mt-0.5 shrink-0 text-medical-teal" />
          <span>
            <strong>Privacidad por Diseño (Ley 21.719):</strong> Cifrado de extremo a extremo en memoria volátil. Se destruye al finalizar la sesión.
          </span>
        </div>
      </div>

      {copiedNotice && (
        <div className="bg-emerald-600 px-3 py-1.5 text-center text-xs font-semibold text-white">
          ✓ Transcripción descargada exitosamente (.txt)
        </div>
      )}

      {/* Área de Mensajes */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[220px] max-h-[380px] bg-slate-50/40">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center p-6 text-center text-slate-400">
            <ChatCircleText size={32} weight="light" className="text-slate-300 mb-2" />
            <p className="text-xs font-medium">Inicie la conversación clínica por texto.</p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Ideal para compartir indicaciones, nombres de medicamentos o dudas inmediatas.
            </p>
          </div>
        ) : (
          messages.map((m) => {
            const isMine = m.role === currentRole;
            return (
              <div
                key={m.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div className="flex items-center gap-1.5 text-[10px] text-slate-500 mb-1">
                  <span className="font-semibold text-slate-700">
                    {isMine ? 'Tú' : m.sender_name}
                  </span>
                  <span>·</span>
                  <span className="text-[9px] uppercase font-bold text-teal-800">
                    {m.role === 'DOCTOR' ? 'Médico RNPI' : 'Paciente'}
                  </span>
                  <span>·</span>
                  <span>{new Date(m.timestamp).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}</span>
                </div>

                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs shadow-xs leading-relaxed ${
                    isMine
                      ? 'bg-medical-teal text-white rounded-tr-xs'
                      : 'bg-white text-slate-900 border border-slate-200 rounded-tl-xs'
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words">{m.text}</p>
                </div>
              </div>
            );
          })
        )}

        {/* Indicador de escritura del otro participante */}
        {isPeerTyping && (
          <div className="flex items-center gap-2 text-xs text-slate-500 italic px-3 py-1.5 bg-slate-100 rounded-full w-fit animate-fade-in">
            <span className="flex gap-1 items-center">
              <span className="h-1.5 w-1.5 rounded-full bg-medical-teal animate-bounce" style={{ animationDelay: '0ms' }} />
              <span className="h-1.5 w-1.5 rounded-full bg-medical-teal animate-bounce" style={{ animationDelay: '150ms' }} />
              <span className="h-1.5 w-1.5 rounded-full bg-medical-teal animate-bounce" style={{ animationDelay: '300ms' }} />
            </span>
            <span className="text-[11px]">
              {currentRole === 'DOCTOR' ? 'El paciente está escribiendo...' : 'El médico está escribiendo...'}
            </span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Chips Rápidos Clínicos */}
      <div className="border-t border-slate-100 bg-white px-3 py-2">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[11px] no-scrollbar">
          <span className="text-[10px] font-bold uppercase text-slate-400 shrink-0 flex items-center gap-0.5">
            <Sparkle size={12} className="text-amber-500" />
            Rápidas:
          </span>
          {chips.map((chip, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => handleSelectChip(chip)}
              className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-700 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-900 transition-colors"
            >
              {chip}
            </button>
          ))}
        </div>
      </div>

      {/* Formulario de Envío */}
      <form onSubmit={handleSubmit} className="border-t border-slate-200 bg-slate-50 p-2.5 flex items-center gap-2">
        <input
          type="text"
          value={inputText}
          onChange={handleInputChange}
          onBlur={() => onTyping?.(false)}
          placeholder={`Escribe un mensaje seguro como ${currentRole === 'DOCTOR' ? 'Médico' : 'Paciente'}...`}
          className="flex-1 min-h-[42px] rounded-control border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue"
        />
        <button
          type="submit"
          disabled={!inputText.trim()}
          aria-label="Enviar mensaje"
          className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-control bg-medical-teal text-white shadow-xs hover:bg-teal-700 disabled:opacity-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue"
        >
          <PaperPlaneRight size={18} weight="bold" />
        </button>
      </form>
    </div>
  );
}
