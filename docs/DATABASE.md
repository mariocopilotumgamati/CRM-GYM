# Base de datos

PostgreSQL con Prisma 7. Fuente exacta: `prisma/schema.prisma` y `prisma/migrations/` (32 migraciones, la última `20261222000100_public_gym_page`). Este archivo resume el modelo; el detalle histórico por fase está en `docs/modelo-datos.md`.

## Modelos (41) y enums (6)

| Dominio | Modelos |
| --- | --- |
| Gimnasio y acceso | `Gym`, `GymLogo`, `User`, `Session`, `AuditLog`, `LoginAttempt`, `RecoveryCode`, `Passkey`, `PasskeyChallenge` |
| Socios | `Customer`, `CustomerPhoto`, `MembershipPlan`, `Membership`, `MembershipStateEvent`, `Attendance` |
| Cobros | `Payment`, `PaymentEvidence`, `Compensation`, `CompensationItem` |
| Ventas e inventario | `Product`, `ProductImage`, `Sale`, `SaleItem`, `SalePayment`, `InventoryMovement`, `Promotion`, `PromotionItem` |
| Caja y gastos | `CashShift`, `CashMovement`, `CashClosingCorrection`, `Expense` |
| Mensajería | `AssistedMessage`, `OfficialMessage`, `WhatsAppReceipt` |
| Congelados (datos conservados) | `MemberPortalAccount`, `MemberPortalSession`, `TrainingRoutine`, `RoutineExercise`, `RoutineProgress`, `GroupClass`, `ClassReservation` |

Enums: `Role` (`ADMIN`, `STAFF`), `MembershipStatus`, `PaymentMethod` (`CASH`, `TRANSFER`), `PaymentStatus` (`PENDING`, `CONFIRMED`, `REJECTED`), `PromotionKind`, `ClassReservationStatus`.

## Convenciones

- Modelos en PascalCase singular; campos en camelCase en inglés; texto de interfaz en español.
- **Tenant:** todo registro lleva `gymId`. Las relaciones internas usan **claves compuestas** `(id, gymId)` para impedir cruces entre gimnasios.
- Importes: `Decimal` con escala explícita, GTQ; nunca `Float`. Fechas civiles `Date`; instantes `Timestamptz(3)`.
- Idempotencia: `requestKey` UUID único en operaciones de dinero, inventario, asistencia y mensajes.
- Concurrencia optimista: `version` entero en `Customer`, `MembershipPlan`, `Product`, etc.
- Historial financiero **inmutable**: se corrige con operaciones compensatorias (`Compensation`, `CashClosingCorrection`), con triggers SQL que impiden editar/borrar; no hay borrado ordinario.
- Restricciones `CHECK` en SQL para estados válidos (decisión de pago, método, motivo de rechazo, stock reservado ≤ físico, etc.).
- **RLS** activada en todas las tablas (`20261211000100_enable_rls`) y funciones endurecidas (`…000200_harden_functions`); una prueba (`rls.integration.ts`) falla si una tabla queda sin RLS. La app usa el rol de base de datos, no la API de Supabase.

## Página pública del gimnasio

`Gym` lleva seis columnas con valor por defecto (migración `20261222000100_public_gym_page`, solo `ADD COLUMN` y un `CHECK`): `publicPageEnabled` (apagada por defecto), `publicDescription` (500), `publicAddress` (200), `publicMapUrl` (300, solo `https://`, con `CHECK`), `publicHours` (400) y `publicVersion` (concurrencia optimista). Son datos públicos por diseño; no contienen nada personal. ADMIN las edita en Ajustes con auditoría `PUBLIC_PAGE_UPDATED` (solo el estado, no los textos).

## Campos sensibles

| Campo | Tratamiento |
| --- | --- |
| `User.passwordHash`, `MemberPortalAccount.passwordHash` | scrypt; nunca se consulta hacia la UI/API |
| `Session.tokenHash`, `RecoveryCode.tokenHash`, portal | solo hash SHA-256 del token aleatorio |
| `Customer.qrToken` | opaco, aleatorio (256 bits), único, revocable; sin datos personales; no va a auditoría ni URLs |
| `Customer.cardTokenHash` | solo el hash de la tarjeta de acceso |
| `Passkey.publicKey` | llave pública WebAuthn; no se guarda rostro ni huella |
| `PaymentEvidence.bytes`, `SalePayment` (comprobante), `CustomerPhoto.bytes`, `GymLogo` | binarios privados (límite de tipo y tamaño), servidos solo con sesión, sin caché |
| Teléfonos y textos de mensajes | no se copian a `AuditLog` |

## Regla de migraciones

1. **Prohibido** crear tablas, columnas, índices o restricciones sin actualizar primero este archivo.
2. Todo cambio de esquema = migración nueva y revisada (`npm.cmd run db:migrate:dev`); jamás reescribir una migración aplicada.
3. Sin resets destructivos sobre datos de usuario. Respaldar antes (`backup:secure`) y probar la restauración solo en bases nuevas `mastergym_restore_*`.
4. Aplicar con `db:migrate` desde el equipo del operador contra la conexión directa; nunca en el build.
5. Toda tabla nueva debe activar RLS y revocar permisos a `anon`/`authenticated`.
6. Las pruebas de integración usan una base aislada (`TEST_DATABASE_URL`) y limpian solo lo que crean.

## Dudas abiertas

- `docs/modelo-datos.md` describe entidades por fase y menciona «entidades futuras» ya implementadas; conviene archivarlo.
- No hay diagrama entidad-relación; se puede generar desde el esquema.
- No consta una política de retención de `LoginAttempt`/`AuditLog`.

## Reglas financieras y de mensajería (trasladadas de `AGENTS.md`, vigentes)

- `SalePayment` contiene cobros de productos; `Payment` contiene cobros de membresías. Caja y reportes suman únicamente los confirmados de ambas fuentes, sin duplicar `Sale.total`, y restan `Compensation` por fecha de reintegro.
- El POS admite efectivo y transferencias con comprobante privado y revisión ADMIN. Las pendientes reservan stock sin descuento físico; aprobar descuenta y libera la reserva una sola vez, rechazar libera sin descuento. No vencen automáticamente ni permiten entrega anticipada.
- Anulaciones y devoluciones: solo ADMIN, ledger inmutable, motivo y confirmación del reintegro por el método original; idempotencia y revisión contra duplicados; importes y unidades acumulados limitados al cobro. Anulación total sin compensaciones previas; devolución parcial de membresía conserva el acceso, la total la cancela. Productos: precio histórico y reposición solo de unidades vendibles recuperadas.
- El efectivo sale del turno ADMIN abierto con saldo suficiente; no se reescribe el cierre original ni se duplica la salida como `CashMovement`.
- Cierres: se corrige solo el contado mediante `CashClosingCorrection` (ADMIN, motivo, revisión e idempotencia). Se conservan `CashShift` y todas las correcciones anteriores; el turno permanece cerrado, esperado y movimientos no cambian. Los reportes de cierres filtran por fecha del cierre original y muestran original y corrección vigente, incluso posterior al período; las correcciones no se suman como ingresos/egresos. La reapertura física no está implementada.
- Mensajería asistida: `PREPARED` no significa enviado; `MANUAL_REPORTED` solo declara un envío manual. No abrir enlaces externos ni enviar mensajes durante pruebas; no enviar WhatsApp reales sin autorización explícita.
- Respaldos: incluyen evidencias, excluyen sesiones, no están cifrados salvo `backup:secure`, y quedan fuera de Git. Restauraciones locales solo en bases nuevas `mastergym_restore_*`; nunca sobrescribir `mastergym`.
