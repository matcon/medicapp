import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { Navbar } from '@/components/Navbar';
import { ModulesBar } from '@/components/ModulesBar';
import { AuthProvider } from '@/context/AuthContext';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Medicap | Plataforma de atención para clínicas',
  description:
    'Medicap reúne agenda, recepción, telemedicina y gestión clínica en una plataforma para centros de salud privados.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0F766E',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es-CL"
      className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body className="relative min-h-screen bg-clinical-bg font-sans text-clinical-text antialiased flex flex-col selection:bg-teal-100 selection:text-teal-900">
        <a href="#contenido-principal" className="skip-link">
          Saltar al contenido principal
        </a>

        {/* Fondo Decorativo Modern Health-Tech (Ambient Light Mesh + Medical Dot Grid) */}
        <div
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
          aria-hidden="true"
        >
          {/* Orbe 1: Deep Teal institucional MINSAL (Top-Left) */}
          <div className="absolute -top-[160px] -left-[140px] h-[640px] w-[640px] rounded-full bg-gradient-to-br from-teal-500/10 via-teal-300/5 to-transparent blur-[120px]" />

          {/* Orbe 2: Sky Blue de precisión médica (Top-Right) */}
          <div className="absolute -top-[180px] -right-[120px] h-[720px] w-[720px] rounded-full bg-gradient-to-bl from-sky-500/12 via-blue-400/5 to-transparent blur-[140px]" />

          {/* Orbe 3: Emerald saludable / RNPI (Center-Mid) */}
          <div className="absolute top-[38%] left-[20%] h-[580px] w-[580px] rounded-full bg-gradient-to-tr from-emerald-500/6 via-teal-200/3 to-transparent blur-[130px]" />

          {/* Orbe 4: Sky Blue suave inferior (Bottom-Right) */}
          <div className="absolute -bottom-[200px] right-[10%] h-[600px] w-[600px] rounded-full bg-gradient-to-tl from-sky-400/8 via-teal-400/4 to-transparent blur-[140px]" />

          {/* Matriz de puntos de precisión clínica con fade elíptico */}
          <div className="absolute inset-0 clinical-grid-pattern opacity-80" />
        </div>

        <AuthProvider>
          <div className="relative z-10 flex min-h-screen flex-col">
            <ModulesBar />
            <Navbar />
            <main id="contenido-principal" className="flex-1">
              {children}
            </main>
          </div>
        </AuthProvider>
      </body>
    </html>
  );
}
