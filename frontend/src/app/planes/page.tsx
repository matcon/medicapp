'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Buildings,
  Calculator,
  CheckCircle,
  ChartLineUp,
  ShieldCheck,
  Stethoscope,
} from '@phosphor-icons/react';

function formatClp(val: number): string {
  return new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
    maximumFractionDigits: 0,
  }).format(Math.round(val));
}

export default function PlanesComercialesPage() {
  const [doctorsCount, setDoctorsCount] = useState(5);
  const [consultsPerDay, setConsultsPerDay] = useState(14);
  const [avgFeeClp, setAvgFeeClp] = useState(28000);
  const [currentNspPct, setCurrentNspPct] = useState(28);

  const roi = useMemo(() => {
    const workingDaysMonth = 22;
    const totalMonthlySlots = doctorsCount * consultsPerDay * workingDaysMonth;
    const targetNspPct = 8;
    const deltaNsp = Math.max(0, (currentNspPct - targetNspPct) / 100);
    const recoveredSlotsMonth = Math.round(totalMonthlySlots * deltaNsp);
    const recoveredRevenueMonth = recoveredSlotsMonth * avgFeeClp;
    const planSuiteMonthlyClp = 250000;
    const netMonthlyGain = recoveredRevenueMonth - planSuiteMonthlyClp;
    const roiMultiple = planSuiteMonthlyClp > 0 ? recoveredRevenueMonth / planSuiteMonthlyClp : 0;

    return {
      totalMonthlySlots,
      recoveredSlotsMonth,
      recoveredRevenueMonth,
      planSuiteMonthlyClp,
      netMonthlyGain,
      roiMultiple,
    };
  }, [doctorsCount, consultsPerDay, avgFeeClp, currentNspPct]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Encabezado B2B */}
      <div className="max-w-3xl">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-clinical-primary">
          <Buildings size={14} weight="bold" aria-hidden="true" />
          Propuesta B2B para Clínicas y Consultas de la Región de Ñuble
        </span>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
          Planes Comerciales e Impacto Anti-Inasistencia (NSP)
        </h1>
        <p className="mt-3 text-base text-slate-600 leading-relaxed">
          MedicApp reduce la tasa regional de inasistencia médica del <strong>28%</strong> a menos del{' '}
          <strong>8%</strong> mediante agendamiento atómico, recordatorios preventivos 24h y lista de
          espera rural inteligente, cumpliendo de fábrica las Leyes 20.584 (D.S. 41), 19.799, 21.541,
          21.663, 21.668 y 21.719.
        </p>
      </div>

      {/* Comparativa de Planes */}
      <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Plan 1: Solo Agendamiento */}
        <article className="flex flex-col justify-between rounded-card border-2 border-slate-200 bg-white p-7 shadow-clinical-sm">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-bold text-amber-900">
                ENTRADA RÁPIDA B2B
              </span>
              <span className="font-mono text-xs font-semibold text-slate-500">Sin permanencia</span>
            </div>
            <h2 className="mt-4 text-2xl font-bold text-slate-900">
              Plan Mesón — Solo Agendamiento
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Ideal para centros médicos, consultas dentales y kinesiólogos de Chillán y comunas de Ñuble que necesitan eliminar el doble agendamiento y las horas perdidas.
            </p>
            <div className="mt-5 flex items-baseline gap-2 border-y border-slate-100 py-4">
              <span className="font-mono text-3xl font-extrabold tabular-nums text-slate-900">
                3,5 UF
              </span>
              <span className="text-sm font-medium text-slate-500">/ mes (~$135.000 CLP + IVA)</span>
            </div>
            <ul className="mt-5 space-y-2.5 text-sm text-slate-700">
              {[
                'Agendamiento atómico sin colisiones (Redis + PostgreSQL ACID)',
                'Panel Recepción multi-box, cobro en mesón y arqueo de caja diaria',
                'Motor Anti-NSP: confirmación 24h y Lista de Espera rural automática',
                'Portal Pacientes con ingreso RUT y federación ClaveÚnica OIDC',
                'Infraestructura soberana en OCI Chile Central (sa-santiago-1)',
              ].map((feat) => (
                <li key={feat} className="flex items-start gap-2">
                  <CheckCircle size={18} weight="bold" className="mt-0.5 shrink-0 text-amber-700" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-7">
            <Link
              href="/login/recepcion"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-control bg-amber-800 px-5 text-sm font-bold text-white hover:bg-amber-900"
            >
              Probar Demo Panel Recepción
              <ArrowRight size={16} weight="bold" />
            </Link>
          </div>
        </article>

        {/* Plan 2: Suite Completa */}
        <article className="relative flex flex-col justify-between rounded-card border-2 border-clinical-primary bg-white p-7 shadow-clinical-md">
          <div className="absolute -top-3 right-6 rounded-full bg-clinical-primary px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
            Recomendado Centros Clínicos
          </div>
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-full bg-teal-50 border border-teal-200 px-3 py-1 text-xs font-bold text-clinical-primary">
                SUITE CLÍNICA COMPLETA
              </span>
              <span className="font-mono text-xs font-semibold text-slate-500">
                + 7,93% por teleconsulta pagada
              </span>
            </div>
            <h2 className="mt-4 text-2xl font-bold text-slate-900">
              Plan Suite Telemedicina + FEA
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Solución integral de salud digital conforme a normativa MINSAL, con custodia clínica WORM por 15 años y receta electrónica validable por QR en farmacias.
            </p>
            <div className="mt-5 flex items-baseline gap-2 border-y border-slate-100 py-4">
              <span className="font-mono text-3xl font-extrabold tabular-nums text-clinical-primary">
                6,5 UF
              </span>
              <span className="text-sm font-medium text-slate-500">/ mes (~$250.000 CLP + IVA)</span>
            </div>
            <ul className="mt-5 space-y-2.5 text-sm text-slate-700">
              {[
                'Todo lo incluido en Plan Mesón + cobro online Flow / Webpay Plus e I-Med',
                'Box de Telemedicina WebRTC E2EE (DTLS-SRTP) con Coturn en Santiago',
                'Ficha Clínica Inmutable WORM 15 años (AES-256-GCM + MinIO Compliance D.S. 41)',
                'Receta Electrónica HL7 FHIR R4 + Firma Electrónica Avanzada HSM e-certchile',
                'Portal Farmacia QR anti-doble dispensación (D.S. 58) + Consola DPO ARCO+P',
              ].map((feat) => (
                <li key={feat} className="flex items-start gap-2">
                  <CheckCircle
                    size={18}
                    weight="bold"
                    className="mt-0.5 shrink-0 text-clinical-primary"
                  />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-7 flex flex-col gap-2 sm:flex-row">
            <Link
              href="/login/medico"
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-control bg-clinical-primary px-5 text-sm font-bold text-white hover:bg-clinical-primary-hover"
            >
              <Stethoscope size={17} weight="bold" />
              Explorar Suite Médica
            </Link>
            <Link
              href="/farmacia/validar"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-control border border-clinical-border bg-white px-4 text-sm font-bold text-clinical-text hover:bg-slate-50"
            >
              Ver Receta QR
            </Link>
          </div>
        </article>
      </div>

      {/* Calculadora Interactiva de Retorno Clínico (ROI Anti-NSP) */}
      <section className="mt-10 rounded-card border border-slate-200 bg-white p-7 shadow-clinical-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-5">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-control bg-teal-50 text-clinical-primary border border-teal-200">
              <Calculator size={22} weight="bold" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                Calculadora de Retorno Clínico (ROI Anti-NSP)
              </h2>
              <p className="text-xs text-slate-500">
                Simula el ingreso mensual recuperado por tu centro al bajar la inasistencia médica hasta el estándar operativo de MedicApp (8%).
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 font-mono text-xs font-bold text-emerald-800">
            <ChartLineUp size={15} weight="bold" />
            Retorno estimado: {roi.roiMultiple.toFixed(1)}x la suscripción
          </span>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-6">
            <div>
              <div className="flex justify-between text-sm font-semibold text-slate-800">
                <label htmlFor="roi-doctors">Médicos activos en el centro</label>
                <span className="font-mono text-clinical-primary">{doctorsCount} médicos</span>
              </div>
              <input
                id="roi-doctors"
                type="range"
                min={1}
                max={25}
                value={doctorsCount}
                onChange={(e) => setDoctorsCount(Number(e.target.value))}
                className="mt-2 w-full accent-teal-700"
              />
            </div>

            <div>
              <div className="flex justify-between text-sm font-semibold text-slate-800">
                <label htmlFor="roi-consults">Atenciones diarias por médico</label>
                <span className="font-mono text-clinical-primary">{consultsPerDay} / día</span>
              </div>
              <input
                id="roi-consults"
                type="range"
                min={6}
                max={24}
                value={consultsPerDay}
                onChange={(e) => setConsultsPerDay(Number(e.target.value))}
                className="mt-2 w-full accent-teal-700"
              />
            </div>

            <div>
              <div className="flex justify-between text-sm font-semibold text-slate-800">
                <label htmlFor="roi-fee">Valor arancel promedio por consulta</label>
                <span className="font-mono text-clinical-primary">{formatClp(avgFeeClp)}</span>
              </div>
              <input
                id="roi-fee"
                type="range"
                min={15000}
                max={55000}
                step={1000}
                value={avgFeeClp}
                onChange={(e) => setAvgFeeClp(Number(e.target.value))}
                className="mt-2 w-full accent-teal-700"
              />
            </div>

            <div>
              <div className="flex justify-between text-sm font-semibold text-slate-800">
                <label htmlFor="roi-nsp">Tasa actual de inasistencia (NSP)</label>
                <span className="font-mono text-rose-700">{currentNspPct}% (meta MedicApp: 8%)</span>
              </div>
              <input
                id="roi-nsp"
                type="range"
                min={10}
                max={40}
                value={currentNspPct}
                onChange={(e) => setCurrentNspPct(Number(e.target.value))}
                className="mt-2 w-full accent-teal-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-6">
            <div className="rounded-control border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-bold uppercase text-slate-500">Cupos Totales / Mes</p>
              <p className="mt-1.5 font-mono text-2xl font-extrabold tabular-nums text-slate-900">
                {roi.totalMonthlySlots.toLocaleString('es-CL')}
              </p>
              <p className="mt-1 text-xs text-slate-500">Base 22 días hábiles operativos</p>
            </div>

            <div className="rounded-control border border-teal-200 bg-teal-50/70 p-4">
              <p className="text-xs font-bold uppercase text-clinical-primary">
                Horas Recuperadas / Mes
              </p>
              <p className="mt-1.5 font-mono text-2xl font-extrabold tabular-nums text-clinical-primary">
                +{roi.recoveredSlotsMonth.toLocaleString('es-CL')}
              </p>
              <p className="mt-1 text-xs text-slate-600">Reasignadas vía confirmación y espera</p>
            </div>

            <div className="rounded-control border border-emerald-200 bg-emerald-50/70 p-4 sm:col-span-2">
              <p className="text-xs font-bold uppercase text-emerald-800">
                Ingreso Mensual Recuperado Neto (descontando Plan Suite)
              </p>
              <p className="mt-1.5 font-mono text-3xl font-extrabold tabular-nums text-emerald-900">
                {formatClp(roi.netMonthlyGain)} / mes
              </p>
              <p className="mt-1 text-xs text-emerald-800">
                Ingreso bruto rescatado: {formatClp(roi.recoveredRevenueMonth)} · Costo suscripción
                Suite: {formatClp(roi.planSuiteMonthlyClp)}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-control border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
          <span className="flex items-center gap-2">
            <ShieldCheck size={16} weight="bold" className="text-clinical-primary" />
            Incluye contrato de Encargado de Tratamiento DPA (Ley 21.719) y marcha blanca guiada de 60 días en Ñuble.
          </span>
          <Link
            href="/privacidad/arco"
            className="font-bold text-clinical-primary hover:underline"
          >
            Ver Matriz de Cumplimiento Legal →
          </Link>
        </div>
      </section>
    </div>
  );
}
