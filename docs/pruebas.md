# Pruebas

## Preparación del commit inicial (26 de noviembre de 2026)

Identidad de autor configurada solo en este repositorio con el nombre y correo indicados por el usuario; `git var GIT_AUTHOR_IDENT` aprobado. `git check-ignore` confirma las exclusiones de `.env`, respaldos, uploads y generados; revisión del índice sin esas rutas y `git diff --check` sin errores. Sin remotos configurados. No se ejecutaron pruebas de aplicación ni se accedió a bases: este bloque solo revisa Git. La falta de identidad indicada más abajo corresponde al estado histórico anterior.

## Gestión de empleados y despliegue de caja (26 de noviembre de 2026)

Implementados alta, edición, activación/desactivación y restablecimiento de contraseña por ADMIN. Conserva último ADMIN activo, rechaza formularios obsoletos y desactivación con turno abierto, revoca sesiones al editar/restablecer y mantiene historial. El login verifica también el correo tras bloquear la fila. No se modificaron cuentas operativas ni contraseñas durante las pruebas.

Verificación: build de producción con Webpack correcto; TypeScript y ESLint correctos; 16 pruebas unitarias aprobadas (integración omitida en npm test y ejecutada aparte). Runner aislado con E2E_GREP: 12 casos generales PostgreSQL, 4 de empleados y 12 de migración/movimientos de caja aprobados, sin contar contenedores. Prueba Edge de crear, restablecer, desactivar y denegar acceso STAFF aprobada; captura revisada. Los otros escenarios de navegador no se repitieron en este bloque. Se ajustaron la espera del login en arranque frío y el selector del formulario plegado; no se relajaron verificaciones de negocio. Desactivada la captura automática ARIA de formularios de acceso en fallos.

El runner verificó persistencia tras reinicio, respaldo y restauración de contenido de 16 tablas, incluyendo movimientos de caja y las nuevas cuentas aisladas. Clúster detenido y retirado. En mastergym se creó respaldo previo y se aplicó la migración pendiente 20261125000100_cash_balance: db:status confirma las 9 migraciones al día. No se creó una migración para empleados porque reutiliza User.

Prueba manual: reiniciar Next.js, entrar como ADMIN a Empleados y gestionar una cuenta autorizada. STAFF no debe acceder. El último ADMIN no puede desactivarse ni perder el rol. La recuperación es mediante otro ADMIN; aún no hay recuperación por correo ni cambio autónomo de contraseña STAFF. Git continúa sin commit inicial por falta de identidad de autor; no se inventó ni configuró una identidad.


## Corrección de caja y respaldo (25 de noviembre de 2026)

`20261125000100_cash_balance` sustituye `expected >= opening` por `expected >= 0` sin reescribir migraciones aplicadas. Conserva las demás invariantes del cierre y agrega `cash_movement_positive` como `NOT VALID`: preserva movimientos históricos y exige montos positivos en escrituras nuevas. La prueba de migración reproduce primero el fallo original y aplica el archivo nuevo sobre tablas temporales con un movimiento histórico cero.

`addCashMovement` comparte el bloqueo transaccional por gimnasio de cobros y cierres. La idempotencia verifica gimnasio, turno, responsable, tipo, monto Decimal y motivo normalizado. Los retiros no pueden exceder el efectivo disponible; página, validación y cierre reutilizan `expectedCash`.

Verificación dirigida:

- `npm.cmd run db:validate`: correcto.
- `npm.cmd run typecheck` y `npm.cmd run lint`: correctos.
- `npm.cmd run build -- --webpack`: compilación de producción y TypeScript correctos. `npm.cmd run build` con Turbopack falló al conectar su subproceso de CSS, tanto dentro como fuera del sandbox; se conserva como limitación pendiente del entorno de compilación. No se cambiaron configuración ni dependencias.
- `node --conditions=react-server --import tsx --test tests/cash.test.ts`: 3 pruebas aprobadas.
- `npm.cmd run test:integration -- --cash-only`: 12 casos aprobados (14 resultados incluyendo los dos contenedores), sin omisiones. Cubre permisos ADMIN/STAFF y gimnasio, cierres ajenos, idempotencia completa, reintentos, retiros exactos/excesivos, importes inválidos, restricciones SQL y cierres bajo el fondo inicial o en cero. Las carreras encolan las operaciones observando `pg_locks`: retiro antes/después del cierre, doble retiro y misma clave con contenido diferente.
- El saldo incluye `Payment` y `SalePayment` confirmados en efectivo, entradas y salidas; excluye transferencias y cobros fuera del turno. La restauración compara cantidad y hash de contenido de 16 tablas, incluida `CashMovement` con filas. Rechaza restaurar otra vez al mismo destino y verifica que el destino no tenga sesiones. El modo dirigido no crea sesiones: esa comprobación no demuestra por sí sola su exclusión del respaldo.

Las nueve migraciones se aplicaron exclusivamente a un clúster PostgreSQL nuevo; respaldo y restauración se realizaron en `mastergym_test` y `mastergym_restore_test`. El primer intento de conexión fue bloqueado por el sandbox; la ejecución con acceso local permitido aprobó. La repetición final del runner también aprobó; los clústeres temporales se detuvieron y retiraron. No se ejecutaron seed, navegador ni la suite global en este bloque. La base operativa no fue modificada.

Para repetir: ejecutar los comandos dirigidos anteriores. En un entorno de prueba, abrir con Q 10.00, retirar Q 1.00 como ADMIN y cerrar con Q 9.00; un retiro mayor al disponible o posterior al cierre debe rechazarse. Pendiente de despliegue: respaldar la base operativa y aplicar la nueva migración antes de usar estos cambios allí.

## Fase 7: WhatsApp asistido y recuperación (24 de noviembre de 2026)

Build, TypeScript y ESLint correctos; 13 pruebas unitarias aprobadas. Integración PostgreSQL: 12 casos (13 contando contenedor), con consentimiento, aislamiento, propiedad STAFF, idempotencia, número cambiado y estados manuales auditados. Los 11 escenarios Edge aprobaron en ejecución completa; se corrigió una espera de cierre de sesión en la prueba QR que causaba una carrera. El escenario nuevo preparó el borrador, inspeccionó el redirect sin seguirlo y registró una declaración manual. No se enviaron mensajes ni se contactó a WhatsApp durante las pruebas. Captura revisada.

Después del navegador, el runner creó un dump custom y lo restauró en una base NUEVA del clúster temporal. Comparó cantidad y hash de contenido de 16 tablas operativas, incluidas evidencias, pagos, ventas, stock, caja y mensajes. Session quedó vacía y un segundo intento de restaurar al mismo destino fue rechazado. Migraciones, seed repetido y persistencia tras reinicio correctos; clúster detenido y retirado.

En la base operativa: respaldo previo creado, migración 20261124000700_assisted_messages aplicada, db:status actualizado y segundo respaldo posterior creado en backups/. Ambos cuentan con manifiesto SHA-256. No se restauró sobre mastergym ni se modificaron credenciales. Los respaldos no están cifrados; consulta respaldos.md para protección y recuperación.

Pendiente: envío/entrega real mediante WhatsApp oficial, passkeys, programación/cifrado de respaldos y pruebas físicas de cámara/USB/impresora. La configuración de contactos no conecta cuentas externas. Reinicia Next.js para cargar el cliente Prisma actualizado.


## Fase 6: caja y reportes (24 de noviembre de 2026)

Build con TypeScript, ESLint y 12 pruebas unitarias aprobados. Integración PostgreSQL: 11 casos aprobados (12 con contenedor). Caso nuevo verifica apertura idempotente, rechazo de segundo turno, cobros de membresías y productos asociados automáticamente, cierre exclusivo del dueño, motivo obligatorio ante diferencia, cierre repetido con una sola auditoría, saldo cerrado inmutable y efectivo posterior sin turno. El reporte suma Q 21.45 exactamente, excluye pendientes/rechazados, distingue Q 0.30 sin turno y respeta gimnasio/empleado. Fechas inválidas rechazadas y límite Guatemala UTC−06 comprobado.

Navegador: 9 escenarios previos aprobaron en ejecución completa. El nuevo escenario de apertura/cierre con diferencia, permisos de exportación y CSV aprobó en repetición dirigida después de corregir un selector ambiguo de alerta. Captura de Reportes sin ingresos revisada; no se inventan cifras. Persistencia tras reinicio PostgreSQL y seed repetido correctos. Clúster temporal detenido y retirado.

Migración 20261124000600_cash aplicada a mastergym; db:status confirma esquema actualizado. No se crearon turnos ni cobros ficticios operativos. Reiniciar Next.js tras regenerar Prisma. Prueba manual: abrir Caja, cobrar, comparar esperado y contado, cerrar; ADMIN filtra Reportes y descarga CSV.

Alcance: turnos individuales; cobrar sin turno permitido y señalado, sin asociación retroactiva. No hay egresos/retiros, reapertura, conciliación bancaria ni filtros de reporte por empleado/método (sí desglose). Exportaciones de hasta 366 días se procesan en memoria; evaluar paginación/streaming antes de escalar a grandes volúmenes.


## Fase 5: inventario y ventas en efectivo (24 de noviembre de 2026)

Prisma válido; compilación con TypeScript, ESLint y 12 pruebas unitarias correctos. Integración aislada: 10 casos aprobados (11 contando el contenedor), con ajustes idempotentes, stock no negativo, permisos ADMIN, aislamiento, cobro exacto (3 × Q 0.30 = Q 0.90), venta concurrente con un solo descuento y rechazo de versión obsoleta. Se corrigió una relación anidada de Prisma detectada por estas pruebas antes de migrar la base operativa.

Los 9 escenarios Edge aprobaron, incluyendo las regresiones de auth/clientes/QR/pagos y el nuevo recorrido: ADMIN crea producto y entrada de 10 unidades, STAFF vende 2 por Q 10.50, obtiene recibo y quedan 8 incluso tras recargar; STAFF no accede a Inventario. Captura del recibo revisada. Migración/seed repetido y persistencia después de reiniciar PostgreSQL correctos. Clúster temporal detenido y retirado.

Migración 20261124000500_inventory aplicada a mastergym; db:status actualizado. No se crearon productos ni ventas ficticias en la base operativa. Reiniciar Next.js tras regenerar Prisma.

Límites: POS de productos solo en efectivo; transferencias de productos y devoluciones/anulaciones pendientes. Catálogo ADMIN busca hasta 100 resultados, POS carga hasta 500 productos disponibles; historial muestra últimos 50 registros. Costos de compra visibles solo a ADMIN. Caja y reportes aún no incorporados: deberán agregar Payment y SalePayment confirmados.


## Fase 4: pagos y aprobaciones (24 de noviembre de 2026)

Implementados: efectivo confirmado, transferencias pendientes con comprobante privado PNG/JPEG de hasta 2 MB, aprobación/rechazo ADMIN, activación transaccional y recibos internos imprimibles/descargables. Ningún recibo se presenta como factura FEL.

Verificación: build con TypeScript y ESLint correctos; 12 pruebas unitarias aprobadas. Integración en PostgreSQL temporal: 9 casos aprobados (10 contando el contenedor), incluyendo cobros concurrentes sin duplicados, aislamiento por gimnasio, permisos, importes exactos, rechazo, evidencia inválida y aprobación idempotente con una sola auditoría. Transferencias pendientes excluidas del agregado de ingresos confirmados. Migración/seed idempotente y persistencia tras reiniciar PostgreSQL correctos.

Navegador: los 7 escenarios anteriores aprobaron durante la primera ejecución de esta fase. El escenario nuevo de cobro efectivo y transferencia se repitió de forma dirigida y aprobó completo: descarga de recibo, evidencia privada, rechazo sin sesión (401), notificación y aprobación ADMIN, membresía ACTIVE. Se corrigieron el nombre accesible del selector de método y la espera de cierre de sesión en la prueba. Capturas de recibo impreso y pago confirmado revisadas. El runner detuvo y retiró su clúster temporal.

Migración `20261124000400_payments` aplicada a la base operativa `mastergym`; `db:status` confirma esquema actualizado. No se introdujeron pagos de prueba en la base operativa. Reiniciar Next.js si estaba abierto antes de regenerar Prisma.

Prueba manual: crear una solicitud de membresía, abrir Pagos y registrar efectivo recibido o transferencia con evidencia; ADMIN revisa esta última en Notificaciones. Confirmar que solo el pago confirmado activa la membresía y permite descargar el recibo. La aprobación bancaria es manual; no existe conexión automática al banco. Anulaciones/reembolsos, caja e inventario quedan pendientes.


## Fase 3: QR y acceso

12 pruebas unitarias aprobadas; 8 casos de integración PostgreSQL aprobados (9 contando el contenedor); 7 escenarios de navegador Edge aprobados. TypeScript, ESLint y build correctos. Validado: QR decodificable, descarga PNG privada, aislamiento del endpoint, impresión sin controles de UI, cámara con video sintético, error de permiso de cámara, entrada USB simulada como teclado+Enter, liberación de cámara, revocación, concurrencia sin doble asistencia y excepciones ADMIN auditadas.

La integración rechaza membresías pendientes/futuras/vencidas/congeladas y clientes archivados. Prueba el vencimiento inclusivo y los tokens QR únicos, rotados/revocados. Las membresías ACTIVE de prueba existen exclusivamente en el clúster temporal; no se activaron membresías operativas. Capturas de impresión y pantalla móvil revisadas.

Migración `20261123000300_access_qr` aplicada a `mastergym`; esquema actualizado. Pendiente de verificación física: cámara real, lector USB e impresora del gimnasio. No se afirma haber probado esos dispositivos.

## Avance de fase 2

Implementados y verificados: alta/edición/archivo de clientes, advertencia de duplicados, cambios concurrentes, restricción ADMIN de planes/archivo/cancelación, solicitudes pendientes con Decimal exacto, conservación de precio histórico, idempotencia, rechazo de superposiciones y referencias a otro gimnasio. Fechas inclusivas y año bisiesto cubiertos por pruebas unitarias.

Resultados: TypeScript, ESLint y build correctos; 10 pruebas unitarias aprobadas. Integración PostgreSQL: 7 casos aprobados (8 incluyendo el contenedor de suite). Navegador Edge: 6 escenarios aprobados, incluido ADMIN creando un plan y STAFF creando/editando cliente y solicitando membresía. Migración `20261123000200_customers_memberships` aplicada también a `mastergym`; `db:status` confirma esquema actualizado. Los datos de prueba se crearon únicamente en el clúster desechable.

La fase 2 no implementa todavía fotografía opcional de cliente ni congelación. Activación e historial de pagos quedan vinculados a fase 4; QR y asistencia a fase 3.

## Estado de verificación

Verificado el 23 de noviembre de 2026 en Windows, Node.js 26.13.1, PostgreSQL 19 y Microsoft Edge. Inicialmente se verificó con un clúster temporal. Posteriormente se conectó la instalación operativa con el usuario PostgreSQL `postgres` indicado por el usuario: creación de `mastergym`, migración y seed correctos. Se verificaron los hashes de las cuentas ADMIN/STAFF contra sus contraseñas configuradas, sin imprimir secretos.

| Verificación | Comando / método | Resultado |
| --- | --- | --- |
| Esquema Prisma | `npm.cmd run db:validate` | Correcto. |
| TypeScript | `npm.cmd run typecheck` | Correcto, sin errores. |
| Lint | `npm.cmd run lint` | Correcto, sin errores ni advertencias. |
| Pruebas unitarias | `npm.cmd test` | 8 aprobadas; integración omitida en este comando por falta de TEST_DATABASE_URL, ejecutada aparte abajo. |
| Compilación de producción | `npm.cmd run build` | Correcta, sin conexión a base requerida durante el build. |
| Navegación y autenticación | Playwright dentro de `test:integration` | 5 pruebas aprobadas en Edge: permisos, sesiones, CSRF, tenant y navegación móvil. |
| Integración aislada y persistencia | `npm.cmd run test:integration` | 6 casos PostgreSQL aprobados; migración, seed repetido sin cambiar contraseñas y persistencia tras reinicio correctos. Clúster detenido y eliminado. |
| Dependencias | `npm.cmd audit` | 0 vulnerabilidades. |
| Revisión visual | Capturas de login/dashboard en escritorio y móvil | Revisadas; menú móvil oculto/cerrable y tablas desplazables. |
| Sin conexión configurada | Navegador en localhost:3000 sin DATABASE_URL | Login visible; acceso rechazado con mensaje de configuración; health 503. |
| Conexión operativa | `db:setup`, `db:migrate`, `db:seed` y verificación de credenciales | Correcta en localhost:5432/mastergym; ambas cuentas verificadas. |
| Scripts Windows | Analizador sintáctico de PowerShell | Correcto: `configure-local.ps1` y `start-dev.ps1`. |
| Límites de preparación de base | Ejecutar helper sin URL, con host remoto y con otro nombre de base | Correcto: los tres casos se rechazan con código 1 y mensajes sin credenciales. |

## Casos de FASE 1

- Contraseña correcta/incorrecta y validación de longitud; no devolver hashes ni errores de base al cliente.
- Cookies protegidas, vencimiento y revocación de sesión.
- STAFF no obtiene `/api/admin/users` ni la pantalla administrativa.
- ADMIN solo consulta cuentas de su gimnasio. El tenant no se acepta desde parámetros manipulables.
- El dashboard de STAFF solo muestra su actividad y sesiones autorizadas.
- Límite de intentos de acceso y verificación de origen en operaciones de sesión.
- Base no disponible: informar error real; nunca simular un acceso exitoso o un dashboard válido.
- Vista de escritorio y móvil sin botones que simulen módulos pendientes.

Las pruebas de integración deben aislar sus datos y evitar tocar cuentas operativas. La suite aislada usa los binarios PostgreSQL instalados, puertos temporales y credenciales aleatorias en el entorno del proceso; aplica migraciones/seed y verifica el comportamiento contra una aplicación de prueba. `TEST_DATABASE_URL` se reserva para una base desechable cuando una prueba individual la requiera; nunca debe apuntar a una base de producción. Consultar la configuración efectiva de las pruebas antes de ejecutarlas.

Para repetir toda la integración: `npm.cmd run build` y después `npm.cmd run test:integration`. El runner usa `C:\Program Files\PostgreSQL\19\bin`; define `PG_BIN` si tus binarios están en otra carpeta. Edge debe estar instalado; `PLAYWRIGHT_CHANNEL` permite seleccionar otro canal ya instalado. `test:e2e` solo ejecuta el navegador contra un servidor de pruebas previamente configurado; sin sus variables se omite, por lo que se recomienda el runner completo. Capturas y resumen quedan en `test-results/`, ignorado por Git. Los servidores temporales se detienen al terminar.

## Casos reservados para fases posteriores

Clientes editables, QR únicos/revocados, membresías vencidas, transferencias pendientes fuera de ingresos, confirmación idempotente, inventario sin doble descuento y cálculos monetarios exactos se verificarán al implementar sus entidades. No están aprobados ni implementados en FASE 1.

## Revisión manual

Seguir el apartado de verificación en `README.md` con ambas cuentas. Después de cerrar sesión, comprobar que una petición con la cookie antigua ya no obtiene información. Reiniciar el proceso de aplicación para comprobar que PostgreSQL conserva datos; el navegador por sí solo no demuestra persistencia.

## Bloque 1A: Entradas/salidas extra en caja (24 de noviembre de 2026)

Modelo `CashMovement` (INCOME/EXPENSE) con motivo obligatorio ≥ 10 caracteres, responsable y aislamiento por gimnasio. Solo ADMIN puede registrar. Movimientos incluidos en el cálculo de efectivo esperado al cierre (`cashTotals`). UI con formulario select tipo/monto/motivo y tabla de movimientos del turno. Migración `20261124210456_cash_movements`. TypeScript, ESLint y build correctos.
