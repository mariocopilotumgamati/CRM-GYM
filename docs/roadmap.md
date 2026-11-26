# Roadmap

## Checklist de pendientes (orden de ejecución)

El siguiente bloque es congelar membresías. Este orden sustituye la prioridad anterior de iniciar por passkeys; las fases se conservan como historial. Marcar cada pendiente solo al completarlo y verificarlo; registrar los resultados reales en [[pruebas]] y cerrar cada bloque con un resumen breve.

- [ ] 1. Congelar membresías.
- [ ] 2. Foto privada del cliente.
- [ ] 3. Transferencias de ventas de productos (`SalePayment`).
- [ ] 4. Anulaciones/devoluciones mediante operaciones compensatorias auditadas.
- [ ] 5. Reapertura de cierres.
- [ ] 6. Reportes y usabilidad.
- [ ] 7. Contraseña y recuperación (reutilizar la gestión ADMIN existente).
- [ ] 8. Passkeys.
- [ ] 9. WhatsApp oficial; envíos reales solo con autorización explícita.
- [ ] 10. Respaldos/manual (completar sobre las herramientas existentes).
- [ ] 11. Multi-gimnasio y despliegue; licenciamiento pendiente del alcance histórico. No publicar a remoto.

## Checklist del alcance ya registrado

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
