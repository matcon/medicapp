'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  CalendarBlank,
  Clock,
  Stethoscope,
  VideoCamera,
  WarningCircle,
  CheckCircle,
  ArrowLeft,
} from '@phosphor-icons/react';
import Link from 'next/link';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface Doctor {
  provider_id: string;
  full_name: string;
  specialty: string;
  telemedicine_enabled: boolean;
  consultation_fee_clp: number | null;
}

interface Clinic {
  id: string;
  name: string;
  commune: string;
  address: string | null;
  telemedicine_enabled: boolean;
  slug: string;
  doctors: Doctor[];
}

interface Slot {
  slot_start: string;
  slot_end: string;
  available: boolean;
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function AgendaPage() {
  const params = useParams();
  const slug = params.slug as string;

  const [clinic, setClinic] = useState<Clinic | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Booking flow
  const [selectedDoctor, setSelectedDoctor] = useState<Doctor | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const [patientEmail, setPatientEmail] = useState('');
  const [patientName, setPatientName] = useState('');
  const [booking, setBooking] = useState(false);
  const [booked, setBooked] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const [roomToken, setRoomToken] = useState('');

  useEffect(() => {
    fetch(`/api/v1/agenda/${encodeURIComponent(slug)}`)
      .then(r => r.ok ? r.json() : Promise.reject('Clínica no encontrada'))
      .then(setClinic)
      .catch(() => setError('No se encontró la clínica. Verifica el link.'))
      .finally(() => setLoading(false));
  }, [slug]);

  async function handleSelectDoctor(doctor: Doctor) {
    setSelectedDoctor(doctor);
    setSelectedSlot(null);
    setSlots([]);
    setSlotsLoading(true);
    const from = new Date().toISOString();
    const to = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    try {
      const res = await fetch(`/api/v1/doctors/${doctor.provider_id}/slots?from=${from}&to=${to}`);
      const data: Slot[] = await res.json();
      setSlots(data.filter(s => s.available));
    } catch {
      setSlots([]);
    } finally {
      setSlotsLoading(false);
    }
  }

  async function handleBook() {
    if (!selectedDoctor || !selectedSlot || !patientEmail || !patientName) return;
    setBooking(true);
    setBookingError('');
    try {
      const res = await fetch('/api/v1/agenda/book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider_id: selectedDoctor.provider_id,
          slot_start: selectedSlot.slot_start,
          slot_end: selectedSlot.slot_end,
          patient_name: patientName,
          patient_email: patientEmail,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error((err as { error?: string }).error || 'No se pudo reservar la hora.');
      }
      const data = await res.json() as { webrtc_room_token: string };
      setRoomToken(data.webrtc_room_token);
      setBooked(true);
    } catch (e) {
      setBookingError(e instanceof Error ? e.message : 'Error al reservar.');
    } finally {
      setBooking(false);
    }
  }

  // ---------------------------------------------------------------------------
  // Renders
  // ---------------------------------------------------------------------------

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center">
      <Clock className="animate-spin text-primary" size={32} weight="bold" />
    </div>
  );

  if (error) return (
    <div className="min-h-screen flex items-center justify-center p-6 text-center">
      <div className="space-y-3">
        <WarningCircle size={40} className="text-red-500 mx-auto" />
        <p className="font-medium text-content">{error}</p>
        <Link href="/" className="text-sm text-primary hover:underline flex items-center justify-center gap-1">
          <ArrowLeft size={14} /> Volver al inicio
        </Link>
      </div>
    </div>
  );

  if (booked) return (
    <div className="min-h-screen flex items-center justify-center p-6 text-center">
      <div className="space-y-4 max-w-md w-full">
        <CheckCircle size={48} className="text-green-600 mx-auto" />
        <h2 className="text-xl font-bold text-content">¡Hora reservada!</h2>
        <p className="text-content-muted text-sm">
          Tu consulta con <strong>{selectedDoctor?.full_name}</strong> está agendada para el{' '}
          <strong>{selectedSlot && new Date(selectedSlot.slot_start).toLocaleString('es-CL')}</strong>.
        </p>

        {roomToken && (
          <div className="bg-green-50 border border-green-300 rounded-lg p-4 text-left space-y-2">
            <p className="text-xs font-semibold text-green-900">🔗 Link de tu teleconsulta</p>
            <div className="flex gap-2 items-center">
              <input
                readOnly
                className="input text-xs flex-1 font-mono"
                value={`${typeof window !== 'undefined' ? window.location.origin : ''}/teleconsulta/${roomToken}`}
              />
              <button
                className="btn-secondary text-xs px-2 py-1 shrink-0"
                onClick={() => navigator.clipboard.writeText(`${window.location.origin}/teleconsulta/${roomToken}`)}
              >
                Copiar
              </button>
            </div>
            <a
              href={`/teleconsulta/${roomToken}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary text-xs w-full text-center block mt-2"
            >
              Entrar a la sala ahora →
            </a>
          </div>
        )}

        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-blue-800">
          <p className="font-semibold mb-1">📧 Simulación de correo</p>
          <p>En producción, este link llegaría al correo <strong>{patientEmail}</strong>.</p>
        </div>
        <button className="btn-secondary w-full" onClick={() => { setBooked(false); setRoomToken(''); setSelectedSlot(null); setSelectedDoctor(null); }}>
          Agendar otra hora
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-surface-muted">
      {/* Header clínica */}
      <header className="bg-surface border-b border-border px-6 py-5">
        <div className="max-w-3xl mx-auto">
          <p className="text-xs text-content-muted uppercase tracking-wide mb-1">Agenda en línea</p>
          <h1 className="text-2xl font-bold text-content">{clinic!.name}</h1>
          <p className="text-sm text-content-muted mt-0.5">{clinic!.commune}{clinic!.address ? ` · ${clinic!.address}` : ''}</p>
          {clinic!.telemedicine_enabled && (
            <span className="inline-flex items-center gap-1 mt-2 text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
              <VideoCamera size={12} /> Telemedicina disponible
            </span>
          )}
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-8 space-y-8">

        {/* Paso 1: Seleccionar médico */}
        <section>
          <h2 className="text-base font-semibold text-content mb-3">1. Selecciona un profesional</h2>
          {clinic!.doctors.length === 0 ? (
            <p className="text-content-muted text-sm">Esta clínica aún no tiene profesionales disponibles.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {clinic!.doctors.map(doc => (
                <button
                  key={doc.provider_id}
                  onClick={() => handleSelectDoctor(doc)}
                  className={`text-left p-4 rounded-lg border transition-all ${
                    selectedDoctor?.provider_id === doc.provider_id
                      ? 'border-primary bg-primary/5 ring-1 ring-primary'
                      : 'border-border bg-surface hover:border-primary/50'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <Stethoscope size={20} className="text-primary mt-0.5 shrink-0" weight="duotone" />
                    <div>
                      <p className="font-medium text-content text-sm">{doc.full_name}</p>
                      <p className="text-xs text-content-muted">{doc.specialty || 'Medicina General'}</p>
                      {doc.consultation_fee_clp && (
                        <p className="text-xs text-content mt-1">
                          ${doc.consultation_fee_clp.toLocaleString('es-CL')} CLP
                        </p>
                      )}
                      {doc.telemedicine_enabled && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] text-blue-600 mt-1">
                          <VideoCamera size={10} /> Telemedicina
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Paso 2: Seleccionar hora */}
        {selectedDoctor && (
          <section>
            <h2 className="text-base font-semibold text-content mb-3">2. Selecciona una hora</h2>
            {slotsLoading ? (
              <p className="text-content-muted text-sm">Cargando disponibilidad…</p>
            ) : slots.length === 0 ? (
              <p className="text-content-muted text-sm">Sin horas disponibles esta semana.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {slots.slice(0, 20).map(slot => (
                  <button
                    key={slot.slot_start}
                    onClick={() => setSelectedSlot(slot)}
                    className={`px-3 py-1.5 rounded-lg border text-sm transition-all ${
                      selectedSlot?.slot_start === slot.slot_start
                        ? 'border-primary bg-primary text-white'
                        : 'border-border bg-surface hover:border-primary/50'
                    }`}
                  >
                    <CalendarBlank size={12} className="inline mr-1" />
                    {new Date(slot.slot_start).toLocaleString('es-CL', {
                      weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
                    })}
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Paso 3: Datos del paciente */}
        {selectedSlot && (
          <section>
            <h2 className="text-base font-semibold text-content mb-3">3. Tus datos</h2>
            <div className="bg-surface rounded-lg border border-border p-4 space-y-3 max-w-md">
              <div>
                <label className="text-xs font-medium text-content-muted">Nombre completo</label>
                <input
                  className="input w-full mt-1"
                  placeholder="Juan Pérez"
                  value={patientName}
                  onChange={e => setPatientName(e.target.value)}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-content-muted">Correo Gmail</label>
                <input
                  className="input w-full mt-1"
                  type="email"
                  placeholder="tu@gmail.com"
                  value={patientEmail}
                  onChange={e => setPatientEmail(e.target.value)}
                />
                <p className="text-xs text-content-muted mt-1">
                  El link de la teleconsulta llegará a este correo (simulado en demo).
                </p>
              </div>

              {bookingError && (
                <p className="text-xs text-red-600 flex items-center gap-1">
                  <WarningCircle size={13} /> {bookingError}
                </p>
              )}

              <button
                className="btn-primary w-full"
                onClick={handleBook}
                disabled={booking || !patientName || !patientEmail}
              >
                {booking ? 'Reservando…' : 'Confirmar hora'}
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
