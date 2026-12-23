# Seguridad

Estado real al 21/12/2026. Reglas detalladas por módulo: `docs/permisos.md` (historial) y `AGENTS.md`.

## Autenticación

- Ingreso con correo y contraseña. **Dos roles únicos:** `ADMIN` (dueño) y `STAFF` (recepción). El gimnasio se identifica con `GYM_SLUG` (entorno); el slug **no se muestra** en el formulario de ingreso.
- Contraseñas con **scrypt** (perfil OWASP 32 MiB); cuentas inexistentes también ejecutan scrypt (hash ficticio) para no filtrar su existencia.
- Sesión: token aleatorio; en base solo su hash SHA-256 (`Session.tokenHash`). Cookie `mastergym_session`: `HttpOnly`, `SameSite=Lax` (portal del socio: `Strict`), `Secure` cuando `APP_URL` es HTTPS, vigencia 8 horas. Cada solicitud verifica sesión vigente, cuenta activa, gimnasio activo y licencia.
- Límite de intentos persistente: 5 por cuenta en 15 min, 30 por IP, techo de 100 por cuenta desde cualquier IP. La IP del cliente viene de Vercel; detrás de un proxy propio solo con `TRUSTED_IP_HEADER`.
- **Rostro / huella (passkeys, WebAuthn):** activas para ambos roles. El registro exige el autenticador del propio dispositivo (`authenticatorAttachment: "platform"`) y la contraseña actual; el ingreso no la pide. No se guarda rostro ni huella, solo la llave pública. Máximo 10 por usuario; revocables en Mi cuenta.
- Recuperación de acceso presencial: código de un solo uso (`RecoveryCode`, solo hash); sin envío de contraseñas por correo.
- Defensa de origen: `assertSameOrigin` en el login y en operaciones sensibles; CSP con nonce por solicitud, `frame-ancestors 'none'`, HSTS en HTTPS (`src/proxy.ts`).
- Sesión vencida: `requireSession` lleva a `/login?volver=<ruta>` y tras ingresar se vuelve ahí. La ruta la fija el proxy (cabecera interna `x-mg-path`, siempre sobrescrita) y `safeReturnPath` solo admite rutas internas del área de trabajo (nunca otros dominios, `//`, `/login`, `/api` ni caracteres de control); se valida de nuevo en el servidor al ingresar.

## Permisos por rol (verificados en el servidor)

La navegación oculta opciones, pero **cada ruta, acción y servicio repite la comprobación** (`requireRole`, `requireApiSession`, `assertAdmin`). El `gymId` sale de la sesión.

| Capacidad | ADMIN | STAFF |
| --- | --- | --- |
| Clientes: ver, crear, editar, solicitar membresía | Sí | Sí |
| Archivar clientes, cancelar solicitudes | Sí | No |
| Planes y precios; productos (crear/editar/ajustar stock) | Sí | No |
| Cobrar membresías y vender (efectivo / transferencia con comprobante) | Sí | Sí (ve solo lo propio) |
| Aprobar o rechazar transferencias | Sí | No |
| Anular / devolver (compensaciones) | Sí | No (consulta las de sus cobros) |
| QR: descargar, imprimir, registrar entrada | Sí | Sí |
| QR: rotar, revocar, reemitir; entrada excepcional con motivo | Sí | No (solo emite el primer QR) |
| Caja: abrir/cerrar su turno | Sí | Sí |
| Caja: historial de todos, corregir contado de un cierre | Sí | No (ve su propio historial) |
| Reportes y exportaciones CSV y Excel | Sí | No |
| Gastos | Sí | No |
| Empleados (crear, editar, desactivar, restablecer) | Sí (siempre debe quedar otro ADMIN activo) | No |
| Ajustes (marca, contactos, licencia, respaldos) | Sí | No |
| WhatsApp asistido: preparar mensajes | Sí (ve los del gimnasio) | Sí (ve los propios) |
| Costos de compra de productos | Sí | No llegan al navegador |

Rutas con `requireRole(["ADMIN"])`: importar clientes, notificaciones, reportes, etiqueta de producto, inventario, empleados, planes, gastos, mensajes oficiales. Rutinas, clases, portal del socio y promociones responden 404 salvo `ENABLE_LEGACY_MODULES="true"`.

## Datos y archivos

- QR: identificador opaco de 256 bits, único y revocable; sin datos personales; no se registra en auditoría. Acceso exige sesión, gimnasio y membresía vigentes.
- Evidencias, fotos y logos: binarios privados con límite de tipo y tamaño (PNG/JPEG en base de datos; WebP se convierte), descarga solo con sesión y `nosniff`. Comprobantes, fotos de socios y QR: `private, no-store`, siempre.
- Excepción de caché solo para imágenes no personales (foto de producto y logo del gimnasio): si `?v=` coincide con la versión vigente (`updatedAt` de la foto, `brandVersion` del logo) responden `private, max-age=31536000, immutable`, de modo que el navegador no las descarga otra vez; con otra versión o sin `v`, `no-store`. Nunca `public`, siempre con sesión y `Vary: Cookie` (`src/lib/image-cache.ts`).
- Dinero: `Decimal`, GTQ, transacciones e idempotencia; correcciones solo por compensaciones auditadas.
- **Página pública (`/g/[slug]`):** apagada por defecto; solo ADMIN la activa. La lectura pública (`getPublicGym`) selecciona campos explícitos del gimnasio y planes activos con su precio; nunca socios, pagos, empleados, contactos internos ni el logo privado. El slug se valida con `^[a-z0-9-]{1,80}$`, el enlace del mapa debe ser `https` sin credenciales y los textos se normalizan sin caracteres de control. Cubierto por `tests/e2e/public-page.spec.ts` y `tests/public-page.test.ts`.
- Errores: respuestas públicas genéricas (`publicError`); nunca se devuelven mensajes de base de datos, cadenas de conexión ni credenciales. Los errores de datos del usuario (p. ej. un WhatsApp inválido) son `AppError` con qué corregir, no el genérico de conexión.
- CSV exportados: toda celda que empiece por `=`, `+`, `-` o `@` lleva apóstrofo contra inyección de fórmulas, **salvo los importes numéricos puros** (p. ej. `-150.00` de un reintegro), que se conservan como número para que las sumas de la hoja los incluyan (`csvCell`).
- WhatsApp: el formulario y el envío usan la misma regla: 8 dígitos (Guatemala, se antepone 502), `502` + 8 dígitos, o `+` con 9 a 15 dígitos; con `+` nunca se antepone 502.
- Base: RLS activa en todas las tablas; la app usa el rol de base de datos, no la API de Supabase.

## Secretos y variables de entorno

`.env` queda fuera de Git; `.env.example` solo trae marcadores. Variables: `DATABASE_URL`, `DATABASE_POOL_MAX`, `APP_URL`, `GYM_SLUG`, `GYM_NAME`, `SEED_*`, `TEST_DATABASE_URL`, `BACKUP_KEY_FILE`, `BACKUP_SECONDARY_DIR`, `BACKUP_RETENTION_DAYS`, `WHATSAPP_*`, `PROVISION_ADMIN_*`, `ENABLE_LEGACY_MODULES`, `TRUSTED_IP_HEADER`. En producción se definen en el panel de Vercel. Nunca escribir credenciales en código, docs, commits, argumentos ni logs; no imprimir `.env` ni errores completos de conexión.

## Checklist antes de producción

- [ ] `APP_URL` en HTTPS; certificado emitido; HSTS activo.
- [ ] `npm.cmd run deploy:check` con las variables de producción.
- [ ] Migraciones aplicadas con conexión directa (no en el build) y respaldo previo.
- [ ] RLS activa en todas las tablas; Data API de Supabase desactivada.
- [ ] Contraseñas del seed definidas por el dueño; sin cuentas de demostración.
- [ ] `WHATSAPP_SEND_ENABLED` y recordatorios automáticos en `false` salvo autorización.
- [ ] `ENABLE_LEGACY_MODULES` no definido o `false`.
- [ ] Respaldo cifrado probado con una restauración en base nueva `mastergym_restore_*`.
- [ ] `npm.cmd audit` sin vulnerabilidades altas; suite completa en verde.
- [ ] Confirmar que nunca se sube `.env`, `backups/` ni `test-results/`.

## Dudas abiertas

- Cookie `SameSite=Lax` en el login frente a `Strict` en el portal: no consta si la diferencia es deliberada.
- No hay cierre automático de sesiones por inactividad (solo vigencia de 8 h).
- Sin autenticación de dos factores más allá de las passkeys.
- Falta registro de qué rutas `/api` exigen ADMIN en un solo lugar (ver `docs/API.md` pendiente).
- Retención de `AuditLog` y `LoginAttempt` sin definir.
