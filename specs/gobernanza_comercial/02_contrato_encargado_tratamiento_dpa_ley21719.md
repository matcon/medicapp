# Contrato Tipo de Encargado de Tratamiento de Datos Sensibles de Salud (DPA — Ley N° 21.719)

**Entre**:  
- **EL RESPONSABLE DEL TRATAMIENTO (CLIENTE CLÍNICO)**: `[Nombre del Centro Médico / Prestador Institucional]`, RUT `[XX.XXX.XXX-X]`, domiciliado en `[Dirección, Comuna, Región de Ñuble]`.  
- **EL ENCARGADO DEL TRATAMIENTO (PROVEEDOR TECNOLÓGICO)**: **Innovación Asistencial y Clínica de Chile SpA (IACHI SpA)**, RUT `77.892.410-K`, domiciliada en Chillán, Región de Ñuble, operadora de la plataforma **MedicApp**.

---

## Cláusula 1 — Objeto y Marco Legal
IACHI SpA tratará los datos personales y datos sensibles relativos a la salud de los pacientes del Cliente **exclusivamente** conforme a las instrucciones documentadas de éste para operar los módulos contratados de MedicApp (*Solo Agendamiento* o *Suite Telemedicina + Ficha Clínica + Receta FEA*), en estricto cumplimiento de la **Ley N° 21.719**, **Ley N° 20.584**, **D.S. N° 41/2012 (MINSAL)**, **Ley N° 21.541**, **Ley N° 19.799** y **Ley N° 21.663**.

## Cláusula 2 — Prohibición de Uso Secundario y Comercialización
Queda estrictamente prohibido a IACHI SpA utilizar, ceder, transferir o comercializar los datos clínicos de los pacientes para fines publicitarios, perfilamiento comercial o entrenamiento de modelos externos. La propiedad jurídica de la ficha clínica corresponde al paciente y su custodia legal al establecimiento prestador.

## Cláusula 3 — Medidas Técnicas y Organizativas de Seguridad
IACHI SpA garantiza los siguientes controles verificables:
1. **Residencia y Soberanía de Datos**: Procesamiento y almacenamiento primario en territorio chileno (**Oracle Cloud Infrastructure — Región `sa-santiago-1`, Santiago**).
2. **Cifrado y Custodia Inmutable**: Cifrado en tránsito **TLS 1.3**, cifrado en reposo **AES-256-GCM**, videoconsultas WebRTC cifradas extremo a extremo (**DTLS-SRTP**) sin grabación intermedia, y custodia **WORM a 15 años** (`MinIO Object Lock Compliance` + triggers PostgreSQL `SQLSTATE P0001`).
3. **Control de Acceso Estricto**: RBAC de 5 roles (`PATIENT`, `DOCTOR`, `RECEPTIONIST`, `PHARMACIST`, `ADMIN`), autenticación multifactor TOTP para facultativos/administradores y bitácora forense inmutable `audit_logs`.

## Cláusula 4 — Asistencia en Derechos ARCO+P (Art. 16 Ley N° 21.719)
MedicApp provee un portal dedicado de solicitudes **ARCO+P** (Acceso, Rectificación, Cancelación, Oposición y Portabilidad HL7 FHIR R4) con seguimiento automático del plazo legal de **15 días hábiles** y exportación íntegra con sello `SHA-256`.

## Cláusula 5 — Notificación de Incidentes de Ciberseguridad (Ley N° 21.663)
Ante cualquier incidente que comprometa la confidencialidad, integridad o disponibilidad de datos sensibles, IACHI SpA notificará al Cliente y a la autoridad competente (**ANCI / CSIRT Nacional**) dentro del plazo legal de **3 horas** para el reporte preliminar y **72 horas** para el informe definitivo.

## Cláusula 6 — Devolución y Portabilidad al Término del Servicio
Al término de la relación contractual, IACHI SpA entregará al Cliente la totalidad de sus fichas clínicas y registros en formato interoperable **HL7 FHIR R4 (JSON)** y respaldo cifrado, manteniendo únicamente las copias exigidas por ley de custodia clínica (D.S. 41).
