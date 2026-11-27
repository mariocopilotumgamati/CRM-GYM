# Modelo de datos

## Fase 4: pagos

`Payment` conserva importe Decimal del contrato, método, estado, referencia, UUID de idempotencia, empleado responsable y decisión administrativa con fecha/motivo. Relaciones compuestas garantizan gimnasio en contrato y responsables. Un índice parcial impide dos pagos PENDING/CONFIRMED de la misma membresía, conservando los rechazados para historial. CHECK valida importe, método y decisión.

`PaymentEvidence` guarda PNG/JPEG privado (máximo 2 MB) ligado a pago/gimnasio. Se comprueban MIME y firma binaria; se descarga como adjunto octet-stream con nosniff y sandbox, sin interpretar HTML/SVG. No se confía en nombres de archivo proporcionados. Su existencia no confirma dinero recibido.

## Fase 3: QR y asistencia

`Customer.qrToken` es único, opaco y aleatorio (256 bits); `qrVersion` impide cambios concurrentes de credencial. Se guarda para permitir descargar/imprimir el mismo código, con acceso autenticado y sin cache. No es una contraseña de inicio de sesión. No se envía en URLs ni auditorías; la imagen contiene únicamente el prefijo MG1 y el token.

`Attendance` referencia gimnasio, cliente, empleado y, para ingresos normales, membresía con claves compuestas. Registra origen QR/MANUAL, fecha UTC, UUID de idempotencia y motivo de excepción cuando corresponde. Los índices sirven historial por gimnasio/cliente. CHECK SQL exige motivo para excepciones y membresía para visitas normales. Revocar QR no elimina asistencias históricas.

## Entidades implementadas en FASE 1

| Entidad | Responsabilidad |
| --- | --- |
| `Gym` | Identidad del gimnasio, slug único, nombre, zona horaria, moneda y estado. |
| `User` | Cuenta del gimnasio, correo, nombre, hash de contraseña, rol ADMIN/STAFF y estado. |
| `Session` | Hash único de token opaco, relación con usuario/gimnasio y vencimiento. |
| `AuditLog` | Acción, responsable, entidad y fecha de eventos relevantes. |
| `LoginAttempt` | Ventana persistente de intentos de autenticación por gimnasio/correo. |

El correo identifica una cuenta dentro de su gimnasio, no globalmente. Las relaciones de usuario/sesión/auditoría conservan `gymId`; las claves compuestas impiden relacionar inadvertidamente recursos de gimnasios distintos. Los índices sirven las búsquedas por tenant, vencimiento y fecha. La fuente exacta es `prisma/schema.prisma` y sus migraciones.

`ADMIN` y `STAFF` son los únicos roles. No hay credenciales de demostración incluidas en el repositorio. El seed toma las contraseñas de variables de entorno y conserva las de cuentas existentes.

## Entidades futuras

FASE 2 incorpora `Customer`, `MembershipPlan` y `Membership` con claves compuestas por gimnasio, precios Decimal(12,2), fechas civiles Date y versionado optimista en clientes/planes. Las membresías conservan precio y nombre del plan contratado. Restricciones SQL impiden precios negativos y duraciones inválidas. FASE 3 añadirá asistencia y credenciales QR; FASE 4, pagos y evidencias; FASE 5, productos, ventas y movimientos; FASE 6, caja y reportes.

No se crean tablas vacías para funcionalidades aún no diseñadas. Cada incorporación deberá especificar claves externas, restricciones, estados y transacciones antes de generar su migración.

Importes futuros: columnas `Decimal` con escala explícita, nunca `Float`; moneda GTQ. Instantes con zona horaria y cálculos de fecha civil consistentes con `America/Guatemala`. Datos financieros históricos no se eliminarán físicamente como operación normal.

Relacionados: [[arquitectura]], [[flujos-negocio]].

## Inventario y ventas

Product pertenece al gimnasio y conserva SKU único por gimnasio, categoría, costo/precio Decimal, existencias físicas, reservedStock, mínimo, disponibilidad y versión. SQL exige 0 ≤ reservedStock ≤ stock. InventoryMovement registra cambios físicos firmados, motivo, empleado, solicitud única y venta opcional con FK compuesta. Sale y SaleItem conservan empleado, fecha y precios/costos históricos. SalePayment guarda el cobro único por venta: CASH/CONFIRMED o TRANSFER con estados PENDING/CONFIRMED/REJECTED, referencia, evidencia privada binaria PNG/JPEG ≤ 2 MB, fecha/autor de decisión (FK compuesta al gimnasio) y motivo de rechazo.

La solicitud TRANSFER incrementa reservedStock sin movimiento físico. La aprobación reduce stock y reservedStock y crea InventoryMovement; el rechazo solo reduce reservedStock. El mismo bloqueo transaccional por gimnasio serializa ventas, reservas, ajustes y decisiones. La clave de solicitud verifica autor, gimnasio, artículos, método, referencia y evidencia al reintentar. Una decisión repetida no modifica inventario ni auditoría; una decisión opuesta posterior se rechaza. No hay borrados ordinarios ni liberación automática. Los respaldos incluyen los bytes de SalePayment.

## Caja

CashShift pertenece a Gym y User mediante claves compuestas. Conserva apertura, fondo, cierre, esperado, contado, diferencia y observación. Índice parcial: un turno abierto por empleado/gimnasio. Payment y SalePayment incluyen cashShiftId nullable. Los cobros anteriores quedan sin turno; no se reescribe historial. Los cierres y cobros usan el mismo bloqueo transaccional de gimnasio.

## Correcciones de cierres

`CashClosingCorrection` pertenece al gimnasio, turno cerrado y ADMIN mediante FK compuestas; conserva requestKey, revisión secuencial, esperado original, contado/diferencia anteriores y nuevos, motivo y fecha con zona horaria. Restricciones SQL: importes no negativos, diferencias exactas, revisión positiva, cambio real, motivo mínimo y clave única por turno/revisión. Trigger impide editar/borrar correcciones. El servicio comparte el bloqueo transaccional por gimnasio; reintentos idénticos son idempotentes y revisiones obsoletas se rechazan. `CashShift` no se modifica ni se reabre. El reporte de cierres filtra closedAt original y proyecta la última corrección; siempre conserva ambos pares de valores y el responsable. La corrección no entra en cashTotals ni en ingresos comerciales. Respaldo incluye la nueva tabla.

## Compensaciones de cobros

`Compensation` enlaza exactamente un Payment o SalePayment con claves compuestas de gimnasio, autor ADMIN, método original, importe Decimal, motivo, referencia bancaria, fecha, requestKey, huella de solicitud y revisión. `CompensationItem` enlaza unidades devueltas con SaleItem y declara si se reponen; InventoryMovement enlaza la compensación que repuso stock. Las dos tablas son inmutables mediante triggers SQL. Los cobros originales mantienen sus importes, confirmaciones y comprobantes.

El bloqueo por gimnasio serializa límites acumulados, revisión, inventario, caja y auditoría. Una anulación es total y exige ausencia de compensaciones anteriores; una devolución admite parcialidades hasta el importe/unidades cobrados. La revisión evita duplicar un formulario obsoleto aunque cambie requestKey; un reintento idéntico conserva el mismo resultado. Efectivo se resta una vez desde Compensation en el turno ADMIN abierto; nunca genera CashMovement adicional ni altera un cierre previo. El reporte incorpora importes negativos por fecha del reintegro, enlaza cobro original en CSV y descuenta unidades devueltas de las ventas netas. Los respaldos incluyen ambas tablas.

## Mensajería asistida

Gym conserva whatsapp/adminWhatsapp y contactVersion para edición concurrente. AssistedMessage guarda destinatario/texto de la preparación, actor, cliente y gimnasio con FK compuestas, requestKey único, fecha y estado PREPARED/MANUAL_REPORTED/CANCELLED. MANUAL_REPORTED es declaración humana, no confirmación del proveedor. La auditoría no copia texto ni teléfono.
