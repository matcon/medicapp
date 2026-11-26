'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle,
  Stethoscope,
  VideoCamera,
  CalendarBlank,
  ArrowLeft,
  WarningCircle,
} from '@phosphor-icons/react';
import { medicAppApi } from '@/lib/api';

export default function PlataformaPage() {
  const [form, setForm] = useState({
    name: '',
    clinic_name: '',
    email: '',
    phone: '',
    goal: '',
  });
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await medicAppApi.requestDemo(form);
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error enviando solicitud');
    } finally {
      setLoading(false);
    }
  }

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="text-center space-y-4 max-w-md w-full">
          <CheckCircle size={56} className="text-green-600 mx-auto" weight="duotone" />
          <h2 className="text-2xl font-bold text-content">¡Solicitud enviada!</h2>
          <p className="text-content-muted">
            Nuestro equipo se pondrá en contacto contigo dentro de las próximas 24 horas para coordinar una demostración personalizada.
          </p>
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-blue-800">
            <p className="font-semibold mb-1">📧 Simulación de correo</p>
            <p>En producción, recibirías una confirmación en <strong>{form.email}</strong>.</p>
          </div>
          <Link href="/" className="btn-primary block w-full text-center">
            Volver al inicio
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface-muted">
      {/* Header */}
      <header className="bg-surface border-b border-border px-6 py-5">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-content-muted hover:text-content transition-colors">
            <ArrowLeft size={16} />
            <span className="text-sm">Volver</span>
          </Link>
          <div className="flex items-center gap-2">
            <Stethoscope size={22} className="text-primary" weight="duotone" />
            <span className="font-bold text-content">Medicap</span>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-12">
        <div className="grid gap-10 md:grid-cols-2">

          {/* Left: pitch */}
          <div className="space-y-6">
            <div>
              <span className="text-xs font-semibold text-primary uppercase tracking-wider">Software para clínicas</span>
              <h1 className="text-3xl font-extrabold text-content mt-2 leading-tight">
                Digitaliza tu clínica con Medicap
              </h1>
              <p className="text-content-muted mt-3">
                La plataforma de gestión clínica diseñada para Chile. Agenda online, telemedicina y software de recepción en un solo lugar.
              </p>
            </div>

            <div className="space-y-3">
              {[
                { icon: <CalendarBlank size={20} className="text-primary" weight="duotone" />, title: 'Agenda online pública', desc: 'Tus pacientes reservan hora directamente desde la web, 24/7.' },
                { icon: <VideoCamera size={20} className="text-primary" weight="duotone" />, title: 'Telemedicina integrada', desc: 'Consultas por videollamada con sala segura y link automático.' },
                { icon: <CheckCircle size={20} className="text-primary" weight="duotone" />, title: 'Recepción digital', desc: 'Gestión de citas, pagos y ficha de atención desde un panel simple.' },
              ].map((item, i) => (
                <div key={i} className="flex gap-3 p-3 bg-surface rounded-lg border border-border">
                  <div className="mt-0.5 shrink-0">{item.icon}</div>
                  <div>
                    <p className="font-medium text-content text-sm">{item.title}</p>
                    <p className="text-xs text-content-muted mt-0.5">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="text-xs text-content-muted bg-surface border border-border rounded-lg p-3">
              <p className="font-semibold mb-1">Proyecto de Título — Modo Demo</p>
              <p>Esta plataforma es un prototipo funcional desarrollado como proyecto de titulación en INACAP. Las solicitudes de demo quedan registradas en el sistema mock.</p>
            </div>
          </div>

          {/* Right: form */}
          <div className="bg-surface rounded-xl border border-border p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-content mb-1">Solicitar demostración</h2>
            <p className="text-xs text-content-muted mb-5">Completa el formulario y te contactamos.</p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="text-xs font-medium text-content-muted">Tu nombre *</label>
                <input
                  required
                  className="input w-full mt-1"
                  placeholder="María Fernández"
                  value={form.name}
                  onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-content-muted">Nombre de la clínica *</label>
                <input
                  required
                  className="input w-full mt-1"
                  placeholder="Centro Médico Ejemplo"
                  value={form.clinic_name}
                  onChange={e => setForm(p => ({ ...p, clinic_name: e.target.value }))}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-content-muted">Correo electrónico *</label>
                <input
                  required
                  type="email"
                  className="input w-full mt-1"
                  placeholder="contacto@tuClinica.cl"
                  value={form.email}
                  onChange={e => setForm(p => ({ ...p, email: e.target.value }))}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-content-muted">Teléfono</label>
                <input
                  className="input w-full mt-1"
                  placeholder="+56 9 1234 5678"
                  value={form.phone}
                  onChange={e => setForm(p => ({ ...p, phone: e.target.value }))}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-content-muted">¿Qué necesitas implementar?</label>
                <textarea
                  className="input w-full mt-1 resize-none"
                  rows={3}
                  placeholder="Ej: agenda online para 3 médicos + telemedicina"
                  value={form.goal}
                  onChange={e => setForm(p => ({ ...p, goal: e.target.value }))}
                />
              </div>

              {error && (
                <p className="text-xs text-red-600 flex items-center gap-1">
                  <WarningCircle size={13} /> {error}
                </p>
              )}

              <button
                type="submit"
                className="btn-primary w-full"
                disabled={loading}
              >
                {loading ? 'Enviando…' : 'Solicitar demo →'}
              </button>
            </form>
          </div>

        </div>
      </main>
    </div>
  );
}
