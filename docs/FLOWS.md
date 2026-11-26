# Medicap — Diagramas de flujo end-to-end

> Documento vivo. Gaps marcados como `[TODO]` o `[PRÓXIMAMENTE]`.
> Última actualización: 2026-11-26

---

## Área 1 — Sitio público Medicap (funnel comercial)

```
Visitante web
    │
    ▼
[Landing] medicap.cl
    │  · Qué es Medicap (copy minimalista, estilo SaaS moderno)
    │  · Capacidades: agenda, telemedicina, recetas, cumplimiento legal
    │  · [PRÓXIMAMENTE] Video demo demostrativo
    │  · [PRÓXIMAMENTE] Preguntas frecuentes
    │  · [PRÓXIMAMENTE] Sección privacidad / términos (Ley 21.719)
    │
    ▼
[CTA] "Solicitar demostración"
    │
    ▼
[Formulario demo] /demo
    │  · Nombre, clínica, email, teléfono, objetivo de la conversación
    │  · Validación básica (no duplicados por email en 24h)
    │  · POST /api/v1/demo-requests  ← ya implementado
    │
    ▼
[Confirmación en pantalla]
    │  · "Recibimos tu solicitud. Te contactaremos pronto."
    │  · [TODO] Correo automático al visitante confirmando recepción
    │           (requiere canal SMTP configurado — Gmail IACHI)
    │
    ▼
[IACHI Comercial recibe alerta]
    │  · Ve la solicitud en /panel/operador → tab "Solicitudes"
    │  · Cambia estado: PENDING → CONTACTED
    │  · Coordina llamada/demo por canal externo (Gmail: iachi.xxx@gmail.com)
    │  · [TODO] Integración Google Calendar para agendar llamada
    │  · [PRÓXIMAMENTE] Pago suscripción Medicap via Flow Sandbox
    │
    ▼
[Demo comercial] — ver Área 2
```

---

## Área 2 — Demo comercial (IACHI → cliente clínica)

```
IACHI Comercial (Helmut) + IACHI TI (Matías/Pedro)
    │
    ├─ Canal de contacto: Gmail IACHI + Google Meet  [TODO: cuenta Gmail IACHI]
    │
    ▼
[Llamada / videollamada]
    │  · IACHI muestra el software en pantalla compartida (Google Meet)
    │  · [PRÓXIMAMENTE] Sandbox interactivo para que cliente explore solo
    │
    ▼
[Cliente decide comprar]
    │
    ▼
[Pago suscripción]  [PRÓXIMAMENTE — Flow Sandbox]
    │  · Plan seleccionado (ver PRODUCTO_MEDICAP.md → precios)
    │  · Flow Sandbox: datos de prueba, no dinero real
    │  · Confirmación de pago → activa onboarding
    │
    ▼
[IACHI TI crea instancia]  → ver Área 3, paso 1
```

---

## Área 3 — Software de la clínica (onboarding → operación)

### 3A. Onboarding (IACHI TI → clínica)

```
IACHI TI
    │
    ▼
[Panel Operador TI] /panel/operador → tab "Instituciones"
    │  · Crea institución: nombre, RUT, comuna, dirección
    │  · POST /api/v1/admin/institutions  ← ya implementado
    │
    ▼
[Genera invitación para TI de la clínica]
    │  · Email + rol ADMIN
    │  · Token SHA-256, TTL 72h
    │  · POST /api/v1/admin/invitations  ← ya implementado
    │  · [TODO] Envío automático del token por correo (SMTP IACHI)
    │           Por ahora: token se copia manualmente y se envía por Gmail
    │
    ▼
[TI de la clínica recibe email con link]
    │  · /invitacion?token=xxx
    │  · [TODO] Página de aceptación de invitación en frontend
    │  · POST /api/v1/admin/invitations/accept  ← ya implementado
    │  · Se crea cuenta ADMIN con credenciales propias
    │
    ▼
[TI clínica entra a su panel] /panel/admin
    │  · [TODO — Paso 3 actual] Configura datos de la clínica
    │  · Crea usuarios: secretaria, médico
    │  · POST /api/v1/clinic/invitations (por email, rol RECEPTIONIST o DOCTOR)
    │
    ▼
[Staff recibe invitación, crea su cuenta]
    │  · Secretaria → /panel/recepcion
    │  · Médico → /panel/medico
    │  · [TODO] Médico configura especialidad y horario de atención
```

### 3B. Operación diaria — paciente agenda por web

```
Paciente
    │
    ▼
[Sitio web de la clínica]  (externo, no Medicap)
    │  · La clínica pone un botón "Agendar hora" que linkea a:
    │    medicap.cl/agenda/[slug-clinica]  [TODO: definir slug por clínica]
    │
    ▼
[Página de agenda pública] /agenda/[slug]
    │  · Muestra médicos disponibles, especialidades, fechas y horas libres
    │  · GET /api/v1/doctors?institution=slug  [TODO: filtro por slug]
    │  · GET /api/v1/doctors/:id/slots
    │
    ▼
[Paciente selecciona médico + hora]
    │
    ▼
[Pago] — Flow Sandbox
    │  · POST /api/v1/appointments/lock  ← ya implementado (bloqueo atómico)
    │  · Redirección a Flow Sandbox
    │  · Webhook confirma pago → cita CONFIRMED
    │
    ▼
[Confirmación + correo al paciente]
    │  · Link a sala de teleconsulta
    │  · [TODO] Envío de correo con link (SMTP)
    │
    ▼
[Día de la consulta]
    │  · Paciente entra al link → /teleconsulta/[roomId]
    │  · Médico entra desde /panel/medico
    │  · WebRTC DTLS-SRTP encriptado  ← ya implementado
    │  · Médico crea ficha clínica, receta digital con FEA
```

### 3C. Operación diaria — paciente por teléfono / presencial

```
Paciente llama o llega a la clínica
    │
    ▼
[Secretaria en /panel/recepcion]
    │  · Busca o crea ficha del paciente
    │  · Agenda hora manualmente
    │  · POST /api/v1/reception/appointments  ← ya implementado
    │  · Registra pago en efectivo / tarjeta
    │  · POST /api/v1/appointments/:id/payment/in-person  ← ya implementado
```

---

## Gaps y TODOs consolidados

| # | Gap | Área | Prioridad MVP |
|---|-----|------|---------------|
| G1 | Envío de correo (SMTP Gmail IACHI) | 1, 2, 3 | Alta — bloquea confirmaciones |
| G2 | Cuenta Gmail IACHI (`iachi.xxx@gmail.com`) | 1, 2 | Alta — necesaria para G1 |
| G3 | Integración Google Calendar (agendar llamada comercial) | 1 | Media — puede ser manual |
| G4 | Página aceptación de invitación (`/invitacion?token=`) | 3 | Alta — bloquea onboarding |
| G5 | Panel `/panel/admin` para TI de clínica | 3 | Alta — Paso 3 en curso |
| G6 | Slug por clínica para página de agenda pública | 3 | Alta |
| G7 | Página pública `/agenda/[slug]` | 3 | Alta |
| G8 | 2 sub-roles OPERATOR (Comercial / TI) | 2 | Media — hoy comparten panel |
| G9 | Pago suscripción Medicap (B2B, clínica → IACHI) | 2 | Media — Flow Sandbox |
| G10 | Video demo en landing | 1 | Baja — `[PRÓXIMAMENTE]` |
| G11 | FAQ, privacidad, términos (Ley 21.719) | 1 | Baja |
| G12 | Horarios de médico configurables | 3 | Media |
| G13 | Especialidades MVP: Psiquiatría + Nutriólogo | 3 | Alta |

---

## Decisiones de arquitectura tomadas

- Una sola app web (`medicap.cl`), misma URL para todos los roles
- Auth Google  [TODO: API key de Google Cloud Console — Helmut la pasa]
- Sin Microsoft/Azure AD
- Canal videollamada comercial: Google Meet (externo, no WebRTC clínico)
- Canal videollamada clínica: WebRTC propio (ya implementado, servidor Ubuntu)
- Pago B2C (paciente → clínica): Flow — ya implementado en Sandbox
- Pago B2B (clínica → Medicap): Flow Sandbox — próximamente
- Dos especialidades en MVP: Psiquiatría y Nutriólogo
- Paciente puede agendar por web (autónomo) O via secretaria (presencial/teléfono)
