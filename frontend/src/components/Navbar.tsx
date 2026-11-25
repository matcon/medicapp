'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  FirstAidKit,
  List,
  SignOut,
  User,
  X,
  Stethoscope,
  ShieldCheck,
  Pulse,
} from '@phosphor-icons/react';
import { useAuth } from '@/context/AuthContext';

const BASE_NAV_LINKS = [
  { href: '/directorio', label: 'Directorio Médico' },
  { href: '/teleconsulta/room-nuble-2026', label: 'Teleconsulta WebRTC' },
  { href: '/farmacia/validar', label: 'Validar Receta' },
  { href: '/privacidad/arco', label: 'Privacidad ARCO+P' },
];

export function Navbar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, isAuthenticated, isPatient, isDoctor, isAdmin, logout } = useAuth();

  const roleLabel = isPatient
    ? 'Paciente'
    : isDoctor
    ? 'Médico RNPI'
    : isAdmin
    ? 'Oficial DPO'
    : '';

  const roleBadgeColor = isPatient
    ? 'bg-teal-50 text-teal-700 border-teal-200/80'
    : isDoctor
    ? 'bg-sky-50 text-sky-700 border-sky-200/80'
    : 'bg-purple-50 text-purple-700 border-purple-200/80';

  const userPortalHref = isPatient
    ? '/login/paciente'
    : isDoctor
    ? '/login/medico'
    : '/login/admin';

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-md shadow-clinical-sm transition-all duration-200">
      {/* Top Banner de Red Asistencial Ñuble (Clinical Luxury) */}
      <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-1 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-7xl items-center justify-between text-[11px] text-slate-500">
          <div className="flex items-center gap-2">
            <span className="badge-rnpi-dot" aria-hidden="true">
              <span />
              <span />
            </span>
            <span className="font-semibold text-slate-700">Región de Ñuble</span>
            <span className="hidden sm:inline text-slate-300">|</span>
            <span className="hidden sm:inline">Red Asistencial en Línea (Chillán, San Carlos, Bulnes)</span>
          </div>
          <div className="flex items-center gap-3 font-mono">
            <span className="inline-flex items-center gap-1 text-emerald-700">
              <Pulse size={12} weight="bold" className="animate-pulse" />
              <span>SLA p99: 61.8ms</span>
            </span>
            <span className="text-slate-300">|</span>
            <span className="text-slate-600 font-semibold">MINSAL / RNPI Activo</span>
          </div>
        </div>
      </div>

      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand / Logo */}
        <Link
          href="/"
          className="group inline-flex shrink-0 min-h-[44px] items-center gap-2.5 rounded-control px-1 text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue focus-visible:ring-offset-2"
        >
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-gradient-to-br from-medical-teal to-teal-800 text-white shadow-sm transition-transform duration-200 group-hover:scale-105">
            <FirstAidKit size={20} weight="bold" aria-hidden="true" />
          </span>
          <div className="flex flex-col justify-center">
            <span className="text-lg font-extrabold tracking-tight text-slate-900 leading-[1.15]">
              Medic<span className="text-medical-blue">App</span>
            </span>
            <span className="text-[10px] font-semibold tracking-wider text-slate-500 uppercase leading-none mt-1">
              IACHI SpA · Ñuble
            </span>
          </div>
        </Link>

        {/* Desktop Nav Links */}
        <nav aria-label="Navegación principal" className="hidden items-center gap-1.5 lg:flex">
          {BASE_NAV_LINKS.map((item) => {
            const isActive =
              item.href === '/'
                ? pathname === '/'
                : pathname?.startsWith(item.href.split('/').slice(0, 2).join('/'));
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={`inline-flex min-h-[40px] items-center rounded-control px-3.5 text-sm font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue focus-visible:ring-offset-2 ${
                  isActive
                    ? 'border border-teal-200 bg-teal-50/80 text-medical-teal shadow-xs'
                    : 'border border-transparent text-slate-600 hover:border-slate-200 hover:bg-slate-100/70 hover:text-slate-900'
                }`}
              >
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Acciones de usuario a la derecha (Desktop) */}
        <div className="hidden items-center gap-3 lg:flex">
          {isAuthenticated && user ? (
            <div className="flex items-center gap-2">
              <Link
                href={userPortalHref}
                className="flex items-center gap-2.5 rounded-control border border-slate-200 bg-white/90 px-3 py-1.5 text-xs text-slate-900 shadow-xs hover:border-slate-300 hover:bg-slate-50 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue"
                title="Ver mi portal y datos clínicos"
              >
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-teal-50 text-medical-teal border border-teal-200">
                  {isDoctor ? (
                    <Stethoscope size={14} weight="bold" />
                  ) : isAdmin ? (
                    <ShieldCheck size={14} weight="bold" />
                  ) : (
                    <User size={14} weight="bold" />
                  )}
                </span>
                <div className="flex flex-col text-left">
                  <span className="font-bold leading-tight text-slate-900">
                    {user.first_name} {user.last_name}
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono">{user.rut}</span>
                </div>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase ${roleBadgeColor}`}
                >
                  {roleLabel}
                </span>
              </Link>

              <button
                type="button"
                onClick={logout}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-control border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                title="Cerrar sesión actual"
              >
                <SignOut size={16} weight="bold" />
                <span>Salir</span>
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className={`inline-flex min-h-[44px] items-center rounded-control px-3.5 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue ${
                pathname?.startsWith('/login')
                  ? 'bg-slate-100 font-semibold text-medical-teal'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              Ingresar
            </Link>
          )}

          <Link
            href="/directorio"
            className="inline-flex min-h-[40px] items-center justify-center whitespace-nowrap rounded-control bg-gradient-to-r from-medical-teal to-teal-700 px-4 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:from-teal-700 hover:to-teal-800 hover:shadow-clinical-sm active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue focus-visible:ring-offset-2"
          >
            Agendar hora
          </Link>
        </div>

        {/* Botón hamburguesa móvil */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-controls="menu-movil-medicapp"
          aria-label={mobileOpen ? 'Cerrar menú de navegación' : 'Abrir menú de navegación'}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-control border border-slate-200 text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue focus-visible:ring-offset-2 lg:hidden"
        >
          {mobileOpen ? (
            <X size={22} weight="bold" aria-hidden="true" />
          ) : (
            <List size={22} weight="bold" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Menú desplegable móvil */}
      {mobileOpen && (
        <div
          id="menu-movil-medicapp"
          className="border-t border-slate-200 bg-white px-4 py-4 shadow-clinical-lg lg:hidden"
        >
          {isAuthenticated && user && (
            <div className="mb-4 rounded-card border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    {user.first_name} {user.last_name}
                  </p>
                  <p className="text-xs text-slate-500 font-mono">{user.rut}</p>
                </div>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${roleBadgeColor}`}
                >
                  {roleLabel}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  logout();
                  setMobileOpen(false);
                }}
                className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-control border border-red-200 bg-red-50 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
              >
                <SignOut size={16} weight="bold" />
                Cerrar sesión
              </button>
            </div>
          )}

          <nav aria-label="Navegación móvil" className="flex flex-col gap-1">
            {BASE_NAV_LINKS.map((item) => {
              const isActive = pathname?.startsWith(item.href.split('/').slice(0, 2).join('/'));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex min-h-[44px] items-center rounded-control px-3 text-base font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue ${
                    isActive
                      ? 'border border-teal-200 bg-teal-50/80 text-medical-teal'
                      : 'border border-transparent text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}

            {!isAuthenticated && (
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center rounded-control px-3 text-base font-medium text-slate-800 hover:bg-slate-100"
              >
                Ingresar a portales
              </Link>
            )}

            <Link
              href="/directorio"
              onClick={() => setMobileOpen(false)}
              className="mt-2 flex min-h-[44px] items-center justify-center rounded-control bg-medical-teal px-4 text-base font-semibold text-white hover:bg-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-medical-blue"
            >
              Agendar hora
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
