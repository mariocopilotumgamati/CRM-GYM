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

Product pertenece al gimnasio y conserva SKU único por gimnasio, categoría, costo/precio Decimal, existencias, mínimo, disponibilidad y versión. InventoryMovement registra cambios firmados, motivo, empleado, solicitud única y venta opcional con FK compuesta. Sale y SaleItem conservan empleado, fecha y precios/costos históricos. SalePayment guarda el cobro CASH/CONFIRMED asociado, único por venta. Todos se crean junto al descuento de existencias en una transacción. No hay borrados ordinarios.

## Caja

CashShift pertenece a Gym y User mediante claves compuestas. Conserva apertura, fondo, cierre, esperado, contado, diferencia y observación. Índice parcial: un turno abierto por empleado/gimnasio. Payment y SalePayment incluyen cashShiftId nullable. Los cobros anteriores quedan sin turno; no se reescribe historial. Los cierres y cobros usan el mismo bloqueo transaccional de gimnasio.

## Mensajería asistida

Gym conserva whatsapp/adminWhatsapp y contactVersion para edición concurrente. AssistedMessage guarda destinatario/texto de la preparación, actor, cliente y gimnasio con FK compuestas, requestKey único, fecha y estado PREPARED/MANUAL_REPORTED/CANCELLED. MANUAL_REPORTED es declaración humana, no confirmación del proveedor. La auditoría no copia texto ni teléfono.
