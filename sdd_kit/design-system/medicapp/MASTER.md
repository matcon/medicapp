# Design System MASTER - MedicApp (IACHI SpA)

Sistema de diseño clínico consolidado bajo `design-taste-frontend` y `UI/UX Pro Max` para la plataforma de telemedicina, agendamiento atómico e interoperabilidad clínica MedicApp (Innovación Asistencial y Clínica de Chile SpA, Región de Ñuble, Chile).

## 1. Dirección de Producto, Dials y Stack

- **Proyecto:** MedicApp (IACHI SpA, RUT 77.892.410-K, Chillán, Región de Ñuble, Chile).
- **Lectura de Diseño (Design Read):** Plataforma clínica regulada (B2B/B2C) para pacientes urbanos/rurales de Ñuble, especialistas acreditados RNPI, farmacéuticos y auditores DPO, con lenguaje visual clínico de alto contraste y accesibilidad prioritaria WCAG 2.1 AA.
- **Dials de Configuración:** `V:4 M:3 D:4`
  - `DESIGN_VARIANCE: 4` (Asimetría controlada en hero y métricas; colapso estricto a columna única bajo `768px`).
  - `MOTION_INTENSITY: 3` (Microinteracciones sobrias `<= 200 ms`, solo `transform` y `opacity`, respeto estricto a `prefers-reduced-motion`).
  - `VISUAL_DENSITY: 4` (Densidad clínica equilibrada: alta legibilidad para personas mayores en zonas rurales de Ñuble sin sacrificar datos críticos).
- **Stack Frontend:** Next.js 14.2 (App Router, RSC por defecto), React 18, TypeScript 5 estricto, Tailwind CSS 3.4, `@phosphor-icons/react`, Playwright y `@axe-core/playwright`.
- **Integración Backend:** Núcleo hexagonal en Rust (Axum + Tokio + SQLx), PostgreSQL 15 (`uq_active_provider_slot`), Redis 7 (`SET NX PX 600000`), MinIO S3 Object Lock WORM (15 años), Coturn STUN/TURN y WebRTC DTLS-SRTP.

## 2. Paleta Clínica de Alto Contraste (WCAG 2.1 AA)

Tema único claro clínico bloqueado (`light`), sin inversiones abruptas a modo oscuro en secciones intermedias ni gradientes decorativos morados/neón.

| Token CSS | Valor Hex | Rol Clínico | Contraste Verificado |
| :--- | :--- | :--- | :--- |
| `--color-bg` | `#F8FAFC` | Fondo general de página (Slate 50) | Base |
| `--color-surface` | `#FFFFFF` | Tarjetas, modales, paneles y campos de formulario | Base elevada |
| `--color-surface-muted` | `#F1F5F9` | Superficies secundarias, estados inactivos y cabeceras de tabla | Base sutil |
| `--color-border` | `#CBD5E1` | Bordes estructurales visibles (Slate 300) | >= 3:1 en controles |
| `--color-text` | `#0F172A` | Texto principal y titulares (Slate 900) | 17.4:1 sobre `#F8FAFC` |
| `--color-text-muted` | `#334155` | Texto secundario y descripciones (Slate 700) | 10.6:1 sobre `#FFFFFF` |
| `--color-primary` | `#0F766E` | Primario clínico (Teal profundo, CTAs principales y estados válidos) | 5.4:1 con texto `#FFFFFF` |
| `--color-primary-hover` | `#115E59` | Estado hover de botones primarios | 7.3:1 con texto `#FFFFFF` |
| `--color-accent` | `#1D4ED8` | Acento institucional (Azul cobalto para enlaces, foco y estados informativos) | 6.7:1 sobre `#FFFFFF` |
| `--color-danger` | `#B91C1C` | Alerta clínica, conflictos HTTP 409 y errores de validación | 6.4:1 sobre `#FFFFFF` |
| `--color-warning` | `#92400E` | Advertencias de expiración de lock o SLA próximo a vencer | 7.1:1 sobre `#FEF3C7` |

## 3. Tipografía y Escala

- **Familia Principal (UI y Titulares):** `Plus Jakarta Sans` (pesos `400`, `500`, `600`, `700`). Prohibido usar `Inter`, `Fraunces` o `Instrument Serif`.
- **Familia Monoespaciada (Datos, RUT, CIE-10, Hashes SHA-256, Timers):** `JetBrains Mono` con `font-variant-numeric: tabular-nums`.
- **Cuerpo Base:** `16px` mínimo en móvil y escritorio (`text-base`), interlineado `1.6`, `text-wrap: pretty` en párrafos y `text-wrap: balance` en titulares.
- **Escala Fluida de Titulares:** Hero H1 `clamp(2rem, 3.6vw + 0.75rem, 3.25rem)` con `leading-[1.12]`, máximo 2 líneas en escritorio.

## 4. Geometría, Espaciado y Objetivos Táctiles

- **Unidad de Espaciado:** Escala estricta de `4px` / `8px`.
- **Sistema de Radios Bloqueado:** `rounded-xl` (`12px`) para tarjetas/paneles/modales y `rounded-lg` (`8px`) para botones e inputs.
- **Objetivos Táctiles (Touch Targets):** Todo botón, enlace interactivo, checkbox y pestaña debe cumplir `min-h-[44px] min-w-[44px]`.
- **Navegación Superior:** Una sola línea en escritorio (`h-16` a `h-20`, `<= 80px`), skip-to-content link visible al recibir foco, menú móvil limpio bajo `768px` y CTA único consistente `"Agendar hora"`.

## 5. Jerarquía de Prioridad UX Pro Max (10 Categorías)

1. **Accesibilidad (Crítica):** WCAG 2.1 AA, contraste >= 4.5:1 (texto grande >= 3:1), navegación completa por teclado, anillos `focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2`, `aria-live="polite"` en alertas/errores y trampa de foco en modales con cierre `Escape`.
2. **Touch e Interacción (Crítica):** Objetivos >= 44x44 px, estados explícitos (`default`, `hover`, `focus-visible`, `active:scale-[0.98]`, `disabled`, `loading`) y prevención de doble envío en bloqueos de hora y pagos.
3. **Rendimiento (Alta):** LCP <= 1500 ms en 4G/5G rural, CLS < 0.1, React Server Components por defecto y `"use client"` aislado únicamente en componentes interactivos.
4. **Selección de Estilo (Alta):** Estética clínica sobria, sin elementos decorativos innecesarios ni capturas simuladas con cajas `<div>`.
5. **Layout y Responsive (Media-Alta):** Mobile-first (`360px`, `768px`, `1280px`), colapso limpio a una columna bajo `768px` sin scroll horizontal.
6. **Tipografía y Color (Media-Alta):** Máximo 2 familias tipográficas, cifras alineadas con `tabular-nums`, sin texto gris claro de bajo contraste.
7. **Animación y Microinteracciones (Media):** Transiciones <= 200 ms, solo `transform` y `opacity`, desactivadas bajo `prefers-reduced-motion: reduce`.
8. **Formularios y Feedback (Media):** Etiquetas (`<label>`) siempre sobre cada `<input>`, validación inline inmediata (RUT Módulo 11, TOTP, CIE-10, PIN FEA) y recuperación explícita de `HTTP 409 Conflict` sin perder la selección del paciente.
9. **Navegación (Media):** Agendamiento atómico en máximo 3 pasos con indicador de progreso y temporizador regresivo de 10 minutos (lock Redis).
10. **Visualización de Datos (Complementaria):** Tablas clínicas y forenses escaneables, códigos y hashes en `JetBrains Mono` y badges de estado con texto explícito (nunca solo color).

## 6. Reglas de Copy, Iconografía y Anti-Patrones (Pre-Delivery Gate)

- **Cero Em-Dashes y En-Dashes:** Prohibido usar `—` o `–` en cualquier texto visible de UI, etiquetas, atributos `alt`, metadatos o mensajes de error. Usar guion simple `-`, coma, punto o dos puntos.
- **Cero Emojis:** Prohibido usar emojis en controles, badges, alertas o encabezados. Usar exclusivamente `@phosphor-icons/react` con grosor consistente (`weight="regular"` o `"bold"`).
- **Hero Disciplinado:** `min-h-[100dvh]`, padding superior `<= pt-24`, máximo 4 elementos de texto (eyebrow opcional, titular <= 2 líneas, subtexto <= 20 palabras, grupo CTA), cero taglines bajo botones ni paredes de logos dentro del hero.
- **Restricción de Eyebrows:** Máximo `ceil(secciones / 3)` etiquetas uppercase por página; prohibido numerar secciones (`01 / ...`).
- **Privacidad en Cliente (Ley 21.719):** Nunca persistir fichas clínicas, anamnesis, diagnósticos CIE-10 ni secretos 2FA en `localStorage` en texto plano.
- **Estados Completos:** Toda vista conectada a API debe incluir estado de carga, estado vacío accionable, manejo de error de red y fallback de demostración claramente identificado cuando el backend Axum no está disponible localmente.
