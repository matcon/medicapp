'use client';

import { useState } from 'react';
import Image from 'next/image';
import { Stethoscope, VideoCamera } from '@phosphor-icons/react';

export interface DoctorAvatarProps {
  fullName: string;
  specialtyName?: string;
  avatarUrl?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  telemedicineEnabled?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: {
    container: 'h-11 w-11 min-w-[44px]',
    imgSize: 44,
    badgeSize: 'h-3 w-3',
    badgeIcon: 10,
    text: 'text-xs',
  },
  md: {
    container: 'h-14 w-14 min-w-[56px]',
    imgSize: 56,
    badgeSize: 'h-4 w-4',
    badgeIcon: 11,
    text: 'text-sm font-bold',
  },
  lg: {
    container: 'h-18 w-18 sm:h-20 sm:w-20 min-w-[72px] sm:min-w-[80px]',
    imgSize: 80,
    badgeSize: 'h-5 w-5',
    badgeIcon: 12,
    text: 'text-base font-extrabold',
  },
  xl: {
    container: 'h-24 w-24 min-w-[96px]',
    imgSize: 96,
    badgeSize: 'h-6 w-6',
    badgeIcon: 14,
    text: 'text-xl font-extrabold',
  },
};

function getInitials(name: string): string {
  if (!name) return 'MD';
  const clean = name.replace(/^(dr\.|dra\.|médico|medica)\s+/i, '').trim();
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

/**
 * Componente estandarizado de Avatar para Médicos Especialistas en MedicApp.
 * Garantiza consistencia de tamaño en el Directorio, Panel de Recepción y Reserva de Horas.
 */
export function DoctorAvatar({
  fullName,
  specialtyName,
  avatarUrl,
  size = 'lg',
  telemedicineEnabled = true,
  className = '',
}: DoctorAvatarProps) {
  const [hasError, setHasError] = useState(false);
  const cfg = SIZE_MAP[size];
  const initials = getInitials(fullName);

  // Fallback si no hay URL o si la imagen no carga
  const showFallback = !avatarUrl || hasError;

  return (
    <div className={`relative inline-block shrink-0 ${className}`}>
      <div
        className={`${cfg.container} relative flex items-center justify-center overflow-hidden rounded-2xl border border-slate-200/90 bg-slate-50 shadow-xs ring-2 ring-teal-600/10 transition-transform duration-200 group-hover:scale-[1.02]`}
      >
        {showFallback ? (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-teal-700 via-teal-800 to-sky-900 text-white">
            <span className={`${cfg.text} tracking-wider`}>{initials}</span>
            {size !== 'sm' && (
              <span className="text-[10px] text-teal-200/80 font-medium leading-none mt-0.5">
                RNPI
              </span>
            )}
          </div>
        ) : (
          <img
            src={avatarUrl}
            alt={`Fotografía oficial de ${fullName}${specialtyName ? ` · ${specialtyName}` : ''}`}
            loading="lazy"
            onError={() => setHasError(true)}
            className="h-full w-full object-cover object-center"
          />
        )}
      </div>

      {/* Indicador de Telemedicina / Estado Activo */}
      {telemedicineEnabled ? (
        <span
          className={`absolute -bottom-1 -right-1 flex ${cfg.badgeSize} items-center justify-center rounded-full bg-emerald-500 text-white ring-2 ring-white shadow-xs`}
          title="Telemedicina y Consulta Online Habilitada"
          aria-label="Disponible para telemedicina"
        >
          <VideoCamera size={cfg.badgeIcon} weight="bold" />
        </span>
      ) : (
        <span
          className={`absolute -bottom-1 -right-1 flex ${cfg.badgeSize} items-center justify-center rounded-full bg-amber-500 text-white ring-2 ring-white shadow-xs`}
          title="Atención Exclusiva en Centro Médico (Presencial)"
          aria-label="Atención presencial"
        >
          <Stethoscope size={cfg.badgeIcon} weight="bold" />
        </span>
      )}
    </div>
  );
}
export default DoctorAvatar;
