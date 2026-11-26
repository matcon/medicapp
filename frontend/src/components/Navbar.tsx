'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { FirstAidKit, SignOut, ArrowLeft, Buildings } from '@phosphor-icons/react';
import { useAuth } from '@/context/AuthContext';

function isClinicRoute(path: string) {
  return (
    path.startsWith('/panel') ||
    path.startsWith('/login') ||
    path.startsWith('/teleconsulta') ||
    path.startsWith('/farmacia') ||
    path.startsWith('/directorio') ||
    path.startsWith('/privacidad') ||
    path.startsWith('/invitacion')
  );
}

function isIachiRoute(path: string) {
  return path.startsWith('/iachi') || path.startsWith('/panel/operador');
}

function isAgendaRoute(path: string) {
  return path.startsWith('/agenda');
}

/** Navbar contextual: se adapta al módulo donde estás */
export function Navbar() {
  const pathname = usePathname();
  const { user, isAuthenticated, isPatient, isDoctor, isReceptionist, isAdmin, logout } = useAuth();

  const portalHref = isPatient
    ? '/panel/paciente'
    : isDoctor
    ? '/panel/medico'
    : isReceptionist
    ? '/panel/recepcion'
    : isAdmin
    ? '/panel/admin'
    : '/login';

  // ── Agenda pública: sin navbar (la página tiene su propio header)
  if (isAgendaRoute(pathname)) return null;

  // ── IACHI operador: navbar indigo mínimo
  if (isIachiRoute(pathname)) {
    return (
      <header className="sticky top-0 z-40 border-b border-indigo-200 bg-indigo-700 shadow-sm">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <Buildings size={20} weight="bold" className="text-white" />
            <span className="text-sm font-bold text-white tracking-tight">IACHI SpA — Panel operador</span>
          </div>
          <div className="flex items-center gap-4 text-sm">
            {user && (
              <span className="text-indigo-200 hidden sm:inline">
                {user.first_name} {user.last_name}
              </span>
            )}
            {isAuthenticated && (
              <button
                onClick={logout}
                className="flex items-center gap-1 text-indigo-200 hover:text-white transition-colors"
              >
                <SignOut size={16} /> Salir
              </button>
            )}
          </div>
        </div>
      </header>
    );
  }

  // ── Software clínica: navbar teal compacto
  if (isClinicRoute(pathname)) {
    return (
      <header className="sticky top-0 z-40 border-b border-teal-200 bg-teal-700 shadow-sm">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/agenda/centro-medico-iachi-chillan" className="flex items-center gap-2 text-white/80 hover:text-white transition-colors text-xs">
              <ArrowLeft size={14} /> Agenda
            </Link>
            <span className="text-teal-300 text-xs">|</span>
            <Link href="/login" className="flex items-center gap-1.5 hover:opacity-80 transition-opacity">
              <FirstAidKit size={18} weight="bold" className="text-white" />
              <span className="text-sm font-bold text-white">Centro Médico IACHI Chillán</span>
            </Link>
          </div>
          <div className="flex items-center gap-4 text-sm">
            {user && (
              <Link href={portalHref} className="text-teal-100 hover:text-white hidden sm:inline text-xs">
                {user.first_name} {user.last_name} · {user.role}
              </Link>
            )}
            {isAuthenticated && (
              <button
                onClick={logout}
                className="flex items-center gap-1 text-teal-200 hover:text-white transition-colors text-xs"
              >
                <SignOut size={15} /> Salir
              </button>
            )}
            {!isAuthenticated && pathname !== '/login' && (
              <Link href="/login" className="text-xs text-teal-200 hover:text-white">
                Ingresar
              </Link>
            )}
          </div>
        </div>
      </header>
    );
  }

  // ── Website público (/, /plataforma, /demo): navbar blanco estándar
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-bold text-slate-900">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-700 text-white">
            <FirstAidKit size={20} weight="bold" />
          </span>
          <span className="text-lg tracking-tight">Medicap</span>
        </Link>

        <nav className="flex items-center gap-1 text-sm">
          <Link href="/demo" className="px-3 py-2 rounded-lg text-slate-600 hover:text-teal-800 hover:bg-slate-100 font-medium">
            Demo
          </Link>
          <Link href="/plataforma" className="px-3 py-2 rounded-lg text-slate-600 hover:text-teal-800 hover:bg-slate-100 font-medium">
            Para clínicas
          </Link>
          <Link
            href="/login"
            className="ml-2 px-4 py-2 rounded-xl bg-teal-700 text-white font-semibold hover:bg-teal-800 transition-colors"
          >
            Acceder
          </Link>
        </nav>
      </div>
    </header>
  );
}
