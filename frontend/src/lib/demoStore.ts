'use client';

import type {
  AuditLogEntry,
  EnrichedAppointment,
  InstitutionConfig,
  PaymentMethod,
  ProviderScheduleDay,
} from './api';

const KEYS = {
  INSTITUTION: 'medicapp_demo_institution_v1',
  APPOINTMENTS: 'medicapp_demo_appointments_v1',
  SCHEDULES: 'medicapp_demo_schedules_v1',
  AUDIT: 'medicapp_demo_audit_v1',
};

export const DEMO_STORE_EVENT = 'medicapp_demo_store_updated';

function emitUpdate() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DEMO_STORE_EVENT));
  }
}

export const DEFAULT_INSTITUTION: InstitutionConfig = {
  id: 'e1111111-1111-4111-8111-111111111111',
  name: 'Servicios Tecnológicos Integrales Medicapp',
  rut: 'En proceso de conformación',
  commune: 'Chillán',
  address: 'Av. Libertad 540, Chillán, Región de Ñuble',
  scheduling_only: false,
  telemedicine_enabled: true,
};

function makeSlotIso(offsetMinutes: number): string {
  const d = new Date();
  d.setSeconds(0, 0);
  const mins = d.getMinutes();
  d.setMinutes(mins < 30 ? 30 : 60);
  return new Date(d.getTime() + offsetMinutes * 60 * 1000).toISOString();
}

export function buildDefaultDemoAppointments(): EnrichedAppointment[] {
  return [
    {
      id: 'd3333333-3333-4333-8333-333333333333',
      patient_id: 'b1111111-1111-4111-8111-111111111111',
      patient_name: 'María Ignacia Sanhueza Rivas',
      patient_rut: '19482910-8',
      patient_email: 'maria.sanhueza@gmail.com',
      provider_id: 'doc-101',
      provider_name: 'Dr. Matías Contreras Lagos',
      provider_rnpi: 'RNPI-778924',
      specialty_name: 'Medicina General y Telemedicina',
      slot_start: makeSlotIso(0),
      slot_end: makeSlotIso(30),
      status: 'CHECKED_IN',
      payment_status: 'PAID',
      modality: 'IN_PERSON',
      payment_method: 'DEBIT_CARD',
      payment_receipt_number: 'POS-TBK-88412',
      payment_notes: 'Pago presencial con tarjeta débito en mesón Chillán.',
      paid_at: new Date(Date.now() - 12 * 60 * 1000).toISOString(),
      copay_amount: 25000,
      webrtc_room_token: null,
      created_at: new Date(Date.now() - 20 * 60 * 1000).toISOString(),
    },
    {
      id: 'd1111111-1111-4111-8111-111111111111',
      patient_id: 'b2222222-2222-4222-8222-222222222222',
      patient_name: 'Juan Pérez Morales',
      patient_rut: '18293847-5',
      patient_email: 'juan.perez@nuble.cl',
      provider_id: 'doc-101',
      provider_name: 'Dr. Matías Contreras Lagos',
      provider_rnpi: 'RNPI-778924',
      specialty_name: 'Medicina General y Telemedicina',
      slot_start: makeSlotIso(30),
      slot_end: makeSlotIso(60),
      status: 'CONFIRMED',
      payment_status: 'PAID',
      modality: 'TELEMEDICINE',
      payment_method: 'FLOW',
      payment_receipt_number: 'FLOW-CL-99102',
      payment_notes: 'Copago online confirmado por webhook HMAC-SHA256.',
      paid_at: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
      copay_amount: 25000,
      webrtc_room_token: 'room-nuble-2026',
      created_at: new Date(Date.now() - 50 * 60 * 1000).toISOString(),
    },
    {
      id: 'd4444444-4444-4444-8444-444444444444',
      patient_id: 'usr-pat-510',
      patient_name: 'Carlos Eduardo Muñoz Peña',
      patient_rut: '14920311-4',
      patient_email: 'cmunoz@nuble.cl',
      provider_id: 'doc-102',
      provider_name: 'Dr. Rodrigo Fuentes Valdes',
      provider_rnpi: 'RNPI-519044',
      specialty_name: 'Dermatologia',
      slot_start: makeSlotIso(60),
      slot_end: makeSlotIso(90),
      status: 'CONFIRMED',
      payment_status: 'PAID',
      modality: 'IN_PERSON',
      payment_method: 'CASH',
      payment_receipt_number: 'REC-EF-0042',
      payment_notes: 'Pago en efectivo en recepción (boleta entregada).',
      paid_at: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
      copay_amount: 32000,
      webrtc_room_token: null,
      created_at: new Date(Date.now() - 35 * 60 * 1000).toISOString(),
    },
    {
      id: 'd5555555-5555-4555-8555-555555555555',
      patient_id: 'usr-pat-511',
      patient_name: 'Patricia Lorena Alarcón Díaz',
      patient_rut: '16204891-9',
      patient_email: 'palarcon@chillan.cl',
      provider_id: 'doc-103',
      provider_name: 'Dra. Camila Sepulveda Soto',
      provider_rnpi: 'RNPI-603218',
      specialty_name: 'Pediatria',
      slot_start: makeSlotIso(90),
      slot_end: makeSlotIso(120),
      status: 'RESERVED',
      payment_status: 'PENDING',
      modality: 'IN_PERSON',
      payment_method: 'CASH',
      payment_receipt_number: null,
      payment_notes: 'Reserva telefónica pendiente de pago al llegar.',
      paid_at: null,
      copay_amount: 28000,
      webrtc_room_token: null,
      created_at: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
    },
  ];
}

export const DEFAULT_WEEKLY_SCHEDULE: ProviderScheduleDay[] = [
  { day_of_week: 1, start_time: '09:00', end_time: '18:00', slot_minutes: 30, modality: 'BOTH', active: true },
  { day_of_week: 2, start_time: '09:00', end_time: '18:00', slot_minutes: 30, modality: 'BOTH', active: true },
  { day_of_week: 3, start_time: '09:00', end_time: '17:30', slot_minutes: 30, modality: 'BOTH', active: true },
  { day_of_week: 4, start_time: '09:00', end_time: '18:00', slot_minutes: 30, modality: 'IN_PERSON', active: true },
  { day_of_week: 5, start_time: '09:00', end_time: '14:00', slot_minutes: 30, modality: 'BOTH', active: true },
  { day_of_week: 6, start_time: '10:00', end_time: '13:00', slot_minutes: 30, modality: 'IN_PERSON', active: false },
];

export function readInstitutionDemo(): InstitutionConfig {
  if (typeof window === 'undefined') return DEFAULT_INSTITUTION;
  try {
    const raw = sessionStorage.getItem(KEYS.INSTITUTION);
    if (raw) {
      const parsed = JSON.parse(raw) as InstitutionConfig;
      if (
        !parsed.name ||
        parsed.name === 'Centro Médico IACHI Chillán' ||
        parsed.name === 'Centro Medico IACHI Chillan'
      ) {
        parsed.name = 'Servicios Tecnológicos Integrales Medicapp';
        sessionStorage.setItem(KEYS.INSTITUTION, JSON.stringify(parsed));
      }
      return parsed;
    }
  } catch {
    // ignore
  }
  return DEFAULT_INSTITUTION;
}

export function writeInstitutionDemo(config: InstitutionConfig): InstitutionConfig {
  if (typeof window !== 'undefined') {
    try {
      sessionStorage.setItem(KEYS.INSTITUTION, JSON.stringify(config));
    } catch {
      // ignore
    }
    emitUpdate();
  }
  return config;
}

export function readAppointmentsDemo(): EnrichedAppointment[] {
  if (typeof window === 'undefined') return buildDefaultDemoAppointments();
  try {
    const raw = sessionStorage.getItem(KEYS.APPOINTMENTS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed as EnrichedAppointment[];
    }
  } catch {
    // ignore
  }
  const defaults = buildDefaultDemoAppointments();
  writeAppointmentsDemo(defaults);
  return defaults;
}

export function writeAppointmentsDemo(list: EnrichedAppointment[]): EnrichedAppointment[] {
  if (typeof window !== 'undefined') {
    try {
      sessionStorage.setItem(KEYS.APPOINTMENTS, JSON.stringify(list));
    } catch {
      // ignore
    }
    emitUpdate();
  }
  return list;
}

export function readScheduleDemo(providerId: string): ProviderScheduleDay[] {
  if (typeof window === 'undefined') return DEFAULT_WEEKLY_SCHEDULE;
  try {
    const raw = sessionStorage.getItem(KEYS.SCHEDULES);
    if (raw) {
      const all = JSON.parse(raw) as Record<string, ProviderScheduleDay[]>;
      if (all[providerId]) return all[providerId];
    }
  } catch {
    // ignore
  }
  return DEFAULT_WEEKLY_SCHEDULE;
}

export function writeScheduleDemo(
  providerId: string,
  days: ProviderScheduleDay[]
): ProviderScheduleDay[] {
  if (typeof window !== 'undefined') {
    try {
      const raw = sessionStorage.getItem(KEYS.SCHEDULES);
      const all: Record<string, ProviderScheduleDay[]> = raw ? JSON.parse(raw) : {};
      all[providerId] = days;
      sessionStorage.setItem(KEYS.SCHEDULES, JSON.stringify(all));
    } catch {
      // ignore
    }
    emitUpdate();
  }
  return days;
}

export function appendDemoAuditLog(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = sessionStorage.getItem(KEYS.AUDIT);
    const list: AuditLogEntry[] = raw ? JSON.parse(raw) : [];
    const newEntry: AuditLogEntry = {
      ...entry,
      id: `aud-${Date.now()}`,
      timestamp: new Date().toISOString(),
    };
    list.unshift(newEntry);
    sessionStorage.setItem(KEYS.AUDIT, JSON.stringify(list.slice(0, 50)));
    emitUpdate();
  } catch {
    // ignore
  }
}

export function readDemoAuditLogs(): AuditLogEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = sessionStorage.getItem(KEYS.AUDIT);
    if (raw) return JSON.parse(raw) as AuditLogEntry[];
  } catch {
    // ignore
  }
  return [];
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: 'Efectivo',
  DEBIT_CARD: 'Tarjeta Débito (POS)',
  CREDIT_CARD: 'Tarjeta Crédito (POS)',
  TRANSFER: 'Transferencia Bancaria',
  FONASA_BONO: 'Bono Fonasa / Isapre',
  FLOW: 'Flow Online',
  WEBPAY: 'Webpay Plus',
};
