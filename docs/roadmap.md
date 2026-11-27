# Roadmap

## Checklist de pendientes (orden de ejecución)

La solicitud actual prioriza únicamente el paso 6; congelación y foto siguen pendientes. Este orden sustituye la prioridad anterior de iniciar por passkeys; las fases se conservan como historial. Marcar cada pendiente solo al completarlo y verificarlo; registrar los resultados reales en [[pruebas]] y cerrar cada bloque con un resumen breve.

- [ ] 1. Congelar membresías.
- [ ] 2. Foto privada del cliente.
- [x] 3. Transferencias de ventas de productos (`SalePayment`): comprobante privado, revisión ADMIN, reservas y concurrencia verificadas; migración operativa aplicada con respaldo previo (ver [[pruebas]]).
- [x] 4. Anulaciones/devoluciones mediante operaciones compensatorias auditadas; verificadas, migración operativa aplicada con respaldo previo (ver [[pruebas]]).
- [x] 5. Corrección controlada de cierres (alternativa solicitada a la reapertura): ADMIN, motivo, original intacto, auditoría y reportes verificados; turno permanece cerrado. Migración operativa aplicada con respaldo previo.
- [x] 6 Reportes: clientes atendidos, visitas diarias, cobros/ventas por turno y empleado; filtros empleado/método de pago; paginación y búsqueda; exportaciones eficientes; formularios, móvil, impresión.
- [ ] 7 Contraseña propia (verifica actual, revoca sesiones) y recuperación sin admin.
- [ ] 8 Passkeys: registro, login, revocación; desafío de un solo uso, origen/RP ID, aislamiento por gimnasio, acceso alternativo.
- [ ] 9 WhatsApp Business oficial: credenciales seguras, consentimiento, plantillas, cola persistente, idempotencia, webhooks autenticados, estados reales. Sin envíos reales. Al final lista qué debo aportar.
- [ ] 10 Respaldos programados, retención, cifrado, segunda copia, alertas, restauración verificada, archivos externos; manual breve; lista de pruebas físicas (cámara, lector, impresora).
- [ ] 11 Multi-gimnasio y licencias (vigencia, renovación, suspensión sin borrar datos), aislamiento; luego preparar despliegue (dominio, HTTPS, cookies, logs sin secretos) sin publicar.
- [ ] 12 Fallo de Turbopack: investigar sin cambiar dependencias a ciegas.

## Checklist del alcance ya registrado

Paso 6 verificado el 27 de noviembre de 2026; evidencia en [[pruebas]]. Pasos 7–12 detallados, sin iniciar.
Reglas elegidas: atendidos = clientes únicos con asistencia; cobros confirmados menos reintegros por empleado original y turno real del reintegro; filtros y totales independientes de páginas de 25, CSV completo en lotes de 500. Conexión UTC y negocio Guatemala; historial previo intacto.

Estas casillas conservan el estado documentado previamente; no representan pruebas ejecutadas en esta actualización documental ni el cierre de todos los pendientes de cada fase. Consultar [[pruebas]] para la evidencia histórica.

- [x] Fase 0: diagnóstico y arquitectura documentados; no existía una aplicación previa.
- [x] Fase 1: Next.js, PostgreSQL/Prisma, autenticación, roles, layout y dashboard inicial; gestión ADMIN de empleados y restablecimiento de acceso añadidos/verificados.
- [x] Fase 2: clientes con edición/archivo, planes y solicitudes pendientes; activación/cobros disponibles en fase 4. Foto y congelación pendientes arriba.
- [x] Fase 3: QR descargable/imprimible, rotación/revocación, cámara/USB/manual, asistencia y excepciones auditadas.
- [ ] Fase 3: verificación de hardware físico.
- [x] Fase 4: efectivo, transferencias de membresías pendientes de aprobación, evidencias privadas, aprobación/rechazo ADMIN, recibos y activación transaccional.
- [x] Fase 5: catálogo, ajustes auditados, alertas de stock bajo, POS efectivo y recibos implementados/verificados. Transferencias de productos y devoluciones pendientes arriba.
- [x] Fase 6: turnos individuales, cierre auditado, métricas reales, filtro de fechas y CSV implementados/verificados; entradas/salidas extra con motivo, responsable y permisos ADMIN, corregidas para concurrencia, retiros y cierres bajo el fondo; migración aplicada. Reaperturas pendientes arriba.
- [x] Fase 7: contactos, borradores con consentimiento y declaración manual; respaldo y restauración en base nueva verificados. Sin automatización de envíos ni de respaldos.

## Cierre documental — 26 de noviembre de 2026

- [x] Actualizar reglas permanentes de `AGENTS.md` y convertir el roadmap en checklist; sin cambios de código ni ejecución de pruebas de aplicación.
- [x] Revisar exclusiones de Git y configurar la identidad local autorizada para el commit inicial; sin avanzar pendientes funcionales ni configurar remoto.

Reglas de negocio elegidas: dinero Decimal/GTQ; fechas America/Guatemala; rol y gymId verificados en servidor; transacciones e idempotencia; Payment=membresías y SalePayment=productos, ingresos confirmados contados una vez; correcciones compensatorias auditadas; recibos ≠ FEL; WhatsApp real solo con autorización.

## Bloque solicitado: transferencias de productos — 26 de noviembre de 2026

Implementado el pendiente 3 por solicitud explícita, sin avanzar congelación/foto ni otra fase y sin modificar entradas/salidas de caja. Evidencia de pruebas en [[pruebas]].

Reglas de negocio elegidas: pendiente reserva sin descontar físico; aprobar descuenta y libera una vez; rechazar libera con motivo; sin vencimiento automático ni entrega anticipada; precios históricos fijos, incluso con producto desactivado; ingresos por fecha de aprobación, fuera de turnos de efectivo; comprobante PNG/JPEG privado ≤ 2 MB.

## Bloque solicitado: compensaciones — 27 de noviembre de 2026

Pendiente 4 implementado y verificado; originales y compensaciones inmutables conservados. Migración operativa pendiente. Detalles y comandos en [[pruebas]].

Reglas de negocio elegidas: ADMIN, motivo y reintegro confirmado por método original; anulación total sin parciales previas; devoluciones acumuladas limitadas a importe/unidades cobrados; total cancela membresía y parcial conserva acceso; reposición solo vendible; efectivo en turno ADMIN actual con saldo, cierres previos intactos; ingresos netos por fecha de cada operación.

## Bloque solicitado: corrección controlada de cierres — 27 de noviembre de 2026

Implementada la alternativa de corrección solicitada en el pendiente 5: historial de versiones, auditoría y reporte/CSV de original frente a vigente. Verificado con 6 casos nuevos de servicios y un escenario nuevo de navegador; la suite final completa pasó (ver [[pruebas]]). No se implementó reapertura física ni se avanzó al pendiente 6. Despliegue operativo pendiente de respaldo/migración.

Reglas de negocio elegidas: solo ADMIN del gimnasio corrige contado de un turno cerrado con motivo; esperado y CashShift original intactos; nueva versión inmutable con antes/después, actor y fecha; idempotencia y revisión contra carreras; el turno sigue cerrado; reportes por fecha del cierre original muestran la versión vigente, sin alterar ingresos ni movimientos.
