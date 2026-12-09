# Estado del proyecto — MASTER GYM

Auditoría estática: 3 de diciembre de 2026. Incluye cambios locales y archivos sin seguimiento existentes; no equivale al último commit ni certifica producción.
HECHO = flujo implementado según código inspeccionado; PARCIAL = alcance incompleto o activación externa pendiente; FALTA = sin implementación encontrada. La auditoría inicial no ejecutó app, pruebas ni consultas a bases; el refuerzo de aislamiento posterior registra abajo sus verificaciones dirigidas en base temporal.

## 1. Stack y versiones declaradas en package.json

Aplicación `master-gym-crm` 0.1.0; Node.js >=24.0.0; Next.js 16.4.6 (App Router); React/React DOM 19.3.1; TypeScript 5.9.3 estricto.
Prisma CLI/Client/adapter-pg 7.10.1; PostgreSQL (versión del servidor no fijada en package.json); pg ^8.16.3; Zod 4.6.7.
Tailwind CSS/PostCSS 4.3.5; componentes shadcn/ui editables y Radix Slot ^1.2.3; lucide-react 1.78.0; Recharts 3.11.0.
QR: qrcode 1.5.4, jsqr 1.4.0; passkeys: @simplewebauthn/browser 14.0.0 y server 14.1.0; dotenv ^17.2.3.
Pruebas: node:test + tsx ^4.21.0, Playwright ^1.58.2; ESLint ^9.39.2. Versiones declaradas, no instalación comprobada; lockfile presente.

## 2. Carpetas reales, hasta dos niveles

```text
CRM/
├── .obsidian/
├── .vscode/
├── backups/
├── docs/
├── prisma/
│   └── migrations/
├── scripts/
├── src/
│   ├── app/
│   ├── components/
│   ├── generated/
│   ├── lib/
│   └── services/
├── test-results/
│   ├── browser/
│   └── step6-baseline/
└── tests/
    └── e2e/
```

## 3. Prisma: 37 modelos (prisma/schema.prisma)

Campos seleccionados y relaciones principales; las relaciones internas suelen usar claves compuestas con gymId. Se indican excepciones explícitamente.
- Gym — gymId: NO (raíz id); slug único, name, primaryColor opcional, brandVersion, timezone, currency, isActive, licenseUntil; logo, usuarios, sesiones, clientes, planes, membresías, pagos, ventas, caja, auditoría, portal, rutinas y clases.
- GymLogo — gymId: SÍ (PK/FK a Gym); bytes, mimeType, updatedAt; logo privado de hasta 512 KB.
- User — gymId: SÍ; id, email, passwordHash, role, isActive; Gym, Session, AuditLog, cobros/decisiones, ventas, asistencias, caja, mensajes, passkeys, recuperación, rutinas y clases.
- Session — gymId: SÍ; id, userId, tokenHash único, expiresAt; Gym y User.
- AuditLog — gymId: SÍ; id, actorId?, action, entity, entityId?, metadata, createdAt; Gym y User opcional.
- LoginAttempt — gymId: NO; key hash como PK, attempts, windowStartedAt; sin relaciones, limitador de intentos.
- Customer — gymId: SÍ; id, code, nombres, phone, whatsapp, communicationConsent, qrToken único, cardTokenHash único, version, isActive; Gym, membresías, asistencias, foto, mensajes, portal, rutinas y reservas.
- MembershipPlan — gymId: SÍ; id, name, durationDays, price Decimal, isActive, version; Gym y Membership.
- Membership — gymId: SÍ; id, customerId, planId, planName, startDate, endDate, appliedPrice Decimal, status, requestKey, stateVersion; Gym, Customer, MembershipPlan, Attendance, Payment, eventos y recordatorios.
- Payment — gymId: SÍ; id, membershipId, amount Decimal, method, status, requestKey, recordedById, decidedById?, cashShiftId?; Gym, Membership, User, CashShift, evidencia y compensaciones.
- PaymentEvidence — gymId: SÍ; id, paymentId único, mimeType, bytes; Payment.
- Attendance — gymId: SÍ; id, customerId, membershipId?, actorId, requestKey, source, isException, reason?, createdAt; Gym, Customer, Membership y User.
- Product — gymId: SÍ; id, sku, barcode opcional único por gimnasio, name, category, cost/price Decimal, stock, reservedStock, minimumStock, isActive, version; Gym, InventoryMovement y SaleItem.
- Sale — gymId: SÍ; id, actorId, requestKey, total Decimal, createdAt; Gym, User, InventoryMovement, SaleItem y SalePayment.
- SaleItem — gymId: SÍ; id, saleId, productId, name, quantity, price/cost Decimal; Sale, Product y CompensationItem.
- SalePayment — gymId: SÍ; id, saleId único, amount Decimal, method, status, reference?, evidenceBytes?, decidedById?, cashShiftId?; Sale, User, CashShift y Compensation.
- InventoryMovement — gymId: SÍ; id, productId, actorId, requestKey, delta, reason, saleId?, compensationId?; Product, User, Sale y Compensation.
- CashShift — gymId: SÍ; id, actorId, requestKey, opening/expected/counted/difference Decimal, openedAt, closedAt?; Gym, User, pagos, movimientos, compensaciones y correcciones.
- CashMovement — gymId: SÍ; id, cashShiftId, actorId, requestKey, type, amount Decimal, reason; Gym, CashShift y User.
- AssistedMessage — gymId: SÍ; id, customerId, actorId, requestKey, phone, body, status, reportedAt?; Gym, Customer y User.
- Compensation — gymId: SÍ; id, actorId, paymentId?/salePaymentId?, cashShiftId?, kind, amount Decimal, method, reason, requestKey, fingerprint, revision; Gym, User, cobros, turno, ítems y movimientos.
- CompensationItem — gymId: SÍ; id, compensationId, saleItemId, quantity, restock; Compensation y SaleItem.
- CashClosingCorrection — gymId: SÍ; id, cashShiftId, actorId, requestKey, revision, expected, previousCounted, previousDifference, counted, difference, reason; Gym, CashShift y User.
- MembershipStateEvent — gymId: SÍ; id, membershipId, actorId, requestKey, revision, operation, reason; Membership y User.
- CustomerPhoto — gymId: SÍ; id, customerId único, bytes, mimeType, updatedAt; Customer.
- RecoveryCode — gymId: SÍ; id, userId, tokenHash único; User.
- Passkey — gymId: SÍ; id, userId, name, publicKey, counter; User.
- PasskeyChallenge — gymId: SÍ; id, userId?, sessionId?, challenge, kind, expiresAt; Gym; userId/sessionId son campos sin relación Prisma.
- OfficialMessage — gymId: SÍ; id, actorId?, customerId, membershipId?, requestKey, source, reminderDate?, scheduleKey único, phoneId, template, parameters, status, providerId único; User, Customer y Membership.
- WhatsAppReceipt — gymId: NO; id hash como PK, phoneId, providerId, status, occurredAt; sin relación Prisma, reconciliación por identificadores del proveedor.
- MemberPortalAccount — gymId: SÍ; id, customerId, passwordHash, version, isActive, mustChangePassword; Gym, Customer y MemberPortalSession.
- MemberPortalSession — gymId: SÍ; id, accountId, accountVersion, tokenHash único, expiresAt; MemberPortalAccount.
- TrainingRoutine — gymId: SÍ; id, customerId, createdById, requestKey, requestFingerprint, name, notes, isActive; Gym, Customer, User, RoutineExercise y RoutineProgress.
- RoutineExercise — gymId: SÍ; id, routineId, dayOfWeek, position, name, sets, reps, restSeconds, instructions; TrainingRoutine y RoutineProgress.
- RoutineProgress — gymId: SÍ; id, customerId, routineId, exerciseId, requestKey, requestFingerprint, performedAt, setsCompleted, repsCompleted, weightKg Decimal?; Gym, Customer, TrainingRoutine y RoutineExercise.
- GroupClass — gymId: SÍ; id, createdById, requestKey, requestFingerprint, name, coachName, startsAt, endsAt, capacity, isActive; Gym, User y ClassReservation.
- ClassReservation — gymId: SÍ; id, classId, customerId, requestKey, status, bookedAt, cancelledAt?, checkedInAt?, checkedInById?; Gym, GroupClass, Customer y User.

## 4. Autenticación y permisos

Autenticación propia, sin NextAuth/Auth.js: `src/lib/auth/`, scrypt de Node crypto, tokens aleatorios de 256 bits con SHA-256 persistido; sesión de personal de 8 horas. Cookie HttpOnly, SameSite=Lax y Secure si HTTPS; `src/app/login/actions.ts`.
Roles exactos: ADMIN y STAFF (recepción); portal del socio separado, sin tercer Role. Passkeys mediante SimpleWebAuthn; recuperación por códigos, no correo externo.
`src/app/(workspace)/layout.tsx` exige requireSession; páginas administrativas usan requireRole o comprueban ADMIN; API usa requireApiSession. Resolver verifica expiración, usuario activo, gimnasio activo y licencia.
Actions verifican sesión y origen (`assertSameOrigin`); servicios aplican Zod y permisos por operación, reciben gymId del contexto autenticado. STAFF opera recepción/cobros; planes, archivo, inventario, aprobaciones, compensaciones y reportes requieren ADMIN; cobros/ventas STAFF se restringen a su autor.
Portal: `src/lib/member-portal-session.ts` y `src/app/socio/`; webhook WhatsApp valida firma HMAC, no sesión de empleado. Navegación filtrada complementa los controles de servidor.

## 5. Estado funcional

Rutas relativas a la raíz; las pantallas del personal están en `src/app/(workspace)/`.
| Función | Estado | Evidencia principal / alcance |
|---|---|---|
| CRUD clientes | HECHO | `src/services/customers.ts`; `/clientes`: alta, lectura, edición y archivo ADMIN, sin borrado físico. |
| QR por cliente | HECHO | `src/services/access.ts`, `src/components/qr-card.tsx`; emisión, descarga, impresión, rotación/revocación. |
| Envío de QR por WhatsApp | PARCIAL (activación externa pendiente) | Código verificado: `src/services/whatsapp-qr.ts` reutiliza OfficialMessage; alta con WhatsApp/consentimiento encola bienvenida con PNG subido a Cloud API y encabezado por media ID, sin URL con qrToken. Ficha con estado y «Reenviar QR» idempotente; máximo tres intentos seguros, UNKNOWN sin reintento, flujo manual conservado. Typecheck/lint/build, nueve casos PostgreSQL con proveedor simulado y un E2E aprobados (04/12/2026). Migración `20261204000300_whatsapp_qr`, plantilla/credenciales, worker y activación real pendientes en entorno operativo; sin llamadas reales a Meta. |
| Planes y suscripciones con días restantes | HECHO | `src/services/customers.ts`, `src/lib/membership-rules.ts`, `/planes`, `/clientes/[id]`; duración por días (1/7/15/30/personalizada), mensual = 30 días, sin cobro recurrente automático. |
| Asistencia por QR/nombre y días restantes | HECHO | `src/components/access-console.tsx`, `src/services/access.ts`; búsqueda/selección por nombre y registro por código, QR/cámara/lector y tarjeta; excepción ADMIN auditada. |
| Productos con código de barras | HECHO | Product.barcode opcional, único por (gymId, barcode), SKU conservado; alta/edición ADMIN, generación Code128 y etiqueta imprimible. `/api/products/lookup` busca barcode/SKU exactos en todo el gimnasio; lector Enter suma al carrito o prepara unidades de ajuste sin guardar automáticamente. Migración 22 aplicada con respaldo; typecheck/lint/build, dos unitarias, diez casos PostgreSQL y E2E dirigido aprobados (04/12/2026). Lector e impresora físicos pendientes. |
| Inventario | HECHO | `src/services/inventory.ts`, `/inventario`; catálogo, ajustes auditados, mínimos, stock físico y reservado. |
| POS de ventas | HECHO | `src/services/inventory.ts`, `/ventas`; efectivo, transferencia pendiente, aprobación ADMIN, reservas y compensaciones. |
| Ofertas y combos | HECHO | `Promotion`/`PromotionItem`, servicio ADMIN, `/promociones`, aplicación STAFF/ADMIN en POS y solicitudes de membresía; precios/descuentos y promoción quedan registrados, con recálculo servidor y descuentos confirmados en `/reportes`. Reglas puras y pruebas unitarias; integración PostgreSQL temporal aprobada. Migración `20261204000100_promotions` aplicada a `mastergym` tras respaldo verificado; Prisma regenerado y esquema al día (04/12/2026). |
| Gastos y pagos | HECHO (código verificado) | `Expense`, `src/services/expenses.ts`, `/gastos` ADMIN: alta/anulación con motivo, requestKey, gymId y AuditLog; filtros y totales por categoría. `/dashboard` y `/reportes`: ingresos confirmados menos reintegros, gastos vigentes y utilidad por fechas, CSV. CashMovement solo afecta caja, no se suma como gasto. Typecheck/lint/build, integración y E2E dirigidos aprobados (04/12/2026). Migración `20261204000200_expenses` aplicada tras respaldo verificado; proveedores/cuentas por pagar fuera de alcance. |
| Dashboard ADMIN con gráficas | HECHO | `/dashboard`, `/reportes`, `src/components/reports-dashboard-chart.tsx`; métricas reales, filtros, ingresos/asistencia, CSV e impresión. |
| Configurar nombre y logo del gym | HECHO | `/configuracion` solo ADMIN edita nombre, primaryColor y logo PNG/JPG/WebP ≤512 KB en PostgreSQL; validación por decodificación, Zod, versión, requestKey y AuditLog. `Brand` recibe la marca del gimnasio de sesión; `/api/gym/logo` privado y aislado. Migración 21 aplicada con respaldo previo; typecheck, lint, build, dos unitarias, cinco casos PostgreSQL y E2E dirigido aprobados (03/12/2026). |
| ADMIN/recepción con permisos separados | HECHO | `src/lib/auth/session.ts`, `src/services/employees.ts` y controles de servicios; solo ADMIN/STAFF. |
| Multigimnasio / licencias | HECHO | `src/lib/license.ts`, `src/lib/auth/resolver.ts`, `scripts/manage-gym.ts`; tenant, vigencia, renovación/suspensión mediante operador CLI, sin portal comercial de licencias. Refuerzo 03/12/2026: updates e idempotencia de inventario/mensajes filtrados por gymId; Zod en archivo de cliente/cancelación de membresía. Typecheck, lint y 23 casos PostgreSQL aprobados (6 nuevos), en base temporal mediante `npm.cmd run test:integration -- --tenant-only`. |
| Respaldos | PARCIAL | `scripts/backup-database.ts`, `scripts/secure-backup.ts`, `scripts/schedule-backup.ps1`; respaldo/restauración y cifrado implementados; clave, segunda copia y programación operativa pendientes según `docs/pruebas.md`. |
| PWA | FALTA | Sin manifest, service worker ni integración PWA encontrada; diseño responsive no equivale a PWA. |

## 6. Variables de entorno (solo nombres)

`DATABASE_URL`, `APP_URL`, `GYM_NAME`, `GYM_SLUG`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_STAFF_EMAIL`, `SEED_STAFF_PASSWORD`, `PROVISION_ADMIN_EMAIL`, `PROVISION_ADMIN_PASSWORD`.
`PG_BIN`, `BACKUP_KEY_FILE`, `BACKUP_RETENTION_DAYS`, `BACKUP_SECONDARY_DIR`, `WHATSAPP_CONFIG_JSON`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_SEND_ENABLED`, `WHATSAPP_AUTOMATIC_REMINDERS_ENABLED`.
`TEST_DATABASE_URL`, `E2E_BASE_URL`, `E2E_GREP`, `PLAYWRIGHT_CHANNEL`, `PLAYWRIGHT_NO_COPY_PROMPT`.

## 7. Deuda técnica y riesgos observados

- Aislamiento corregido (03/12/2026, alcance inventario/mensajes): updates incluyen gymId y búsquedas de idempotencia filtran requestKey + gymId. La unicidad global existente se conserva: una colisión entre gimnasios falla y revierte la transacción, sin devolver registros ajenos. Seis casos nuevos de integración aprobados con dos gimnasios reales; no equivale a una auditoría global de todos los servicios.
- Excepciones globales: Session se resuelve por hash antes de conocer tenant; LoginAttempt y WhatsAppReceipt carecen de gymId por diseño. Recibos dependen de phoneId/providerId y configuración única por gimnasio; preservar esa validación al ampliar WhatsApp.
- Validación corregida (03/12/2026): `archiveCustomer` valida id no vacío y versión entera positiva con Zod; `cancelMembership` valida id no vacío antes de acceder a la base. Se conservan firmas, permisos, tenant y `assertSameOrigin` en actions; entradas inválidas y operaciones ajenas verificadas sin cambios ni auditorías persistidas.
- Mantenibilidad: `src/app/(workspace)/operations.ts` concentra muchas mutaciones y revalida numerosos módulos; varias páginas/servicios comprimidos en líneas largas; lógica de filtros/permisos repetida entre pantallas y servicios dificulta revisión.
- Escala: `/ventas` conserva la lista inicial de 500 productos y 50 ventas; el lector consulta barcode/SKU exactos en servidor sin ese límite e incorpora productos al carrito. La búsqueda textual local sigue limitada al catálogo cargado; `/membresias` y `/mensajes` limitan a 100 sin paginación.
- Protección operativa: QR persistido recuperable en Customer.qrToken, fotos/evidencias en PostgreSQL; backups simples sin cifrar. La alternativa cifrada existe, pero su activación no está acreditada; proteger copias y acceso a base.
- Documentación desfasada: README aún anuncia FASE 4 y pendientes implementados; AGENTS describe backups sin cifrar mientras existe variante cifrada; roadmap conserva notas operativas históricas contradictorias. No se modificaron estos archivos.
- Calidad: `docs/pruebas.md` registra 5/19 fallos en una pasada E2E y repeticiones dirigidas posteriores; no acredita nueva suite global aprobada. Hardware, envíos Meta, DNS/TLS y tareas programadas requieren verificación operativa. No se confirmó un bypass de permisos en la revisión estática, que no sustituye una auditoría exhaustiva.

## 8. Migración, arranque y verificación

Última migración en disco: `prisma/migrations/20261203000200_product_barcode/migration.sql`; agrega barcode nullable y unicidad por gimnasio, sin modificar SKU ni datos existentes. Hay 22 migraciones; la de barcode se aplicó a mastergym el 04/12 después de respaldo SHA-256/catálogo verificado. `db:status` confirmó esquema al día; evidencia en `docs/pruebas.md`.
Primera instalación Windows/PowerShell, PostgreSQL disponible: `npm.cmd ci` → `npm.cmd run setup:local` → `npm.cmd run db:setup` → `npm.cmd run db:migrate` → `npm.cmd run db:generate` → `npm.cmd run db:seed` → `npm.cmd run dev`. Usar credenciales elegidas por el usuario; no sobrescribir .env ni resetear datos.
Arranques posteriores: `npm.cmd run start:app` o `INICIAR-MASTER-GYM.cmd`; producción: `npm.cmd run build` y `npm.cmd start`. Acceso local: http://localhost:3000; HTTPS requerido fuera de loopback.
Comprobaciones disponibles: `npm.cmd run db:validate`, `typecheck`, `lint`, `npm.cmd test`, `build`, `test:e2e`, `test:integration` (los nombres abreviados se ejecutan con `npm.cmd run`). Integración solo en base aislada; respaldar antes de migraciones operativas.
Verificación de esta entrega: revisión documental de fuentes, cobertura de modelos/rutas y límite de líneas; pruebas de aplicación omitidas por alcance documental. AGENTS.md ya existe y se conserva; no se avanzó roadmap ni se marcaron funciones como verificadas en ejecución.
