'use client';

import { useEffect, useState, useMemo } from 'react';
import {
  CalendarCheck,
  CheckCircle,
  Clock,
  CurrencyDollar,
  MagnifyingGlass,
  MapPin,
  Pulse,
  SealCheck,
  Star,
  Stethoscope,
  VideoCamera,
  X,
} from '@phosphor-icons/react';
import {
  DoctorProfile,
  DoctorSlot,
  Specialty,
  medicAppApi,
} from '@/lib/api';
import { SlotBookingModal } from '@/components/SlotBookingModal';
import { DoctorAvatar } from '@/components/DoctorAvatar';

type FonasaTramo = 'A' | 'B' | 'C' | 'D' | 'ISAPRE';

function formatSlotTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-CL', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function formatClp(amount: number): string {
  return new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
    maximumFractionDigits: 0,
  }).format(amount);
}

// Cálculo de copago según arancel y tramo Fonasa / Isapre
function calculateCopay(basePrice: number, tramo: FonasaTramo): { copay: number; label: string; discountPct: number } {
  switch (tramo) {
    case 'A':
      return { copay: 0, label: '100% Bonificado (Copago Cero)', discountPct: 100 };
    case 'B':
      return { copay: 0, label: '100% Gratuidad MAI', discountPct: 100 };
    case 'C': {
      const copay = Math.round(basePrice * 0.1);
      return { copay, label: '90% Bonificación Fonasa C', discountPct: 90 };
    }
    case 'D': {
      const copay = Math.round(basePrice * 0.2);
      return { copay, label: '80% Bonificación Fonasa D', discountPct: 80 };
    }
    case 'ISAPRE':
    default:
      return { copay: basePrice, label: 'Arancel Convenio Isapre / Particular', discountPct: 0 };
  }
}

export default function DirectorioPage() {
  const [specialties, setSpecialties] = useState<Specialty[]>([]);
  const [doctors, setDoctors] = useState<DoctorProfile[]>([]);
  const [selectedSpecialty, setSelectedSpecialty] = useState<string>('');
  const [telemedicineOnly, setTelemedicineOnly] = useState<boolean>(false);
  const [query, setQuery] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedTramo, setSelectedTramo] = useState<FonasaTramo>('B');
  const [bookingTarget, setBookingTarget] = useState<{
    doctor: DoctorProfile;
    slot: DoctorSlot;
  } | null>(null);

  useEffect(() => {
    let active = true;
    medicAppApi.listSpecialties().then((data) => {
      if (active) setSpecialties(data);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    function fetchDoctors(isInitial: boolean) {
      if (isInitial) setLoading(true);
      medicAppApi
        .listDoctors({
          specialty_id: selectedSpecialty || undefined,
          telemedicine_only: telemedicineOnly,
          query: query.trim() || undefined,
        })
        .then((data) => {
          if (active) setDoctors(data);
        })
        .finally(() => {
          if (active && isInitial) setLoading(false);
        });
    }

    fetchDoctors(true);

    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        fetchDoctors(false);
      }
    }, 4000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [selectedSpecialty, telemedicineOnly, query]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Header del Directorio */}
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between border-b border-slate-200 pb-8">
        <div className="max-w-[65ch]">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-medical-teal">
              <SealCheck size={16} weight="bold" />
              <span>Registro Nacional de Prestadores Individuales (RNPI)</span>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Disponibilidad en Tiempo Real</span>
            </div>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Directorio de Especialistas Acreditados
          </h1>
          <p className="mt-2 text-base text-slate-600">
            Consulta disponibilidad en tiempo real por especialidad y reserva tu hora sin cruces ni filas de espera.
          </p>
        </div>

        {/* Selector Global de Previsión para cálculo de copago */}
        <div className="rounded-card border border-slate-200 bg-white p-3.5 shadow-clinical-sm">
          <label htmlFor="selector-prevision-global" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
            Simular Copago según Previsión:
          </label>
          <div className="flex flex-wrap gap-1.5" id="selector-prevision-global">
            {(['A', 'B', 'C', 'D', 'ISAPRE'] as FonasaTramo[]).map((tramo) => (
              <button
                key={tramo}
                type="button"
                onClick={() => setSelectedTramo(tramo)}
                className={`rounded-control px-2.5 py-1 text-xs font-bold transition-all ${
                  selectedTramo === tramo
                    ? 'bg-medical-teal text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tramo === 'ISAPRE' ? 'Isapre' : `Fonasa ${tramo}`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Barra de Filtros con Glassmorphism y Microinteracciones */}
      <section
        aria-label="Filtros de búsqueda médica"
        className="mt-8 rounded-card border border-slate-200 bg-white/95 p-5 shadow-clinical-sm backdrop-blur-md"
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
          {/* Búsqueda por texto */}
          <div className="flex flex-col gap-1.5 md:col-span-5">
            <label htmlFor="dir-search" className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Buscar Médico, Comuna o Código RNPI
            </label>
            <div className="relative">
              <MagnifyingGlass
                size={18}
                weight="bold"
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                id="dir-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ej. Dr. Contreras, Chillán, o RNPI-482910..."
                className="min-h-[44px] w-full rounded-control border border-slate-300 bg-slate-50/50 pl-10 pr-9 text-sm text-slate-900 placeholder-slate-400 transition-colors focus:border-medical-blue focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
                >
                  <X size={16} />
                </button>
              )}
            </div>
          </div>

          {/* Selector Especialidad DEIS */}
          <div className="flex flex-col gap-1.5 md:col-span-4">
            <label htmlFor="dir-specialty" className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Especialidad DEIS (MINSAL)
            </label>
            <select
              id="dir-specialty"
              value={selectedSpecialty}
              onChange={(e) => setSelectedSpecialty(e.target.value)}
              className="min-h-[44px] rounded-control border border-slate-300 bg-slate-50/50 px-3 text-sm text-slate-900 transition-colors focus:border-medical-blue focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue"
            >
              <option value="">Todas las especialidades DEIS</option>
              {specialties.map((sp) => (
                <option key={sp.id} value={sp.id}>
                  {sp.name} (Cód. {sp.code_deis})
                </option>
              ))}
            </select>
          </div>

          {/* Toggle Solo Telemedicina */}
          <div className="flex items-center md:col-span-3">
            <label
              htmlFor="dir-telemed"
              className={`inline-flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-control border px-4 text-sm font-semibold transition-all ${
                telemedicineOnly
                  ? 'border-medical-teal bg-teal-50 text-medical-teal shadow-xs'
                  : 'border-slate-300 bg-slate-50/60 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span className="flex items-center gap-2">
                <VideoCamera size={18} weight="bold" className={telemedicineOnly ? 'text-medical-teal' : 'text-slate-500'} />
                <span>Solo telemedicina</span>
              </span>
              <input
                id="dir-telemed"
                type="checkbox"
                checked={telemedicineOnly}
                onChange={(e) => setTelemedicineOnly(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-medical-teal focus:ring-medical-blue"
              />
            </label>
          </div>
        </div>
      </section>

      {/* Grid de Doctores con Doctor Cards 'Clinical Luxury' */}
      <div aria-live="polite" className="mt-8">
        {loading ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {[1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className="h-64 animate-pulse rounded-card border border-slate-200 bg-white p-6 shadow-clinical-sm"
              >
                <div className="flex items-center gap-4">
                  <div className="h-18 w-18 sm:h-20 sm:w-20 rounded-2xl bg-slate-200 shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-3/4 rounded bg-slate-200" />
                    <div className="h-3 w-1/2 rounded bg-slate-100" />
                  </div>
                </div>
                <div className="mt-6 h-10 rounded bg-slate-100" />
                <div className="mt-4 flex gap-2">
                  <div className="h-8 w-16 rounded bg-slate-200" />
                  <div className="h-8 w-16 rounded bg-slate-200" />
                </div>
              </div>
            ))}
          </div>
        ) : doctors.length === 0 ? (
          <div className="rounded-card border border-slate-200 bg-white p-12 text-center shadow-clinical-sm">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <Stethoscope size={28} />
            </div>
            <h2 className="mt-4 text-xl font-bold text-slate-900">
              No encontramos especialistas con los criterios seleccionados
            </h2>
            <p className="mt-2 text-sm text-slate-500 max-w-md mx-auto">
              Intente seleccionando otra especialidad DEIS o limpiando el texto del buscador.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedSpecialty('');
                setTelemedicineOnly(false);
                setQuery('');
              }}
              className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-control bg-medical-teal px-5 text-sm font-semibold text-white hover:bg-teal-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue"
            >
              Restablecer todos los filtros
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {doctors.map((doctor) => {
              const basePrice = doctor.copay_amount || 25000;
              const copayInfo = calculateCopay(basePrice, selectedTramo);
              const availableSlots = doctor.next_slots.filter(
                (s) => s.available !== false && !s.simulate_conflict
              );
              const hasAvailable = availableSlots.length > 0;

              return (
                <article
                  key={doctor.id}
                  className="group flex flex-col justify-between rounded-card border border-slate-200 bg-white p-6 shadow-clinical-sm transition-all duration-200 hover:border-slate-300 hover:shadow-clinical-md"
                >
                  {/* Encabezado del Médico */}
                  <div>
                    <div className="flex items-start gap-4">
                      {/* Avatar Estandarizado del Especialista */}
                      <DoctorAvatar
                        fullName={doctor.full_name}
                        specialtyName={doctor.specialty_name}
                        avatarUrl={doctor.avatar_url}
                        size="lg"
                        telemedicineEnabled={doctor.telemedicine_enabled}
                      />

                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h2 className="text-lg font-bold text-slate-900 tracking-tight group-hover:text-medical-teal transition-colors">
                              {doctor.full_name}
                            </h2>
                            <p className="text-sm font-semibold text-medical-teal">
                              {doctor.specialty_name}{' '}
                              <span className="font-mono text-xs text-slate-400">
                                (DEIS {doctor.code_deis})
                              </span>
                            </p>
                          </div>

                          {/* Badge RNPI con animación de pulso */}
                          <div
                            className="badge-rnpi shrink-0"
                            title="Profesional acreditado ante la Superintendencia de Salud"
                          >
                            <span className="badge-rnpi-dot" aria-hidden="true">
                              <span />
                              <span />
                            </span>
                            <span className="font-mono">{doctor.rnpi_registration}</span>
                          </div>
                        </div>

                        {/* Airbnb-style Ratings + Pacientes Verificados */}
                        <div className="mt-2.5 flex flex-wrap items-center gap-2 sm:gap-3 text-xs text-slate-600">
                          <div className="inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 font-bold text-amber-800 border border-amber-200/80">
                            <Star size={14} weight="fill" className="text-amber-500" />
                            <span>4.98</span>
                          </div>
                          <span className="text-slate-500 font-medium">
                            (142 verificados en Ñuble)
                          </span>
                          <span className="text-slate-300">•</span>
                          <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                            <MapPin size={14} weight="bold" className="text-slate-400" />
                            {doctor.commune}, Ñuble
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Chip de Disponibilidad en Tiempo Real */}
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${
                          hasAvailable
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border border-slate-200'
                        }`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${
                            hasAvailable ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                          }`}
                        />
                        <span>{hasAvailable ? 'Cupos Disponibles Hoy' : 'Sin Cupos Próximos'}</span>
                      </span>

                      <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-medical-blue border border-sky-200/80">
                        <VideoCamera size={14} weight="bold" />
                        <span>{doctor.telemedicine_enabled ? 'Telemedicina y Presencial' : 'Atención Presencial'}</span>
                      </span>
                    </div>

                    {/* Desglose de Copago Fonasa */}
                    <div className="mt-4 rounded-control border border-slate-200 bg-slate-50/70 p-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-500 flex items-center gap-1">
                          <CurrencyDollar size={16} weight="bold" className="text-medical-teal" />
                          <span>Copago Estimado ({selectedTramo === 'ISAPRE' ? 'Isapre' : `Fonasa ${selectedTramo}`}):</span>
                        </span>
                        <div className="text-right">
                          <span className="font-mono text-base font-bold tabular-nums text-slate-900">
                            {formatClp(copayInfo.copay)}
                          </span>
                          {copayInfo.copay === 0 && (
                            <span className="ml-1.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 uppercase">
                              Gratis
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                        <span>Arancel Base: {formatClp(basePrice)}</span>
                        <span className="text-emerald-700 font-semibold">{copayInfo.label}</span>
                      </div>
                    </div>
                  </div>

                  {/* Bloques Horarios Disponibles */}
                  <div className="mt-5 border-t border-slate-100 pt-4">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-600 mb-2.5">
                      <span className="flex items-center gap-1.5 uppercase tracking-wider text-[11px] font-bold text-slate-700">
                        <Clock size={14} weight="bold" className="text-medical-teal" />
                        <span>Próximos Horarios Disponibles:</span>
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">
                        Reserva asegurada 10 min
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {doctor.next_slots.map((slot) => {
                        const isAvailable = slot.available !== false && !slot.simulate_conflict;
                        return (
                          <button
                            key={slot.slot_start}
                            type="button"
                            disabled={!isAvailable}
                            aria-disabled={!isAvailable}
                            onClick={() => isAvailable && setBookingTarget({ doctor, slot })}
                            title={
                              isAvailable
                                ? 'Reservar bloque horario exclusivo'
                                : 'Bloque horario ya ocupado por otro paciente'
                            }
                            className={`inline-flex min-h-[44px] min-w-[84px] items-center justify-center gap-1.5 rounded-control border px-3 font-mono text-xs font-bold tabular-nums transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue ${
                              isAvailable
                                ? 'border-medical-teal/30 bg-teal-50/50 text-medical-teal hover:border-medical-teal hover:bg-medical-teal hover:text-white cursor-pointer shadow-xs active:scale-95'
                                : 'border-slate-200 bg-slate-100 text-slate-400 line-through cursor-not-allowed opacity-60'
                            }`}
                          >
                            <CalendarCheck size={14} weight="bold" aria-hidden="true" />
                            <span>{formatSlotTime(slot.slot_start)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal de Agendamiento Atómico */}
      {bookingTarget && (
        <SlotBookingModal
          doctor={bookingTarget.doctor}
          initialSlot={bookingTarget.slot}
          onClose={() => setBookingTarget(null)}
        />
      )}
    </div>
  );
}
