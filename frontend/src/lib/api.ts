import {
  DEFAULT_INSTITUTION,
  appendDemoAuditLog,
  readAppointmentsDemo,
  readDemoAuditLogs,
  readInstitutionDemo,
  readScheduleDemo,
  writeAppointmentsDemo,
  writeInstitutionDemo,
  writeScheduleDemo,
} from './demoStore';

export type UserRole = 'PATIENT' | 'DOCTOR' | 'RECEPTIONIST' | 'ADMIN' | 'OPERATOR';

export type PaymentMethod =
  | 'CASH'
  | 'DEBIT_CARD'
  | 'CREDIT_CARD'
  | 'TRANSFER'
  | 'FONASA_BONO'
  | 'FLOW'
  | 'WEBPAY';

export type AppointmentStatusType =
  | 'RESERVED'
  | 'CONFIRMED'
  | 'CHECKED_IN'
  | 'CANCELLED'
  | 'COMPLETED'
  | 'NO_SHOW';

export interface InstitutionConfig {
  id: string;
  name: string;
  rut: string;
  commune: string;
  address?: string | null;
  scheduling_only: boolean;
  telemedicine_enabled: boolean;
}

export interface EnrichedAppointment {
  id: string;
  patient_id: string;
  patient_name: string;
  patient_rut: string;
  patient_email: string;
  provider_id: string;
  provider_name: string;
  provider_rnpi: string;
  specialty_name: string;
  slot_start: string;
  slot_end: string;
  status: AppointmentStatusType;
  payment_status: 'PENDING' | 'PAID' | 'REFUNDED';
  modality: 'TELEMEDICINE' | 'IN_PERSON';
  payment_method: PaymentMethod;
  payment_receipt_number?: string | null;
  payment_notes?: string | null;
  paid_at?: string | null;
  copay_amount: number;
  webrtc_room_token?: string | null;
  created_at: string;
}

export interface ProviderScheduleDay {
  day_of_week: number;
  start_time: string;
  end_time: string;
  slot_minutes: number;
  modality: 'IN_PERSON' | 'TELEMEDICINE' | 'BOTH';
  active: boolean;
}

export interface InPersonBookingRequest {
  provider_id: string;
  provider_name?: string;
  provider_rnpi?: string;
  specialty_name?: string;
  slot_start: string;
  slot_end: string;
  patient_rut: string;
  patient_first_name: string;
  patient_last_name: string;
  patient_email?: string;
  modality: 'IN_PERSON' | 'TELEMEDICINE';
  copay_amount: number;
  payment_method: PaymentMethod;
  payment_receipt_number?: string;
  payment_notes?: string;
  mark_paid: boolean;
  mark_checked_in: boolean;
}

export interface InPersonPaymentRequest {
  payment_method: PaymentMethod;
  payment_receipt_number?: string;
  payment_notes?: string;
  copay_amount?: number;
}

export interface AuthUser {
  id: string;
  rut: string;
  first_name: string;
  last_name: string;
  email: string;
  role: UserRole;
  is_2fa_enabled: boolean;
}

export interface LoginRequest {
  rut: string;
  password: string;
  totp_code?: string;
  role_hint?: UserRole;
}

export interface LoginResponse {
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
  requires_2fa: boolean;
  user: AuthUser;
  demo_mode?: boolean;
}

export interface Specialty {
  id: string;
  name: string;
  code_deis: string;
}

export interface DoctorSlot {
  slot_start: string;
  slot_end: string;
  available: boolean;
  simulate_conflict?: boolean;
}

export interface DoctorProfile {
  id: string;
  user_id: string;
  full_name: string;
  rnpi_registration: string;
  specialty_id: string;
  specialty_name: string;
  code_deis: string;
  telemedicine_enabled: boolean;
  copay_amount: number;
  commune: string;
  next_slots: DoctorSlot[];
}

export interface SlotLockRequest {
  provider_id: string;
  slot_start: string;
  slot_end: string;
  patient_rut: string;
  patient_email: string;
  modality: 'TELEMEDICINE' | 'IN_PERSON';
  copay_amount?: number;
}

export interface SlotLockResponse {
  lock_id: string;
  appointment_id: string;
  status: 'RESERVED' | 'CONFIRMED';
  expires_at: string;
  ttl_seconds: number;
  copay_amount: number;
  checkout_url: string;
  webrtc_room_token: string;
  demo_mode?: boolean;
}

export interface Appointment {
  id: string;
  patient_id: string;
  provider_id: string;
  provider_name: string;
  specialty_name: string;
  slot_start: string;
  slot_end: string;
  status: 'RESERVED' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED';
  payment_status: 'PENDING' | 'PAID' | 'REFUNDED';
  copay_amount: number;
  webrtc_room_token: string;
}

export interface InformedConsentRequest {
  appointment_id: string;
  patient_rut: string;
  consent_text?: string;
  consent_version?: string;
  accepted_terms: boolean;
  telemedicine_law_21541: boolean;
}

export interface InformedConsentResponse {
  id: string;
  appointment_id: string;
  consent_hash: string;
  accepted_at: string;
  ip_address: string;
  demo_mode?: boolean;
}

export interface ClinicalRecordRequest {
  appointment_id: string;
  patient_id?: string;
  anamnesis: string;
  physical_exam: string;
  cie10_code: string;
  indications: string;
}

export interface ClinicalRecordResponse {
  id: string;
  appointment_id: string;
  anamnesis: string;
  physical_exam: string;
  cie10_code: string;
  indications: string;
  record_hash: string;
  signature_cert_serial: string;
  worm_object_key: string;
  enc_key_id: string;
  registered_at: string;
  demo_mode?: boolean;
}

export interface PrescriptionCreateRequest {
  record_id: string;
  medication_name: string;
  dosage_instructions: string;
  fea_pin_otp: string;
  valid_days: number;
}

export interface PrescriptionRecord {
  id: string;
  record_id: string;
  medication_name: string;
  dosage_instructions: string;
  fhir_bundle: Record<string, unknown>;
  fea_signature_b64: string;
  fea_cert_serial: string;
  validation_qr_url: string;
  valid_until: string;
  status: 'ACTIVE' | 'DISPENSED' | 'EXPIRED';
  created_at: string;
  prescriber_name: string;
  prescriber_rnpi: string;
  patient_initials: string;
  signature_valid?: boolean;
  demo_mode?: boolean;
}

export type ArcoRightType =
  | 'ACCESS'
  | 'RECTIFICATION'
  | 'CANCELLATION'
  | 'OPPOSITION'
  | 'PORTABILITY';

export interface ArcoTicketRequest {
  patient_rut: string;
  right_type: ArcoRightType;
  details: string;
}

export interface ArcoTicket {
  id: string;
  ticket_number: string;
  right_type: ArcoRightType;
  details: string;
  status: 'OPEN' | 'IN_REVIEW' | 'RESOLVED';
  created_at: string;
  due_date: string;
  sla_business_days: number;
  demo_mode?: boolean;
}

export interface AuditLogEntry {
  id: string;
  actor_user_id: string;
  actor_label: string;
  action: string;
  resource_affected: string;
  ip_address: string;
  payload_hash: string;
  timestamp: string;
}

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

const API_BASE =
  typeof window !== 'undefined'
    ? ''
    : (process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') || 'http://localhost:3000');
const DEMO_FALLBACK = process.env.NEXT_PUBLIC_DEMO_FALLBACK !== 'false';
// Solo-front: skip real HTTP, usar mock en todo momento
const OFFLINE_MODE = process.env.NEXT_PUBLIC_OFFLINE_MODE === 'true';

const DEMO_SPECIALTIES: Specialty[] = [
  { id: 'sp-med-int', name: 'Medicina Interna', code_deis: 'DEIS-0102' },
  { id: 'sp-derm', name: 'Dermatologia', code_deis: 'DEIS-0214' },
  { id: 'sp-ped', name: 'Pediatria', code_deis: 'DEIS-0305' },
  { id: 'sp-psiq', name: 'Psiquiatria Adultos', code_deis: 'DEIS-0411' },
  { id: 'sp-card', name: 'Cardiologia', code_deis: 'DEIS-0108' },
];

function buildDemoSlots(offsetHours: number): DoctorSlot[] {
  const base = new Date();
  base.setMinutes(0, 0, 0);
  base.setHours(base.getHours() + offsetHours);

  return [0, 1, 2, 3].map((idx) => {
    const start = new Date(base.getTime() + idx * 30 * 60 * 1000);
    const end = new Date(start.getTime() + 30 * 60 * 1000);
    const isOccupied = idx === 1; // El segundo bloque simula estar ocupado
    return {
      slot_start: start.toISOString(),
      slot_end: end.toISOString(),
      available: !isOccupied,
      simulate_conflict: isOccupied,
    };
  });
}

const DEMO_DOCTORS: DoctorProfile[] = [
  {
    id: 'doc-101',
    user_id: 'usr-doc-101',
    full_name: 'Dra. Marcela Gonzalez Rojas',
    rnpi_registration: 'RNPI-482910',
    specialty_id: 'sp-med-int',
    specialty_name: 'Medicina Interna',
    code_deis: 'DEIS-0102',
    telemedicine_enabled: true,
    copay_amount: 25000,
    commune: 'Chillan',
    next_slots: buildDemoSlots(2),
  },
  {
    id: 'doc-102',
    user_id: 'usr-doc-102',
    full_name: 'Dr. Rodrigo Fuentes Valdes',
    rnpi_registration: 'RNPI-519044',
    specialty_id: 'sp-derm',
    specialty_name: 'Dermatologia',
    code_deis: 'DEIS-0214',
    telemedicine_enabled: true,
    copay_amount: 32000,
    commune: 'San Carlos',
    next_slots: buildDemoSlots(3),
  },
  {
    id: 'doc-103',
    user_id: 'usr-doc-103',
    full_name: 'Dra. Camila Sepulveda Soto',
    rnpi_registration: 'RNPI-603218',
    specialty_id: 'sp-ped',
    specialty_name: 'Pediatria',
    code_deis: 'DEIS-0305',
    telemedicine_enabled: true,
    copay_amount: 28000,
    commune: 'Chillan Viejo',
    next_slots: buildDemoSlots(1),
  },
  {
    id: 'doc-104',
    user_id: 'usr-doc-104',
    full_name: 'Dr. Andres Munoz Carrasco',
    rnpi_registration: 'RNPI-390112',
    specialty_id: 'sp-psiq',
    specialty_name: 'Psiquiatria Adultos',
    code_deis: 'DEIS-0411',
    telemedicine_enabled: true,
    copay_amount: 42000,
    commune: 'Bulnes',
    next_slots: buildDemoSlots(4),
  },
  {
    id: 'doc-105',
    user_id: 'usr-doc-105',
    full_name: 'Dra. Paula Morales Herrera',
    rnpi_registration: 'RNPI-441875',
    specialty_id: 'sp-card',
    specialty_name: 'Cardiologia',
    code_deis: 'DEIS-0108',
    telemedicine_enabled: false,
    copay_amount: 38000,
    commune: 'Quirihue',
    next_slots: buildDemoSlots(5),
  },
];

const DEMO_PRESCRIPTIONS: Record<string, PrescriptionRecord> = {
  'RX-2026-NUBLE-8841': {
    id: 'RX-2026-NUBLE-8841',
    record_id: 'rec-9012-worm',
    medication_name: 'Losartan Potasico 50 mg (DCI)',
    dosage_instructions: '1 comprimido cada 24 horas por via oral durante 30 dias.',
    fhir_bundle: {
      resourceType: 'MedicationRequest',
      status: 'active',
      intent: 'order',
      medicationCodeableConcept: {
        text: 'Losartan Potasico 50 mg',
        coding: [{ system: 'http://deis.minsal.cl/dci', code: 'DCI-C09CA01' }],
      },
    },
    fea_signature_b64: 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA7f9b2d1c9a0e',
    fea_cert_serial: 'CL-FEA-HSM-2026-994102',
    validation_qr_url: 'https://medicapp.iachi.cl/farmacia/validar?id=RX-2026-NUBLE-8841',
    valid_until: '2026-12-23',
    status: 'ACTIVE',
    created_at: '2026-11-23T13:15:00Z',
    prescriber_name: 'Dra. Marcela Gonzalez Rojas',
    prescriber_rnpi: 'RNPI-482910',
    patient_initials: 'J. P. M.',
    demo_mode: true,
  },
  'RX-2026-NUBLE-7710': {
    id: 'RX-2026-NUBLE-7710',
    record_id: 'rec-8840-worm',
    medication_name: 'Amoxicilina 500 mg + Acido Clavulanico 125 mg (DCI)',
    dosage_instructions: '1 comprimido cada 8 horas por 7 dias con alimentos.',
    fhir_bundle: {
      resourceType: 'MedicationRequest',
      status: 'completed',
      intent: 'order',
    },
    fea_signature_b64: 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA3c8a1b4f2d11',
    fea_cert_serial: 'CL-FEA-HSM-2026-881209',
    validation_qr_url: 'https://medicapp.iachi.cl/farmacia/validar?id=RX-2026-NUBLE-7710',
    valid_until: '2026-11-30',
    status: 'DISPENSED',
    created_at: '2026-11-18T16:40:00Z',
    prescriber_name: 'Dra. Camila Sepulveda Soto',
    prescriber_rnpi: 'RNPI-603218',
    patient_initials: 'M. A. R.',
    demo_mode: true,
  },
};

const DEMO_ARCO_TICKETS: ArcoTicket[] = [
  {
    id: 'arco-001',
    ticket_number: 'ARCO-2026-0142',
    right_type: 'PORTABILITY',
    details: 'Exportacion de historial de consultas y recetas HL7 FHIR R4 en formato JSON.',
    status: 'RESOLVED',
    created_at: '2026-11-10T14:20:00Z',
    due_date: '2026-12-01',
    sla_business_days: 15,
    demo_mode: true,
  },
  {
    id: 'arco-002',
    ticket_number: 'ARCO-2026-0189',
    right_type: 'ACCESS',
    details: 'Solicitud de registro de accesos a ficha clinica del ultimo trimestre.',
    status: 'IN_REVIEW',
    created_at: '2026-11-20T09:45:00Z',
    due_date: '2026-12-11',
    sla_business_days: 15,
    demo_mode: true,
  },
];

const DEMO_AUDIT_LOGS: AuditLogEntry[] = [
  {
    id: 'aud-9041',
    actor_user_id: 'usr-doc-101',
    actor_label: 'Dra. Marcela Gonzalez (DOCTOR)',
    action: 'SEAL_CLINICAL_RECORD',
    resource_affected: 'medical_records/rec-9012-worm',
    ip_address: '190.161.42.18',
    payload_hash: '7f9b2d1c8e4a6f3012d9b8c7a6e5f4d3c2b1a0987654321fedcba0123456789a',
    timestamp: '2026-11-23T13:14:12Z',
  },
  {
    id: 'aud-9042',
    actor_user_id: 'usr-doc-101',
    actor_label: 'Dra. Marcela Gonzalez (DOCTOR)',
    action: 'ISSUE_FEA_PRESCRIPTION',
    resource_affected: 'prescriptions/RX-2026-NUBLE-8841',
    ip_address: '190.161.42.18',
    payload_hash: '2a4c6e8013579bdf2468ace0192837465564738291abcdef0123456789abcdef',
    timestamp: '2026-11-23T13:15:02Z',
  },
  {
    id: 'aud-9043',
    actor_user_id: 'usr-pat-404',
    actor_label: 'Paciente 18.452.901-7 (PATIENT)',
    action: 'LOCK_SLOT_REDIS',
    resource_affected: 'appointments/doc-101/2026-11-23T16:00Z',
    ip_address: '186.107.88.104',
    payload_hash: '9e8d7c6b5a4938271605f4e3d2c1b0a9876543210fedcba9876543210abcdef1',
    timestamp: '2026-11-23T13:22:48Z',
  },
  {
    id: 'aud-9044',
    actor_user_id: 'usr-adm-001',
    actor_label: 'Oficial DPO IACHI (ADMIN)',
    action: 'EXPORT_ARCO_PORTABILITY',
    resource_affected: 'arco_requests/ARCO-2026-0142',
    ip_address: '10.0.2.15',
    payload_hash: '5b4a39281706f5e4d3c2b1a09876543210fedcba1234567890abcdef12345678',
    timestamp: '2026-11-23T13:40:05Z',
  },
];

function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem('medicapp_auth_session_v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      // Validar si el token ya expiró según su timestamp
      if (parsed?.expires_at && Date.now() >= parsed.expires_at) {
        localStorage.removeItem('medicapp_auth_session_v1');
        window.dispatchEvent(new CustomEvent('medicapp_auth_expired'));
        return null;
      }
      if (parsed?.token) return parsed.token;
    }
  } catch {
    // ignore
  }
  return null;
}

async function requestJson<T>(
  path: string,
  options: RequestInit = {},
  fallback?: () => T
): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers as Record<string, string> | undefined),
  };

  if (OFFLINE_MODE && fallback) {
    return fallback();
  }

  try {
    const response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      cache: 'no-store',
    });

    if (!response.ok) {
      let message = `Error del servidor (HTTP ${response.status}).`;
      let code = `HTTP_${response.status}`;
      try {
        const body = await response.json();
        if (body?.message) message = String(body.message);
        if (body?.code) code = String(body.code);
      } catch {
        // Sin cuerpo JSON estructurado
      }

      // Si el servidor rechaza con 401 (token expirado o inválido), purgar sesión obsoleta
      if (response.status === 401) {
        if (typeof window !== 'undefined') {
          localStorage.removeItem('medicapp_auth_session_v1');
          window.dispatchEvent(new CustomEvent('medicapp_auth_expired'));
        }
      }

      throw new ApiError(response.status, code, message);
    }

    return (await response.json()) as T;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    if (DEMO_FALLBACK && fallback) {
      return fallback();
    }
    throw new ApiError(
      503,
      'NETWORK_UNAVAILABLE',
      'No fue posible conectar con el servidor de MedicApp. Verifique su conexion e intente nuevamente.'
    );
  }
}

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return '7f9b2d1c8e4a6f3012d9b8c7a6e5f4d3c2b1a0987654321fedcba0123456789a';
}

export const medicAppApi = {
  async login(payload: LoginRequest): Promise<LoginResponse> {
    return requestJson<LoginResponse>(
      '/api/v1/auth/login',
      { method: 'POST', body: JSON.stringify(payload) },
      () => {
        const role: UserRole = payload.role_hint || 'PATIENT';
        const needs2fa = (role === 'DOCTOR' || role === 'ADMIN') && !payload.totp_code;
        const demoProfile =
          role === 'DOCTOR'
            ? {
                id: 'usr-doc-101',
                first_name: 'Marcela',
                last_name: 'Gonzalez Rojas',
                email: 'mgonzalez@iachi.cl',
              }
            : role === 'RECEPTIONIST'
            ? {
                id: 'f1111111-1111-4111-8111-111111111111',
                first_name: 'Sofía',
                last_name: 'Morales Vera',
                email: 'recepcion@iachi.cl',
              }
            : role === 'ADMIN'
            ? {
                id: 'usr-adm-001',
                first_name: 'Pedro M.',
                last_name: 'Contreras Lagos',
                email: 'dpo@iachi.cl',
              }
            : {
                id: 'b2222222-2222-4222-8222-222222222222',
                first_name: 'Juan',
                last_name: 'Pérez Morales',
                email: 'juan.perez@nuble.cl',
              };
        return {
          access_token: needs2fa ? '' : 'demo.jwt.rs256.medicapp',
          token_type: 'Bearer',
          expires_in: 86400,
          requires_2fa: needs2fa,
          user: {
            ...demoProfile,
            rut: payload.rut,
            role,
            is_2fa_enabled: role === 'DOCTOR' || role === 'ADMIN',
          },
          demo_mode: true,
        };
      }
    );
  },

  async listSpecialties(): Promise<Specialty[]> {
    return requestJson<Specialty[]>('/api/v1/specialties', { method: 'GET' }, () => DEMO_SPECIALTIES);
  },

  async listDoctors(filters?: {
    specialty_id?: string;
    telemedicine_only?: boolean;
    query?: string;
  }): Promise<DoctorProfile[]> {
    const params = new URLSearchParams();
    if (filters?.specialty_id) params.set('specialty_id', filters.specialty_id);
    if (filters?.telemedicine_only) params.set('telemedicine_only', 'true');
    if (filters?.query) params.set('q', filters.query);
    const qs = params.toString() ? `?${params.toString()}` : '';

    const raw = await requestJson<any[]>(`/api/v1/doctors${qs}`, { method: 'GET' }, () => {
      return DEMO_DOCTORS.filter((doc) => {
        if (filters?.specialty_id && doc.specialty_id !== filters.specialty_id) return false;
        if (filters?.telemedicine_only && !doc.telemedicine_enabled) return false;
        if (filters?.query) {
          const q = filters.query.toLowerCase();
          const match =
            doc.full_name.toLowerCase().includes(q) ||
            doc.specialty_name.toLowerCase().includes(q) ||
            doc.commune.toLowerCase().includes(q) ||
            doc.rnpi_registration.toLowerCase().includes(q);
          if (!match) return false;
        }
        return true;
      });
    });

    const baseDoctors: DoctorProfile[] = (raw || []).map((d: any, idx: number) => ({
      id: d.id || d.provider_id || `doc-${idx + 100}`,
      user_id: d.user_id || `usr-${idx + 100}`,
      full_name: d.full_name,
      rnpi_registration: d.rnpi_registration,
      specialty_id: d.specialty_id,
      specialty_name: d.specialty_name,
      code_deis: d.code_deis || 'DEIS-01',
      telemedicine_enabled: d.telemedicine_enabled !== false,
      copay_amount: Number(d.consultation_fee_clp || d.copay_amount || 25000),
      commune: d.commune || (idx % 2 === 0 ? 'Chillan' : 'San Carlos'),
      next_slots: d.next_slots && d.next_slots.length > 0 ? d.next_slots : buildDemoSlots(idx + 1),
    }));

    return Promise.all(
      baseDoctors.map(async (doc) => {
        try {
          if (doc.id && doc.id.includes('-') && doc.id.length >= 32) {
            const slots = await requestJson<any[]>(
              `/api/v1/doctors/${doc.id}/slots`,
              { method: 'GET' },
              () => doc.next_slots
            );
            if (slots && Array.isArray(slots) && slots.length > 0) {
              return {
                ...doc,
                next_slots: slots.slice(0, 4).map((s: any) => ({
                  slot_start: s.slot_start,
                  slot_end: s.slot_end,
                  available: s.available !== false,
                })),
              };
            }
          }
        } catch {
          // fallback a next_slots
        }
        return doc;
      })
    );
  },

  async getDoctorSlots(providerId: string): Promise<DoctorSlot[]> {
    return requestJson<any[]>(
      `/api/v1/doctors/${providerId}/slots`,
      { method: 'GET' },
      () => buildDemoSlots(1)
    )
      .then((slots) => {
        if (!slots || !Array.isArray(slots) || slots.length === 0) {
          return buildDemoSlots(1);
        }
        return slots.slice(0, 8).map((s: any) => ({
          slot_start: s.slot_start,
          slot_end: s.slot_end,
          available: s.available !== false,
        }));
      })
      .catch(() => buildDemoSlots(1));
  },

  async lockSlot(
    payload: SlotLockRequest,
    options?: { simulateConflict?: boolean }
  ): Promise<SlotLockResponse> {
    if (options?.simulateConflict) {
      throw new ApiError(
        409,
        'SLOT_CONFLICT',
        'Otro paciente reservo este bloque horario segundos antes (HTTP 409 Conflict). Seleccione otro horario disponible sin perder sus datos.'
      );
    }

    const bodyPayload = {
      provider_id: payload.provider_id,
      slot_start: payload.slot_start,
      slot_end: payload.slot_end,
      copay_amount: payload.copay_amount ?? 25000,
    };

    const raw = await requestJson<any>(
      '/api/v1/appointments/lock',
      { method: 'POST', body: JSON.stringify(bodyPayload) },
      () => {
        const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
        const doc = DEMO_DOCTORS.find((d) => d.id === payload.provider_id);
        const roomToken = `room-nuble-${Math.floor(1000 + Math.random() * 9000)}`;
        return {
          lock_id: `lock:${payload.provider_id}:${Date.now()}`,
          appointment_id: `apt-${Date.now()}`,
          status: 'RESERVED',
          expires_at: expiresAt,
          ttl_seconds: 600,
          copay_amount: doc?.copay_amount ?? 25000,
          checkout_url: `/teleconsulta/${roomToken}?pago=flow_simulado`,
          webrtc_room_token: roomToken,
          demo_mode: true,
        };
      }
    );

    const roomToken = raw.webrtc_room_token || (raw.appointment_id ? `room-${String(raw.appointment_id).replace(/-/g, '').slice(0, 8)}` : 'room-nuble-2026');
    return {
      lock_id: raw.lock_id || raw.lock_key || `lock:${payload.provider_id}`,
      appointment_id: String(raw.appointment_id),
      status: 'RESERVED',
      expires_at: raw.expires_at || new Date(Date.now() + (raw.ttl_seconds || 600) * 1000).toISOString(),
      ttl_seconds: raw.ttl_seconds || 600,
      copay_amount: Number(raw.copay_amount || payload.copay_amount || 25000),
      checkout_url: `/teleconsulta/${roomToken}?pago=flow_ok`,
      webrtc_room_token: roomToken,
      demo_mode: raw.demo_mode ?? false,
    };
  },

  async confirmDemoPayment(appointmentId: string): Promise<{
    appointment_id: string;
    status: string;
    payment_status: string;
    webrtc_room_token: string;
    message: string;
  }> {
    return requestJson(
      '/api/v1/payments/confirm-demo',
      {
        method: 'POST',
        body: JSON.stringify({ appointment_id: appointmentId }),
      },
      () => {
        const roomToken = `room-${appointmentId.replace(/-/g, '').slice(0, 8)}`;
        return {
          appointment_id: appointmentId,
          status: 'CONFIRMED',
          payment_status: 'PAID',
          webrtc_room_token: roomToken,
          message: 'Pago simulado aprobado exitosamente y cita confirmada en PostgreSQL',
        };
      }
    );
  },

  async listAppointments(): Promise<Appointment[]> {
    return requestJson<Appointment[]>('/api/v1/appointments', { method: 'GET' }, () => [
      {
        id: 'apt-demo-9001',
        patient_id: 'usr-pat-404',
        provider_id: 'doc-101',
        provider_name: 'Dra. Marcela Gonzalez Rojas',
        specialty_name: 'Medicina Interna',
        slot_start: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
        slot_end: new Date(Date.now() + 45 * 60 * 1000).toISOString(),
        status: 'CONFIRMED',
        payment_status: 'PAID',
        copay_amount: 25000,
        webrtc_room_token: 'room-nuble-2026',
      },
    ]);
  },

  async registerConsent(payload: InformedConsentRequest): Promise<InformedConsentResponse> {
    const defaultText =
      payload.consent_text ||
      'Consentimiento informado para atención por telemedicina según Ley 21.541 y custodia de datos de salud según Ley 21.719.';
    const hash = await sha256Hex(
      `${payload.appointment_id}|${payload.patient_rut}|${new Date().toISOString()}`
    );
    const bodyPayload = {
      appointment_id: payload.appointment_id,
      consent_text: defaultText,
      consent_version: payload.consent_version || 'v1.0-ley20584',
      patient_rut: payload.patient_rut,
      accepted_terms: payload.accepted_terms,
      telemedicine_law_21541: payload.telemedicine_law_21541,
    };
    return requestJson<InformedConsentResponse>(
      '/api/v1/consents',
      { method: 'POST', body: JSON.stringify(bodyPayload) },
      () => ({
        id: `cns-${Date.now()}`,
        appointment_id: payload.appointment_id,
        consent_hash: hash,
        accepted_at: new Date().toISOString(),
        ip_address: '190.161.42.18',
        demo_mode: true,
      })
    );
  },

  async sealClinicalRecord(payload: ClinicalRecordRequest): Promise<ClinicalRecordResponse> {
    const hash = await sha256Hex(
      `${payload.appointment_id}|${payload.cie10_code}|${payload.anamnesis}|${payload.indications}`
    );
    return requestJson<ClinicalRecordResponse>(
      '/api/v1/clinical-records',
      { method: 'POST', body: JSON.stringify(payload) },
      () => ({
        id: `rec-${Date.now()}`,
        appointment_id: payload.appointment_id,
        anamnesis: payload.anamnesis,
        physical_exam: payload.physical_exam,
        cie10_code: payload.cie10_code.toUpperCase(),
        indications: payload.indications,
        record_hash: hash,
        signature_cert_serial: 'CL-FEA-HSM-2026-994102',
        worm_object_key: `worm/2026/11/rec-${Date.now()}.enc.json`,
        enc_key_id: 'aes-256-gcm-nuble-k01',
        registered_at: new Date().toISOString(),
        demo_mode: true,
      })
    );
  },

  async createPrescription(payload: PrescriptionCreateRequest): Promise<PrescriptionRecord> {
    return requestJson<PrescriptionRecord>(
      '/api/v1/prescriptions',
      { method: 'POST', body: JSON.stringify(payload) },
      () => {
        const id = `RX-2026-NUBLE-${Math.floor(1000 + Math.random() * 8999)}`;
        const validUntil = new Date(Date.now() + payload.valid_days * 86400000)
          .toISOString()
          .slice(0, 10);
        const created: PrescriptionRecord = {
          id,
          record_id: payload.record_id,
          medication_name: payload.medication_name,
          dosage_instructions: payload.dosage_instructions,
          fhir_bundle: {
            resourceType: 'MedicationRequest',
            status: 'active',
            intent: 'order',
            medicationCodeableConcept: { text: payload.medication_name },
            dosageInstruction: [{ text: payload.dosage_instructions }],
          },
          fea_signature_b64: 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA9a1b2c3d4e5f',
          fea_cert_serial: 'CL-FEA-HSM-2026-994102',
          validation_qr_url: `https://medicapp.iachi.cl/farmacia/validar?id=${id}`,
          valid_until: validUntil,
          status: 'ACTIVE',
          created_at: new Date().toISOString(),
          prescriber_name: 'Dra. Marcela Gonzalez Rojas',
          prescriber_rnpi: 'RNPI-482910',
          patient_initials: 'C. V. D.',
          demo_mode: true,
        };
        DEMO_PRESCRIPTIONS[id] = created;
        return created;
      }
    );
  },

  async verifyPrescription(id: string): Promise<PrescriptionRecord> {
    const cleanId = id.trim().toUpperCase();
    // Prioridad inmediata a recetas demo para el portal de validación y pruebas
    const demo = DEMO_PRESCRIPTIONS[cleanId];
    if (demo) {
      return { ...demo };
    }

    try {
      const res = await requestJson<any>(
        `/api/v1/prescriptions/verify/${encodeURIComponent(cleanId)}`,
        { method: 'GET' }
      );
      return {
        id: String(res.id),
        record_id: 'rec-hl7-fhir',
        medication_name: res.medication_name,
        dosage_instructions: res.dosage_instructions,
        fhir_bundle: {
          resourceType: 'MedicationRequest',
          status: 'active',
          intent: 'order',
          medicationCodeableConcept: { text: res.medication_name },
        },
        fea_signature_b64: res.signature_valid
          ? 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA7f9b2d1c9a0e'
          : 'FIRMA_PKCS7_NO_VERIFICADA',
        fea_cert_serial: res.fea_cert_serial,
        validation_qr_url: `/farmacia/validar?id=${encodeURIComponent(cleanId)}`,
        valid_until: String(res.valid_until),
        status: res.status,
        created_at: new Date().toISOString(),
        prescriber_name: 'Facultativo Acreditado RNPI',
        prescriber_rnpi: 'RNPI-MINSAL',
        patient_initials: 'P. T.',
        signature_valid: Boolean(res.signature_valid),
      };
    } catch (err) {
      const fallback = DEMO_PRESCRIPTIONS[cleanId];
      if (fallback) {
        return { ...fallback };
      }
      if (err instanceof ApiError && err.status === 404) {
        throw new ApiError(
          404,
          'PRESCRIPTION_NOT_FOUND',
          `No existe una receta electrónica registrada con el código ${cleanId}.`
        );
      }
      throw err;
    }
  },

  async dispensePrescription(id: string): Promise<PrescriptionRecord> {
    const cleanId = id.trim().toUpperCase();
    if (DEMO_PRESCRIPTIONS[cleanId]) {
      const found = DEMO_PRESCRIPTIONS[cleanId];
      if (found.status === 'DISPENSED') {
        throw new ApiError(
          409,
          'ALREADY_DISPENSED',
          'Esta receta ya fue dispensada anteriormente y no puede reutilizarse.'
        );
      }
      found.status = 'DISPENSED';
      return { ...found };
    }

    return requestJson<PrescriptionRecord>(
      `/api/v1/prescriptions/${encodeURIComponent(cleanId)}/dispense`,
      { method: 'POST' },
      () => {
        const found = DEMO_PRESCRIPTIONS[cleanId];
        if (!found) {
          throw new ApiError(404, 'PRESCRIPTION_NOT_FOUND', 'Receta no encontrada.');
        }
        if (found.status === 'DISPENSED') {
          throw new ApiError(
            409,
            'ALREADY_DISPENSED',
            'Esta receta ya fue dispensada anteriormente y no puede reutilizarse.'
          );
        }
        found.status = 'DISPENSED';
        return { ...found };
      }
    );
  },

  async listArcoTickets(): Promise<ArcoTicket[]> {
    try {
      const raw = await requestJson<any[]>('/api/v1/arco', { method: 'GET' });
      if (Array.isArray(raw) && raw.length > 0) {
        return raw.map((req) => ({
          id: String(req.id),
          ticket_number:
            req.ticket_code || req.ticket_number || `ARCO-${String(req.id).slice(0, 8).toUpperCase()}`,
          right_type: req.request_type || req.right_type || 'PORTABILITY',
          details: req.reason || req.details || '',
          status: req.status || 'OPEN',
          created_at: req.created_at || new Date().toISOString(),
          due_date: req.due_date || new Date().toISOString().slice(0, 10),
          sla_business_days: 15,
        }));
      }
      return [...DEMO_ARCO_TICKETS];
    } catch {
      return [...DEMO_ARCO_TICKETS];
    }
  },

  async createArcoTicket(payload: ArcoTicketRequest): Promise<ArcoTicket> {
    return requestJson<ArcoTicket>(
      '/api/v1/arco',
      { method: 'POST', body: JSON.stringify(payload) },
      () => {
        const due = new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10);
        const ticket: ArcoTicket = {
          id: `arco-${Date.now()}`,
          ticket_number: `ARCO-2026-${Math.floor(1000 + Math.random() * 8999)}`,
          right_type: payload.right_type,
          details: payload.details,
          status: 'OPEN',
          created_at: new Date().toISOString(),
          due_date: due,
          sla_business_days: 15,
          demo_mode: true,
        };
        DEMO_ARCO_TICKETS.unshift(ticket);
        return ticket;
      }
    );
  },

  async listAuditLogs(): Promise<AuditLogEntry[]> {
    try {
      const raw = await requestJson<any[]>('/api/v1/audit-logs', { method: 'GET' });
      if (Array.isArray(raw) && raw.length > 0) {
        return raw.map((entry) => ({
          id: String(entry.id),
          actor_user_id: String(entry.actor_user_id),
          actor_label:
            entry.actor_label || `Usuario (${String(entry.actor_user_id).slice(0, 8)})`,
          action: entry.action || 'OPERACION_CLINICA',
          resource_affected: entry.resource_affected || 'recurso/sistema',
          ip_address: entry.ip_address || '127.0.0.1',
          payload_hash: entry.payload_hash || 'SHA-256-INMUTABLE',
          timestamp: entry.timestamp || entry.created_at || new Date().toISOString(),
        }));
      }
      return [...readDemoAuditLogs(), ...DEMO_AUDIT_LOGS];
    } catch {
      return [...readDemoAuditLogs(), ...DEMO_AUDIT_LOGS];
    }
  },

  async getInstitution(): Promise<InstitutionConfig> {
    return requestJson<InstitutionConfig>(
      '/api/v1/institutions/current',
      { method: 'GET' },
      () => readInstitutionDemo() || DEFAULT_INSTITUTION
    );
  },

  async updateInstitutionMode(schedulingOnly: boolean): Promise<InstitutionConfig> {
    const applyDemo = () => {
      const current = readInstitutionDemo();
      const updated: InstitutionConfig = {
        ...current,
        scheduling_only: schedulingOnly,
        telemedicine_enabled: !schedulingOnly,
      };
      writeInstitutionDemo(updated);
      appendDemoAuditLog({
        actor_user_id: 'f1111111-1111-4111-8111-111111111111',
        actor_label: 'Sofía Morales (RECEPTIONIST)',
        action: 'UPDATE_INSTITUTION_MODE',
        resource_affected: `institutions/${updated.id}`,
        ip_address: '190.161.42.18',
        payload_hash: 'a1b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef0',
      });
      return updated;
    };

    try {
      const updated = await requestJson<InstitutionConfig>(
        '/api/v1/institutions/current/mode',
        {
          method: 'PATCH',
          body: JSON.stringify({ scheduling_only: schedulingOnly }),
        },
        applyDemo
      );
      writeInstitutionDemo(updated);
      return updated;
    } catch {
      return applyDemo();
    }
  },

  async listEnrichedAppointments(providerId?: string): Promise<EnrichedAppointment[]> {
    const qs = providerId ? `?provider_id=${encodeURIComponent(providerId)}` : '';
    const filterDemo = () => {
      const all = readAppointmentsDemo();
      return providerId ? all.filter((a) => a.provider_id === providerId) : all;
    };
    try {
      const list = await requestJson<EnrichedAppointment[]>(
        `/api/v1/reception/appointments${qs}`,
        { method: 'GET' },
        filterDemo
      );
      if (Array.isArray(list) && list.length > 0) {
        return list.map((item) => ({
          ...item,
          copay_amount: Number(item.copay_amount || 0),
        }));
      }
      return filterDemo();
    } catch {
      return filterDemo();
    }
  },

  async createInPersonBooking(payload: InPersonBookingRequest): Promise<EnrichedAppointment> {
    const createDemo = () => {
      const all = readAppointmentsDemo();
      const doc = DEMO_DOCTORS.find((d) => d.id === payload.provider_id);
      const id = `apt-meson-${Date.now()}`;
      const created: EnrichedAppointment = {
        id,
        patient_id: `pat-${Date.now()}`,
        patient_name: `${payload.patient_first_name.trim()} ${payload.patient_last_name.trim()}`.trim(),
        patient_rut: payload.patient_rut,
        patient_email: payload.patient_email?.trim() || 'paciente.meson@iachi.cl',
        provider_id: payload.provider_id,
        provider_name: payload.provider_name || doc?.full_name || 'Médico RNPI',
        provider_rnpi: payload.provider_rnpi || doc?.rnpi_registration || 'RNPI-482910',
        specialty_name: payload.specialty_name || doc?.specialty_name || 'Medicina General',
        slot_start: payload.slot_start,
        slot_end: payload.slot_end,
        status: payload.mark_checked_in
          ? 'CHECKED_IN'
          : payload.mark_paid
          ? 'CONFIRMED'
          : 'RESERVED',
        payment_status: payload.mark_paid ? 'PAID' : 'PENDING',
        modality: payload.modality,
        payment_method: payload.payment_method,
        payment_receipt_number:
          payload.payment_receipt_number?.trim() ||
          (payload.mark_paid ? `BOL-${Math.floor(10000 + Math.random() * 89999)}` : null),
        payment_notes: payload.payment_notes?.trim() || null,
        paid_at: payload.mark_paid ? new Date().toISOString() : null,
        copay_amount: Number(payload.copay_amount || 0),
        webrtc_room_token:
          payload.modality === 'TELEMEDICINE'
            ? `room-${Math.floor(1000 + Math.random() * 8999)}`
            : null,
        created_at: new Date().toISOString(),
      };
      writeAppointmentsDemo([created, ...all]);
      appendDemoAuditLog({
        actor_user_id: 'f1111111-1111-4111-8111-111111111111',
        actor_label: 'Sofía Morales (RECEPTIONIST)',
        action: `RECEPTION_BOOKING_${payload.payment_method}`,
        resource_affected: `appointments/${created.id}`,
        ip_address: '190.161.42.18',
        payload_hash: 'c8f1a2b3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcd',
      });
      return created;
    };

    try {
      const created = await requestJson<EnrichedAppointment>(
        '/api/v1/reception/appointments',
        { method: 'POST', body: JSON.stringify(payload) },
        createDemo
      );
      return { ...created, copay_amount: Number(created.copay_amount || 0) };
    } catch {
      return createDemo();
    }
  },

  async updateAppointmentStatus(
    appointmentId: string,
    status: AppointmentStatusType
  ): Promise<EnrichedAppointment> {
    const updateDemo = () => {
      const all = readAppointmentsDemo();
      let updatedItem: EnrichedAppointment | null = null;
      const next = all.map((a) => {
        if (a.id === appointmentId) {
          updatedItem = { ...a, status };
          return updatedItem;
        }
        return a;
      });
      writeAppointmentsDemo(next);
      appendDemoAuditLog({
        actor_user_id: 'usr-staff',
        actor_label: 'Operación Clínica / Recepción',
        action: `APPOINTMENT_STATUS_${status}`,
        resource_affected: `appointments/${appointmentId}`,
        ip_address: '190.161.42.18',
        payload_hash: 'e4f5a6b7c8d9e0f1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f70819',
      });
      if (!updatedItem) {
        throw new ApiError(404, 'NOT_FOUND', 'Cita no encontrada.');
      }
      return updatedItem;
    };

    try {
      const updated = await requestJson<EnrichedAppointment>(
        `/api/v1/appointments/${encodeURIComponent(appointmentId)}/status`,
        { method: 'PATCH', body: JSON.stringify({ status }) },
        updateDemo
      );
      return { ...updated, copay_amount: Number(updated.copay_amount || 0) };
    } catch {
      return updateDemo();
    }
  },

  async recordInPersonPayment(
    appointmentId: string,
    payload: InPersonPaymentRequest
  ): Promise<EnrichedAppointment> {
    const updateDemo = () => {
      const all = readAppointmentsDemo();
      let updatedItem: EnrichedAppointment | null = null;
      const next = all.map((a) => {
        if (a.id === appointmentId) {
          updatedItem = {
            ...a,
            payment_status: 'PAID',
            status: a.status === 'RESERVED' ? 'CONFIRMED' : a.status,
            payment_method: payload.payment_method,
            payment_receipt_number:
              payload.payment_receipt_number?.trim() ||
              `BOL-${Math.floor(10000 + Math.random() * 89999)}`,
            payment_notes: payload.payment_notes?.trim() || a.payment_notes || null,
            copay_amount:
              payload.copay_amount !== undefined ? payload.copay_amount : a.copay_amount,
            paid_at: new Date().toISOString(),
          };
          return updatedItem;
        }
        return a;
      });
      writeAppointmentsDemo(next);
      appendDemoAuditLog({
        actor_user_id: 'f1111111-1111-4111-8111-111111111111',
        actor_label: 'Sofía Morales (RECEPTIONIST)',
        action: `IN_PERSON_PAYMENT_${payload.payment_method}`,
        resource_affected: `appointments/${appointmentId}`,
        ip_address: '190.161.42.18',
        payload_hash: 'f1e2d3c4b5a69788796a5b4c3d2e1f0a9b8c7d6e5f4a3b2c1d0e9f8a7b6c5d4e',
      });
      if (!updatedItem) {
        throw new ApiError(404, 'NOT_FOUND', 'Cita no encontrada.');
      }
      return updatedItem;
    };

    try {
      const updated = await requestJson<EnrichedAppointment>(
        `/api/v1/appointments/${encodeURIComponent(appointmentId)}/payment/in-person`,
        { method: 'POST', body: JSON.stringify(payload) },
        updateDemo
      );
      return { ...updated, copay_amount: Number(updated.copay_amount || 0) };
    } catch {
      return updateDemo();
    }
  },

  async getProviderSchedule(providerId: string): Promise<ProviderScheduleDay[]> {
    try {
      const list = await requestJson<ProviderScheduleDay[]>(
        `/api/v1/doctors/${encodeURIComponent(providerId)}/schedule`,
        { method: 'GET' },
        () => readScheduleDemo(providerId)
      );
      return Array.isArray(list) && list.length > 0 ? list : readScheduleDemo(providerId);
    } catch {
      return readScheduleDemo(providerId);
    }
  },

  async saveProviderSchedule(
    providerId: string,
    days: ProviderScheduleDay[]
  ): Promise<ProviderScheduleDay[]> {
    const saveDemo = () => writeScheduleDemo(providerId, days);
    try {
      const saved = await requestJson<ProviderScheduleDay[]>(
        `/api/v1/doctors/${encodeURIComponent(providerId)}/schedule`,
        { method: 'PUT', body: JSON.stringify({ days }) },
        saveDemo
      );
      writeScheduleDemo(providerId, saved);
      return saved;
    } catch {
      return saveDemo();
    }
  },

  async getJson<T = unknown>(path: string, token: string): Promise<T> {
    return requestJson<T>(path, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });
  },

  async postJson<T = unknown>(path: string, body: unknown, token: string): Promise<T> {
    return requestJson<T>(path, {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { Authorization: `Bearer ${token}` },
    });
  },

  async patchJson<T = unknown>(path: string, body: unknown, token: string): Promise<T> {
    return requestJson<T>(path, {
      method: 'PATCH',
      body: JSON.stringify(body),
      headers: { Authorization: `Bearer ${token}` },
    });
  },

  // ── Clínica admin (solo-front) ────────────────────────────────────────────

  async getClinicConfig(): Promise<InstitutionConfig> {
    return requestJson('/api/v1/clinic/config', { method: 'GET' }, () => readInstitutionDemo());
  },

  async updateClinicConfig(payload: Partial<InstitutionConfig>): Promise<InstitutionConfig> {
    return requestJson('/api/v1/clinic/config', { method: 'PATCH', body: JSON.stringify(payload) }, () => {
      const current = readInstitutionDemo();
      const updated = { ...current, ...payload } as InstitutionConfig;
      writeInstitutionDemo(updated);
      return updated;
    });
  },

  async getClinicStaff(): Promise<{ id: string; rut: string; first_name: string; last_name: string; email: string; role: UserRole; active: boolean }[]> {
    return requestJson('/api/v1/clinic/staff', { method: 'GET' }, () => [
      { id: 'usr-doc-101', rut: '15892410-2', first_name: 'Marcela', last_name: 'Gonzalez Rojas', email: 'mgonzalez@iachi.cl', role: 'DOCTOR' as UserRole, active: true },
      { id: 'usr-doc-102', rut: '14819302-7', first_name: 'Rodrigo', last_name: 'Fuentes Valdes', email: 'rfuentes@iachi.cl', role: 'DOCTOR' as UserRole, active: true },
      { id: 'f1111111-1111-4111-8111-111111111111', rut: '16901234-5', first_name: 'Sofía', last_name: 'Morales Vera', email: 'recepcion@iachi.cl', role: 'RECEPTIONIST' as UserRole, active: true },
    ]);
  },

  async createClinicInvitation(payload: { email: string; role: string }): Promise<{ token?: string; id?: string }> {
    return requestJson('/api/v1/clinic/invitations', { method: 'POST', body: JSON.stringify(payload) }, () => ({
      id: `inv-${Date.now()}`,
      token: `demo-invite-${Math.random().toString(36).slice(2, 10)}`,
    }));
  },

  // ── Agenda pública (solo-front) ────────────────────────────────────────────

  async getAgendaClinic(slug: string): Promise<{
    id: string; name: string; commune: string; address: string | null;
    telemedicine_enabled: boolean; slug: string;
    doctors: { provider_id: string; full_name: string; specialty: string;
               telemedicine_enabled: boolean; consultation_fee_clp: number | null }[];
  }> {
    return requestJson(
      `/api/v1/agenda/${encodeURIComponent(slug)}`,
      { method: 'GET' },
      () => ({
        id: 'e1111111-1111-4111-8111-111111111111',
        name: 'Centro Médico IACHI Chillán',
        commune: 'Chillán',
        address: 'Av. Libertad 540, Chillán, Región de Ñuble',
        telemedicine_enabled: true,
        slug,
        doctors: DEMO_DOCTORS.map((d) => ({
          provider_id: d.id,
          full_name: d.full_name,
          specialty: d.specialty_name,
          telemedicine_enabled: d.telemedicine_enabled,
          consultation_fee_clp: d.copay_amount,
        })),
      })
    );
  },

  async bookPublic(payload: {
    provider_id: string; slot_start: string; slot_end: string;
    patient_name: string; patient_email: string;
  }): Promise<{ appointment_id: string; webrtc_room_token: string; slot_start: string; slot_end: string; provider_name: string }> {
    return requestJson(
      '/api/v1/agenda/book',
      { method: 'POST', body: JSON.stringify(payload) },
      () => {
        const doc = DEMO_DOCTORS.find((d) => d.id === payload.provider_id);
        const id = `apt-pub-${Date.now()}`;
        const token = `room-${id.replace(/\D/g, '').slice(-8)}`;
        return {
          appointment_id: id,
          webrtc_room_token: token,
          slot_start: payload.slot_start,
          slot_end: payload.slot_end,
          provider_name: doc?.full_name ?? 'Médico',
        };
      }
    );
  },

  // ── Operador IACHI (solo-front) ───────────────────────────────────────────

  async getOperatorInstitutions(): Promise<unknown[]> {
    return requestJson('/api/v1/admin/institutions', { method: 'GET' }, () => [
      {
        id: 'e1111111-1111-4111-8111-111111111111',
        name: 'Centro Médico IACHI Chillán',
        rut: '76543210-5',
        commune: 'Chillán',
        address: 'Av. Libertad 540, Chillán, Región de Ñuble',
        scheduling_only: false,
        telemedicine_enabled: true,
        active: true,
        created_at: '2024-01-15T10:00:00Z',
      },
      {
        id: 'e2222222-2222-4222-8222-222222222222',
        name: 'Centro Traumatológico de Ñuble',
        rut: '76123456-7',
        commune: 'Chillán',
        address: 'Calle Arauco 1120, Chillán',
        scheduling_only: true,
        telemedicine_enabled: false,
        active: true,
        created_at: '2026-09-01T10:00:00Z',
      },
      {
        id: 'e3333333-3333-4333-8333-333333333333',
        name: 'Clínica Los Andes Chillán',
        rut: '76234567-8',
        commune: 'Chillán',
        address: 'Los Andes 890, Chillán',
        scheduling_only: false,
        telemedicine_enabled: true,
        active: true,
        created_at: '2026-10-01T10:00:00Z',
      },
      {
        id: 'e4444444-4444-4444-8444-444444444444',
        name: 'Clínica Ejemplo 1',
        rut: '76345678-9',
        commune: 'San Carlos',
        address: 'General Lagos 455, San Carlos',
        scheduling_only: false,
        telemedicine_enabled: false,
        active: false,
        created_at: '2026-11-01T10:00:00Z',
      },
    ]);
  },

  async getOperatorDemoRequests(): Promise<unknown[]> {
    return requestJson('/api/v1/admin/demo-requests', { method: 'GET' }, () => [
      {
        id: 'demo-req-001',
        name: 'Carlos Muñoz',
        clinic_name: 'Clínica Ñuble',
        email: 'cmunoz@clinica-nuble.cl',
        phone: '+56 9 1234 5678',
        goal: 'Implementar agenda online y telemedicina para 5 médicos',
        status: 'PENDING' as const,
        notes: null,
        created_at: '2026-11-20T09:00:00Z',
      },
      {
        id: 'demo-req-002',
        name: 'Patricia Lagos',
        clinic_name: 'Centro Salud Talca',
        email: 'plagos@saludtalca.cl',
        phone: null,
        goal: null,
        status: 'CONTACTED' as const,
        notes: 'Llamada pendiente para el jueves',
        created_at: '2026-11-18T14:00:00Z',
      },
    ]);
  },

  async createOperatorInstitution(data: { name: string; rut: string; commune: string; address: string }): Promise<unknown> {
    return requestJson('/api/v1/admin/institutions', { method: 'POST', body: JSON.stringify(data) }, () => ({
      id: `inst-${Date.now()}`,
      ...data,
      scheduling_only: false,
      telemedicine_enabled: true,
      active: true,
      created_at: new Date().toISOString(),
    }));
  },

  async deactivateOperatorInstitution(id: string): Promise<void> {
    return requestJson(`/api/v1/admin/institutions/${id}/deactivate`, { method: 'POST', body: '{}' }, () => undefined as unknown as void);
  },

  async createOperatorInvitation(payload: { institution_id: string; email: string; role: string }): Promise<{ token?: string }> {
    return requestJson('/api/v1/admin/invitations', { method: 'POST', body: JSON.stringify(payload) }, () => ({
      token: `inv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    }));
  },

  async updateOperatorDemoStatus(id: string, status: string): Promise<void> {
    return requestJson(`/api/v1/admin/demo-requests/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }, () => undefined as unknown as void);
  },

  async requestDemo(payload: { name: string; clinic_name: string; email: string; phone?: string; goal?: string }): Promise<void> {
    return requestJson('/api/v1/demo-requests', { method: 'POST', body: JSON.stringify(payload) }, () => undefined as unknown as void);
  },

  async validateInvitationToken(token: string): Promise<{ email: string; role: string; institution_name: string }> {
    return requestJson(`/api/v1/invitations/${token}`, { method: 'GET' }, () => ({
      email: 'nuevo@usuario.cl',
      role: 'RECEPTIONIST',
      institution_name: 'Centro Médico IACHI Chillán',
    }));
  },

  async acceptInvitation(token: string, payload: { password: string; first_name: string; last_name: string; rut: string }): Promise<void> {
    return requestJson(`/api/v1/invitations/${token}/accept`, { method: 'POST', body: JSON.stringify(payload) }, () => undefined as unknown as void);
  },
};
