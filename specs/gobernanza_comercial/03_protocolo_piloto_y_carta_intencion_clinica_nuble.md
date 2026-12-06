# Protocolo de Marcha Blanca Clínica (60 Días) y Carta de Intención B2B — Región de Ñuble

## 1. Protocolo Operativo de Piloto Clínico (Chillán / San Carlos)

Con el fin de validar empíricamente el impacto comercial y asistencial de **MedicApp** en un establecimiento ambulatorio de la Región de Ñuble, se define un piloto controlado de **60 días corridos** sin costo de licencia fija para el centro participante:

| Etapa | Semanas | Entregable Operativo | KPI de Validación |
|---|---|---|---|
| **1. Levantamiento y Línea Base** | Semanas 1–2 | Carga de 3 a 5 médicos RNPI, bloques en `provider_schedules` y medición histórica de inasistencia (NSP) y tiempo en mesón. | Registro de línea base real (referencia regional: **28% NSP**, 12 min/agendamiento). |
| **2. Operación en Modo Mesón + Anti-NSP** | Semanas 3–6 | Agendamiento atómico presencial/web, confirmación preventiva 24h y activación de Lista de Espera Rural. | Reducción de tasa NSP a **<= 10%**; **0 colisiones** de agenda (`HTTP 409`). |
| **3. Telemedicina + Receta FEA QR** | Semanas 7–8 | Ejecución de teleconsultas WebRTC E2EE y emisión de recetas HL7 FHIR R4 validadas por QR en farmacia asociada. | **NPS >= 60** en pacientes/médicos; validación QR **< 400 ms**. |

---

## 2. Plantilla Oficial de Carta de Intención (LOI — Piloto B2B)

> **CARTA DE INTENCIÓN DE PARTICIPACIÓN EN PILOTO TECNOLÓGICO**
>
> En Chillán, Región de Ñuble, a `[día]` de `[mes]` de `2026`,  
>
> Por medio de la presente, **`[Nombre del Centro Médico / Consulta / Profesional Independiente]`**, RUT `[XX.XXX.XXX-X]`, representado por **`[Nombre del Representante Legal / Director Clínico]`**, manifiesta su interés formal en participar en el **Programa Piloto Controlado de 60 Días** de la plataforma **MedicApp**, desarrollada por **Innovación Asistencial y Clínica de Chile SpA (IACHI SpA — RUT 77.892.410-K)**.
>
> **Alcance del Interés:**
> 1. Evaluar en operación real el módulo de **Agendamiento Atómico y Control Anti-Inasistencia (NSP)** junto con la **Lista de Espera Inteligente** para pacientes de la Región de Ñuble.
> 2. Validar la usabilidad del panel de recepción/mesón y, según disponibilidad del equipo clínico, el flujo de **Telemedicina WebRTC (Ley N° 21.541)** y **Receta Electrónica con QR (Ley N° 19.799)**.
> 3. La presente carta expresa intención de colaboración técnica y validación de producto; no genera obligación pecuniaria durante los 60 días de piloto y se sujeta al Acuerdo de Confidencialidad y Encargado de Tratamiento (DPA Ley N° 21.719) adjunto.
>
> ______________________________  
> **Firma y Timbre Establecimiento / Prestador**  
> Nombre: `[________________________________]`  
> Cargo / RNPI: `[__________________________]`  
> Contacto: `[______________________________]`
