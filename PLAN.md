# PLAN DE ACCIÓN — Medicap / IACHI SpA

> MVP local corriendo en un solo servidor Next.js (3001) + Rust/Axum (3000).  
> Tres módulos, tres tipos de usuario, una sola codebase.

---

## Arquitectura de URLs

| URL | Módulo | Usuario objetivo |
|-----|--------|-----------------|
| `localhost:3001/` | **Sitio web institucional** | Dueños de clínica (venta del SaaS) |
| `localhost:3001/agenda/[slug]` | **Producto paciente** | Paciente de la clínica X |
| `localhost:3001/panel/medico` | **Producto médico** | Médico / teleconsulta |
| `localhost:3001/panel/admin` | **Producto admin clínica** | Admin + secretaria de la clínica |
| `localhost:3001/panel/operador` | **Producto operador IACHI** | Equipo interno IACHI (SaaS ops) |

---

## Módulo 1 — Sitio Web Institucional (`/`)

> Para dueños de clínica. Objetivo: que soliciten una demo o contacto.

### Estado actual
- [x] Hero con propuesta de valor
- [x] Sección "El recorrido clínico en un mismo lugar" (3 capacidades)
- [x] Sección "Cómo funciona" (3 pasos)
- [x] Sección demo con link a portales
- [ ] Formulario de solicitud de demo funcional (hoy solo UI)
- [ ] Página `/plataforma` con detalle de capacidades
- [ ] Texto de precio / plan (MVP: "Contáctanos")

### Flujo end-to-end esperado
1. Dueño de clínica llega a `/`
2. Ve la propuesta de valor y el "cómo funciona"
3. Hace clic en "Solicitar demo" → formulario → se guarda en DB (tabla `demo_requests`)
4. IACHI recibe la solicitud en `/panel/operador` → aprueba → crea la institución
5. Admin de la clínica recibe invitación por correo (token simulado en MVP)

---

## Módulo 2 — Producto Paciente (`/agenda/[slug]`)

> Para pacientes de cada clínica. No requiere login.

### Estado actual
- [x] Página de agenda pública `/agenda/[slug]`
- [x] Muestra médicos disponibles por clínica
- [x] Selección de médico → slots de disponibilidad
- [x] Formulario nombre + email → `POST /api/v1/agenda/book`
- [x] Respuesta con `webrtc_room_token` y link `/teleconsulta/[roomId]`
- [ ] **BUG ACTIVO**: endpoint `GET /api/v1/agenda/:slug` retorna 500 por type mismatch `NUMERIC` vs `f64` en `consultation_fee_clp` — requiere recompilar backend con fix
- [ ] Emails simulados (hoy se muestra el token en pantalla)

### Flujo end-to-end esperado
1. Paciente entra a `localhost:3001/agenda/centro-medico-iachi-chillan`
2. Selecciona médico → elige hora → ingresa nombre y email
3. Confirma → recibe `webrtc_room_token` en pantalla
4. Clic en "Entrar a la sala" → `/teleconsulta/room-XXXXXXXX`
5. Médico en su panel ve la cita confirmada → entra a la misma sala

---

## Módulo 3 — Producto Software de Clínica

### 3a. Panel Médico (`/panel/medico`)

- [x] Tabs: agenda del día + horarios
- [x] Lista de citas con link "Videoconsulta"
- [x] Sala teleconsulta (`/teleconsulta/[roomId]`): video, chat, ficha clínica, recetas FEA
- [x] Login médico (`/login/medico`)
- [ ] Horarios reales (hoy usa demoStore)
- [ ] Recetas FEA con firma real (hoy simulado)

### 3b. Panel Admin / Secretaria (`/panel/admin`)

- [x] Tab "Datos de la clínica": ver y editar nombre, comuna, dirección, telemedicina
- [x] Tab "Personal": lista de staff, invitar por email con link de activación
- [x] Login admin (`/login/admin`) → redirige a `/panel/admin`
- [ ] Recepción: registrar llegada de paciente, gestionar colas
- [ ] Gestión de horarios del médico

### 3c. Panel Operador IACHI (`/panel/operador`)

- [x] Crear instituciones
- [x] Invitar admins de clínica
- [x] Ver solicitudes de demo
- [ ] Dashboard de métricas (citas, ingresos)
- [ ] Gestión de planes / facturación

---

## Stack técnico

| Capa | Tecnología |
|------|-----------|
| Backend | Rust + Axum, hexagonal (Ports & Adapters) |
| Base de datos | PostgreSQL 15, SQLx migrations |
| Cache / locks | Redis 7 |
| Frontend | Next.js 14, TypeScript, Tailwind CSS |
| Auth | JWT RS256, TOTP 2FA (médicos/admin) |
| WebRTC | DTLS-SRTP, Coturn, señalización Axum |
| Multi-tenant | `institution_id` en cada request autenticado |
| Invitaciones | SHA-256 token, 72h TTL |
| Correo | Simulado (token en pantalla para MVP) |

---

## Próximos pasos prioritarios (MVP)

### P0 — Bugs bloqueantes
- [ ] Fix type mismatch `consultation_fee_clp` en `/api/v1/agenda/:slug` → recompilar con `+1.99.1`
- [ ] Verificar slug `centro-medico-iachi-chillan` en DB (migración 006)

### P1 — Flujos incompletos
- [ ] Formulario demo en `/` → guardar en `demo_requests` → confirmar en pantalla
- [ ] Recepción: secretaria puede registrar llegada y ver agenda del día

### P2 — Mejoras de demo
- [ ] Hub de acceso rápido: `localhost:3001` muestra las 3 URLs de los módulos
- [ ] Página `/plataforma` con screenshots o descripción de cada módulo
- [ ] Mejor manejo de errores en agenda cuando backend no responde

### P3 — Post-MVP
- [ ] Email real (SMTP / Resend)
- [ ] Pagos (Flow Chile)
- [ ] Sub-roles OPERATOR (Comercial vs TI)
- [ ] Firma FEA real
- [ ] Deploy en VPS (Ubuntu + Nginx + systemd)

---

## Credenciales demo

| Usuario | Email | Password | Rol |
|---------|-------|----------|-----|
| Dr. M. Contreras | `mcontreras@iachi.cl` | `MedicApp2026!` | DOCTOR |
| Admin clínica | *(invitar desde /panel/operador)* | — | ADMIN |
| Paciente | *(crear en /agenda/[slug])* | — | PATIENT |
| Operador IACHI | `operador@iachi.cl` | `MedicApp2026!` | OPERATOR |

---

*Documento generado con el contexto completo de la sesión de desarrollo. Actualizar a medida que se completan ítems.*
