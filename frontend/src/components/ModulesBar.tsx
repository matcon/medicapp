'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

/** Franja delgada siempre visible para navegar entre módulos */
export function ModulesBar() {
  const pathname = usePathname();

  // Ocultar en /demo (ya ES el hub)
  if (pathname === '/demo') return null;

  const isWebsite = pathname.startsWith('/website') || pathname.startsWith('/plataforma');
  const isAdmin = pathname.startsWith('/iachi') || pathname.startsWith('/panel/operador');
  const isSaas =
    pathname.startsWith('/login') ||
    pathname.startsWith('/panel') ||
    pathname.startsWith('/agenda') ||
    pathname.startsWith('/teleconsulta') ||
    pathname.startsWith('/invitacion');

  return (
    <div className="sticky top-0 z-50 flex items-center justify-center gap-1 bg-slate-900 px-4 py-1.5 text-xs">
      <Link
        href="/demo"
        className="font-bold text-slate-400 hover:text-white transition-colors mr-3"
      >
        ← Módulos
      </Link>
      <span className="text-slate-700">|</span>
      <Link
        href="/website"
        className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
          isWebsite ? 'bg-teal-700 text-white' : 'text-slate-400 hover:text-white'
        }`}
      >
        Website
      </Link>
      <Link
        href="/iachi"
        className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
          isAdmin ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
        }`}
      >
        Admin
      </Link>
      <Link
        href="/login"
        className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
          isSaas ? 'bg-emerald-700 text-white' : 'text-slate-400 hover:text-white'
        }`}
      >
        SaaS
      </Link>
    </div>
  );
}
