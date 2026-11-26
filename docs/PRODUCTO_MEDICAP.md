# Medicap: definición del producto y criterios del MVP

Este documento define el producto comercial que se construye a partir del prototipo documentado en `../../INFORME_EV4_ES2_TIHI84_MEDICAPP_FINAL.docx`. El informe original se conserva como evidencia del proyecto de título. Sus casos de uso clínicos (UC-01 a UC-09) son la base funcional; sus métricas de prueba y proyecciones financieras no son promesas comerciales.

## Una plataforma, tres experiencias

| Experiencia | Usuario principal | Resultado esperado |
| --- | --- | --- |
| Sitio público Medicap | Dueño o administrador de clínica | Entiende el servicio, prueba un recorrido guiado y solicita una demostración o conversación comercial. |
| Administración Medicap | Operador de Medicap | Revisa solicitudes, coordina el siguiente contacto, crea la clínica y entrega el primer acceso a su responsable. |
| Software de la clínica | Responsable de clínica, recepción, médico y paciente | Configura la clínica y sus profesionales; luego agenda y atiende pacientes dentro de su propia institución. |

El rol `ADMIN` actual corresponde a privacidad/auditoría del prototipo. No se debe reutilizar para administrar todas las clínicas. El operador global de Medicap y el administrador de cada clínica requieren permisos separados.

## Recorrido de extremo a extremo

1. Una clínica llega al sitio, identifica las capacidades y ve una demostración con datos ficticios.
2. Su representante solicita una demostración o conversación. Medicap registra la solicitud, muestra una confirmación y permite al equipo comercial darle seguimiento.
3. El operador de Medicap contacta a la clínica por el canal acordado, define el alcance del servicio y crea una institución. El alta queda auditada.
4. La persona responsable recibe una invitación de un solo uso, establece sus credenciales y configura los datos de la clínica.
5. La clínica agrega profesionales acreditados y horarios; recepción gestiona citas; médicos atienden; pacientes reservan y consultan su atención.

La videollamada comercial y la teleconsulta clínica son contextos diferentes. El cliente WebRTC actual está ligado al flujo de cita clínica; reutilizarlo para ventas exige una sala comercial independiente, invitados sin cuenta clínica y reglas de acceso propias. El canal comercial (correo, calendario, videollamada o enlace externo) se decide e integra después sin mezclar datos clínicos.

## Criterios de terminado

### Sitio público

- Explica con claridad para quién es Medicap y qué tareas resuelve.
- La demo guiada funciona con datos de prueba, indica sus límites y conduce a una solicitud comercial.
- Una solicitud guarda nombre, clínica, contacto y objetivo de la conversación; evita duplicados y abuso básico.
- El visitante ve confirmación real y puede conocer qué ocurrirá después. Las notificaciones salientes se activan solo cuando existe un canal configurado y se verifica su entrega.

### Administración Medicap

- Tiene autenticación y autorización propias del operador global.
- Muestra solicitudes comerciales y permite registrar su seguimiento y resultado.
- Crea, consulta y desactiva instituciones; genera acceso inicial mediante invitación temporal.
- Cada operación sensible queda auditada; no expone fichas clínicas por defecto.

### Software de la clínica

- El responsable configura nombre, ubicación, modalidad y profesionales de su institución.
- Recepción, médicos y pacientes operan los flujos clínicos existentes, filtrados por institución en servidor.
- Las consultas y mutaciones rechazan recursos de otras instituciones, incluidos IDs manipulados en URL o JSON.
- Una prueba con dos clínicas demuestra que usuarios, médicos, citas y fichas no se cruzan.

## Estado del repositorio al iniciar esta etapa

- El sitio público tiene portada y catálogo de capacidades; aún no tiene solicitud de llamada ni demo guiada.
- Existen login y paneles de paciente, médico, recepción y auditoría, además de WebRTC clínico.
- La migración `003` agrega `institutions` y vínculos parciales. La primera corrección de esta etapa vincula el contexto autenticado a recepción y sus citas; las demás rutas clínicas aún requieren aislamiento. Esto impide llamar al producto multi-clínica terminado.
- El envío de correo comercial, la administración global, las invitaciones y el alta autónoma de clínicas no existen todavía.

## Secuencia de construcción

1. Aislamiento de instituciones y roles propios de operador global y responsable de clínica.
2. Administración de instituciones e invitación inicial.
3. Configuración de clínica y profesionales conectada al backend.
4. Captación comercial, seguimiento de solicitudes y demo guiada; conexión del canal de comunicación elegido.
5. Prueba integral con dos clínicas, un operador, personal clínico y un prospecto; revisión visual y accesible; despliegue controlado.

Cada etapa se desarrolla en una rama hija de `helmut-dev` y se integra solo con evidencia de funcionamiento. No se publican métricas del informe como capacidades productivas sin verificarlas en el entorno de despliegue.

