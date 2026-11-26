'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { FirstAidKit, List, SignOut, X } from '@phosphor-icons/react';
import { useAuth } from '@/context/AuthContext';

const publicLinks = [
  { href: '/plataforma', label: 'Plataforma' },
  { href: '/#como-funciona', label: 'Cómo funciona' },
  { href: '/#demo', label: 'Demo' },
];

export function Navbar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, isAuthenticated, isPatient, isDoctor, isReceptionist, isAdmin, logout } = useAuth();
  const portalHref = isPatient ? '/panel/paciente' : isDoctor ? '/panel/medico' : isReceptionist ? '/panel/recepcion' : isAdmin ? '/privacidad/arco' : '/login';
  const portalLabel = isPatient ? 'Mis horas' : isDoctor ? 'Panel médico' : isReceptionist ? 'Recepción' : isAdmin ? 'Administración' : 'Ingresar';

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur-md">
      <div className="mx-auto flex min-h-[76px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="inline-flex min-h-11 items-center gap-2.5 rounded-control font-extrabold text-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white"><FirstAidKit size={22} weight="bold" aria-hidden="true" /></span>
          <span className="text-xl tracking-tight">Medicap</span>
        </Link>
        <nav aria-label="Navegación principal" className="hidden items-center gap-1 lg:flex">
          {publicLinks.map((item) => <Link key={item.href} href={item.href} aria-current={pathname === item.href ? 'page' : undefined} className="rounded-control px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 hover:text-teal-800">{item.label}</Link>)}
        </nav>
        <div className="hidden items-center gap-3 lg:flex">
          {isAuthenticated && user ? <><Link href={portalHref} className="text-sm font-semibold text-slate-700 hover:text-teal-800">{user.first_name} · {portalLabel}</Link><button type="button" onClick={logout} className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-red-700"><SignOut size={17} aria-hidden="true" /> Salir</button></> : <Link href="/login" className="text-sm font-semibold text-slate-700 hover:text-teal-800">Ingresar al software</Link>}
          <Link href="/plataforma" className="inline-flex min-h-11 items-center rounded-control bg-teal-700 px-5 text-sm font-semibold text-white hover:bg-teal-800">Explorar Medicap</Link>
        </div>
        <button type="button" onClick={() => setMobileOpen((open) => !open)} aria-expanded={mobileOpen} aria-controls="menu-movil-medicap" aria-label={mobileOpen ? 'Cerrar menú' : 'Abrir menú'} className="inline-flex h-11 w-11 items-center justify-center rounded-control border border-slate-300 text-slate-800 lg:hidden">{mobileOpen ? <X size={22} aria-hidden="true" /> : <List size={22} aria-hidden="true" />}</button>
      </div>
      {mobileOpen && <nav id="menu-movil-medicap" aria-label="Navegación móvil" className="border-t border-slate-200 bg-white px-4 py-4 lg:hidden"><div className="mx-auto flex max-w-7xl flex-col gap-1">
        {publicLinks.map((item) => <Link key={item.href} href={item.href} onClick={() => setMobileOpen(false)} className="flex min-h-11 items-center rounded-control px-3 font-semibold text-slate-800 hover:bg-slate-100">{item.label}</Link>)}
        <div className="my-2 border-t border-slate-200" />
        <Link href={isAuthenticated ? portalHref : '/login'} onClick={() => setMobileOpen(false)} className="flex min-h-11 items-center rounded-control px-3 font-semibold text-teal-800 hover:bg-teal-50">{isAuthenticated ? portalLabel : 'Ingresar al software'}</Link>
        {isAuthenticated && <button type="button" onClick={() => { logout(); setMobileOpen(false); }} className="flex min-h-11 items-center gap-2 rounded-control px-3 text-left text-slate-700 hover:bg-slate-100"><SignOut size={18} aria-hidden="true" /> Cerrar sesión</button>}
      </div></nav>}
    </header>
  );
}
