# Manual breve de operación y entrega

## Clientes y seguridad

En Clientes → ficha, ADMIN congela/reanuda una membresía pagada con motivo y versión. Congelar impide acceso normal; **no extiende fechas ni cambia cobros**. Reanudar una vencida conserva el vencimiento. El historial y los reintentos se conservan. La foto privada PNG/JPEG admite hasta 2 MB; ADMIN/STAFF del gimnasio pueden guardarla/eliminarla. No se publica y su descarga exige sesión.

En **Mi cuenta**, ambos roles cambian su contraseña verificando la actual; todas sus sesiones y códigos anteriores se revocan. Generar códigos requiere la contraseña actual: se muestran una vez, se guardan solo sus hashes y deben conservarse fuera del equipo. **Recuperar acceso con código** permite cambiar contraseña sin ADMIN; una recuperación revoca todos los códigos, sesiones y passkeys. Si no se guardó un código, sigue disponible el restablecimiento ADMIN existente. No hay recuperación por correo configurada ni se promete envío de emails.

Las passkeys se registran en Mi cuenta verificando contraseña actual; se revocan individualmente. El ingreso tiene el botón «Entrar con rostro o huella», sin escribir correo ni gimnasio: la credencial identifica la cuenta y el gimnasio (desafío sin gimnasio, migración `20261216000100`). Cada persona la activa desde su propio teléfono en Mi cuenta; el sistema no guarda rostro ni huella, solo una llave pública. Origen/RP ID derivan de APP_URL, sin confiar en el navegador; desafíos de 5 minutos ligados a cookie HttpOnly y consumidos una sola vez. Se exige verificación de usuario. Cambiar dominio requiere registrar nuevas passkeys. Contraseña y códigos siguen disponibles. Implementación basada en [SimpleWebAuthn](https://simplewebauthn.dev/docs/packages/server); la llave privada permanece en el autenticador.

## WhatsApp oficial y recordatorios programados

El módulo asistido conserva su funcionamiento. **WhatsApp oficial**, exclusivo ADMIN para los mensajes manuales, encola plantillas para clientes activos con consentimiento. QUEUED no significa enviado; SUBMITTED solo confirma aceptación de Meta; SENT/DELIVERED/READ requieren webhook firmado. Consentimiento y número se revisan al encolar y al procesar. Un timeout se conserva UNKNOWN sin reenvío automático para evitar duplicados; revisar en Meta antes de decidir otra solicitud.

Recordatorios de membresía: una sola notificación por membresía, cuando su último día está dentro de la ventana configurada (3 días por defecto). En cada ejecución del worker solo se considera la membresía activa más reciente, con pago confirmado, cliente activo, consentimiento vigente y WhatsApp válido. La cola se crea de manera idempotente y se vuelve a revisar antes del envío; una renovación, vencimiento, baja de consentimiento o cambio de teléfono cancela el trabajo. La plantilla aprobada debe tener exactamente tres parámetros en este orden: nombre, fecha de vencimiento `DD/MM/AAAA`, nombre del plan. La fecha de negocio usa America/Guatemala.

Mantener `WHATSAPP_SEND_ENABLED=false` y `WHATSAPP_AUTOMATIC_REMINDERS_ENABLED=false` hasta tener configuración y autorización. No se han enviado mensajes reales durante esta entrega. `npm.cmd run whatsapp:worker -- slug` genera recordatorios y procesa hasta 20 trabajos por ejecución. Con recordatorios habilitados pero envíos deshabilitados, solo se llena la cola: no contacta a Meta. Los estados desconocidos no se reintentan automáticamente.

La tarea Windows se puede revisar sin instalar:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/schedule-whatsapp.ps1 -Slug master-gym -Time 09:00
```

Solo después de validar la cuenta/plantilla, revisar los trabajos en cola y autorizar expresamente los envíos reales, instalarla añadiendo `-Install`. Ejecuta el worker cada 15 minutos bajo el usuario Windows actual y requiere su sesión iniciada; no se instaló ni activó durante esta entrega. Si `WHATSAPP_SEND_ENABLED=true`, también podrá despachar mensajes manuales ya encolados.

Debes aportar, mediante configuración privada local, **no en el chat**:

- Cuenta Business/WABA, aplicación Meta y número habilitado con Phone Number ID; acceso apropiado del usuario de sistema.
- Token de acceso, App Secret y Verify Token; versión Graph vigente elegida para tu aplicación.
- Plantillas aprobadas, idioma y cantidad de parámetros; consentimiento documentado de cada destinatario.
- Dominio HTTPS público para `/api/webhooks/whatsapp` y suscripción del webhook en Meta.
- Autorización posterior de envío real y destinatarios permitidos para la validación física.

`WHATSAPP_CONFIG_JSON` es un objeto privado indexado por slug del gimnasio. Cada entrada contiene `phoneId`, `token`, `version` y `templates` (lista de `name`, `language`, `parameters`, siendo parameters la cantidad). Para recordatorios, añadir `membershipReminder` con `template`, `language` y `daysBefore` (0–30); su plantilla debe estar también en `templates` con `parameters: 3`. `WHATSAPP_APP_SECRET` y `WHATSAPP_VERIFY_TOKEN` van en el entorno del servidor. No incluirlos en código, capturas, comandos visibles, respaldos de configuración ni logs. Un Phone Number ID debe pertenecer a un solo gimnasio. Las credenciales no se muestran en la UI. El endpoint verifica [HMAC SHA-256 sobre el cuerpo original y el desafío de suscripción](https://whatsapp.github.io/WhatsApp-Nodejs-SDK/api-reference/webhooks/start/).

Las migraciones `20261202000100_access_card`, `20261202000200_member_portal_routines_classes` y `20261202000300_membership_whatsapp_reminders` ya se aplicaron a `mastergym` después de crear y verificar un respaldo local. `npm.cmd run db:status` confirmó el esquema al día y se regeneró Prisma; reinicia Next.js para cargar el cliente actualizado. El respaldo previo es manual y sin cifrar; la clave y segunda copia de `backup:secure` aún no están configuradas. Para cambios futuros, crea y verifica un respaldo antes de `npm.cmd run db:migrate`; no uses seed ni resets sobre la base operativa.

## Bienvenida y reingreso con QR por WhatsApp

Desde el 08/12/2026 se encola al confirmar un pago (efectivo, o transferencia aprobada), no al registrar al cliente: primera membresía pagada = bienvenida; pago tras haber vencido = reingreso; renovación antes de vencer = sin mensaje. Ambos usan el origen `QR_WELCOME` en OfficialMessage, dentro de la transacción del pago, con consentimiento, número y QR. El reingreso requiere `qrReentry` (mismos campos y requisitos que `qrWelcome`, con su propia plantilla). La bienvenida requiere `qrWelcome` en la entrada privada del gimnasio en `WHATSAPP_CONFIG_JSON`, con `template` y `language`; la misma plantilla debe aparecer en `templates` con `header: "IMAGE"` y `parameters: 1`. El cuerpo usa el primer nombre. La plantilla debe estar aprobada en Meta con encabezado de imagen. Sin configuración válida, el pago se conserva y se audita la necesidad de envío manual; no hay recuperación retroactiva, pero «Reenviar QR» (con la plantilla de bienvenida) permite encolar después de configurar.

El worker existente genera el mismo PNG que la descarga privada, lo sube por multipart a `/{Phone-Number-ID}/media` y utiliza el ID recibido en `header.parameters[].image.id` del envío de plantilla. No publica URLs, no guarda PNG ni qrToken en OfficialMessage y no registra cuerpos de error del proveedor. Contratos consultados: [subida de media de Meta](https://whatsappbusiness.com/blog/media-messages-via-app/) y [plantillas con media, colección oficial de Meta](https://www.postman.com/meta/whatsapp-business-platform/request/2qbotrb/send-message-template-media).

`WHATSAPP_SEND_ENABLED=false` detiene subidas y mensajes; con configuración válida se conserva la cola y siempre permanece el flujo manual de descargar PNG y adjuntarlo al borrador. El QR es independiente de `WHATSAPP_AUTOMATIC_REMINDERS_ENABLED`. No activa ni extiende membresías. Anular un cobro no retira un mensaje ya encolado; revisar la cola antes de enviar. En cada intento se revisan gimnasio, consentimiento, número y versión del QR, y se repiten las comprobaciones del cliente después de subir el PNG. Los QR revocados/rotados o destinatarios modificados cancelan el trabajo.

Desde el 14/12/2026 los envíos manuales y recordatorios siguen la misma regla: cada reclamo cuenta un intento, un 429 vuelve a la cola con espera (1 y 2 minutos) hasta el tercer intento, y una plantilla que ya no coincide o con una variable vacía termina FAILED sin contactar al proveedor. Al encolar, cada variable es obligatoria y su número debe coincidir con la plantilla. El webhook ignora estados que no conoce (sent/delivered/read/failed) sin rechazar el resto del lote. El número de WhatsApp de un socio se acepta con 8 dígitos (Guatemala), 502 + 8 dígitos o «+» y código de país; los registros anteriores con otro formato siguen funcionando, pero al editarlos se pide corregir el número.

Máximo tres intentos por trabajo, con espera mínima de 1 y 2 minutos para fallos de subida transitorios o 429; el próximo intento se realiza cuando corra el worker después de esa fecha. El media ID se reutiliza al reintentar un 429 del envío. Un fallo permanente termina FAILED. Un timeout/5xx o resultado no interpretable después de solicitar el envío queda UNKNOWN, igual que SENDING abandonado durante cinco minutos: no se reenvía automáticamente ni se habilita otro trabajo desde la ficha, para evitar duplicados. Revisar en Meta antes de cualquier envío manual; no cambiar estados directamente en la base. SUBMITTED significa aceptación, no entrega.

La ficha muestra estado/intentos y permite «Reenviar QR» a ADMIN/STAFF con cliente activo, consentimiento y QR. requestKey y revisión del último trabajo evitan duplicar formularios repetidos o concurrentes; QUEUED/SENDING/SUBMITTED/UNKNOWN bloquean nuevas solicitudes. Un reenvío después de un estado terminal es una nueva intención explícita y genera otra auditoría. No se ofrecen las plantillas con imagen en el formulario genérico de plantillas de texto.

Antes de desplegar, respaldar y revisar todas las migraciones pendientes; `20261204000300_whatsapp_qr` añade versión de QR, media ID e intentos a OfficialMessage. Se aplicó a `mastergym` el 08/12/2026 (ver [[pruebas]]). Configurar la plantilla en el entorno privado y revisar la cola antes de habilitar envíos y el worker existente (`npm.cmd run whatsapp:worker -- slug`). Esta entrega no activa ni instala tareas y no contacta Meta. Para repetir la verificación sin envíos: `npm.cmd run build` y `npm.cmd run test:integration -- --qr-whatsapp-browser`.

## WhatsApp mediante Zernio

En la entrada privada del gimnasio en `WHATSAPP_CONFIG_JSON`: `provider: "zernio"`, `phoneId` = accountId de la cuenta de WhatsApp en Zernio (24 caracteres hex), `token` = API key, más `templates`, `qrWelcome` y `qrReentry` como arriba. Las plantillas se aprueban en Meta (se pueden crear desde Zernio), con encabezado de imagen y una variable (nombre). Escribe la API key solo en `.env`.

Zernio descarga el QR desde `APP_URL/api/whatsapp/qr/…`: requiere el sistema publicado con HTTPS. El enlace va firmado, vence en una hora, no contiene el qrToken y deja de responder si el socio retira el consentimiento o cambia su QR. Sin HTTPS no se envía nada.

Se usa la API v1 `POST /api/v1/inbox/conversations` ([referencia](https://docs.zernio.com/messages/create-inbox-conversation)); Zernio indica soporte de v1 hasta el 07/03/2027 y habrá que migrar a v2. Pendiente: webhooks de entrega de Zernio; mientras tanto «Aceptado» no confirma entrega y permite reenviar a mano.

## Respaldos cifrados y restauración

1. Elegir una carpeta de otro disco o ruta de red para `BACKUP_SECONDARY_DIR`. Una segunda carpeta del mismo disco sirve para prueba, pero no protege ante pérdida del disco.
2. Crear una clave con `npm.cmd run backup:key -- C:\RutaPrivadaFueraDelProyecto\mastergym.key`. No sobrescribe archivos. Configurar su ruta en `BACKUP_KEY_FILE`; restringir sus permisos Windows al operador y guardar otra copia privada separada de los respaldos. **Perder la clave impide restaurar.**
3. Configurar `BACKUP_RETENTION_DAYS=14` o el período acordado (1–365). Ejecutar `npm.cmd run backup:secure`. Cada paquete usa AES-256-GCM; manifiesto y archivos cifrados, segunda copia comparada por SHA-256. Solo después de copia correcta aplica retención; conserva al menos los tres paquetes completos más recientes en cada ubicación. Paquetes incompletos no se consideran correctos.
4. Instalar programación: `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/schedule-backup.ps1 -Time 23:00 -Install`. Sin `-Install` solo muestra la preparación. Requiere sesión Windows del operador iniciada; revisar el historial y una ejecución manual. No se configura contraseña de Windows ni se eleva privilegios. Configuración alerta cuando faltan respaldos correctos en 26 horas; el proceso devuelve error y registra solo estado/fecha en `backups/status.json`.
5. Restaurar: `npm.cmd run backup:restore -- C:\Respaldo\secure-paquete mastergym_restore_revision`. Solo base **nueva**, jamás mastergym ni una existente. Verifica autenticación GCM y hashes antes de importar. Sesiones, intentos de acceso y desafíos temporales se excluyen. Conserva historial financiero, fotos/evidencias en base y archivos bajo `uploads/`; no incluye `.env` ni la clave.
6. Los archivos externos restaurados quedan separados en `backups/restored/mastergym_restore_revision/uploads`, sin sobrescribir archivos activos. Revisar la base restaurada y los archivos antes de cualquier cambio de conexión. Probar restauración periódicamente y después de cambios relevantes.

`db:backup`/`db:restore` son herramientas manuales históricas **sin cifrado**, usadas también para respaldo previo a migraciones; no confundirlas con `backup:secure`/`backup:restore`. La programación, la clave y la segunda ubicación operativas requieren configuración; no se declaran instaladas por haber probado carpetas temporales. Las alertas son locales: correo/SMS externo no está configurado.

## Gimnasios, licencias y despliegue preparado

Solo existen roles ADMIN y STAFF. Login selecciona el slug; sesiones y datos quedan aislados por gymId. La administración comercial de licencias pertenece al operador local mediante CLI con acceso a PostgreSQL, no a los empleados ni al navegador:

```powershell
npm.cmd run gym:manage -- list
npm.cmd run gym:manage -- create nuevo-slug "Nombre del gimnasio" 2027-12-31
npm.cmd run gym:manage -- renew nuevo-slug 2028-12-31
npm.cmd run gym:manage -- suspend nuevo-slug
npm.cmd run gym:manage -- resume nuevo-slug
```

Para crear, configurar previamente `PROVISION_ADMIN_EMAIL` y `PROVISION_ADMIN_PASSWORD` en el entorno privado; nunca como argumentos. La fecha es el último día permitido en Guatemala, inclusive. Renovar exige ampliar vigencia; reanudar exige vigencia actual. Suspender revoca sesiones y conserva datos. Vencimiento bloquea login y resolución de sesiones. La instalación existente conserva `licenseUntil=NULL` (sin vencimiento impuesto); no se le asigna una licencia ficticia ni se la suspende automáticamente. Todo cambio de licencia genera auditoría. La herramienta no cobra ni acredita un pago de licencia.

`reset-admin <slug> <correo actual> [correo nuevo]` restablece la contraseña del administrador (nueva contraseña en `PROVISION_ADMIN_PASSWORD`, mínimo 12 caracteres), puede cambiar su correo, cierra sus sesiones y deja auditoría `ADMIN_ACCESS_RESET`. `list` solo consulta: identificador, nombre, estado y días restantes. ADMIN ve un aviso cuando la licencia vence en 15 días o menos. El nombre comercial se cambia con `NEXT_PUBLIC_PRODUCT_NAME` y exige volver a compilar; la marca configurada por cada gimnasio, el prefijo del QR y los códigos de cliente no cambian.

Antes de publicar: ejecutar `npm.cmd run deploy:check`, configurar dominio y APP_URL HTTPS, verificar certificado y proxy, mantener PostgreSQL privado, gestionar secretos fuera de Git, probar restauración y revisar licencias. Cookies HttpOnly/SameSite y Secure bajo HTTPS, errores públicos genéricos y encabezados de seguridad existentes. Respaldar antes de `npm.cmd run db:migrate`, después regenerar Prisma y reiniciar. No ejecutar seed con contraseñas inventadas. Esta entrega no publica, no configura DNS ni acredita el TLS externo.

## Pruebas físicas pendientes

- Cámara real: permiso, enfoque, lectura de QR, denegación y liberación al salir.
- Lector USB: teclado/Enter, lectura única y repetición sin doble asistencia.
- Impresora: QR escaneable, recibo y reporte con tamaño/márgenes reales, sin controles de UI.
- Passkeys: dispositivo real, PIN/biometría, revocación y acceso alternativo.
- Disco/red de respaldo: desconexión, aviso de fallo, reconexión, ejecución programada y restauración con la clave guardada fuera del equipo.
- WhatsApp: verificación de webhook y estados reales solo después de credenciales y autorización explícita; las pruebas locales no envían mensajes.

## Turbopack

Se investigó el fallo histórico de conexión del subproceso CSS: el 30 de noviembre de 2026 el build normal con Turbopack completó en este entorno. No se cambió Next/React/Prisma para intentar corregirlo. Esto acredita el build actual, no identifica retrospectivamente la causa del fallo anterior. Si reaparece, conservar versión y error sin secretos; comparar con `npm.cmd run build -- --webpack` y revisar procesos/puertos/permisos antes de cambiar dependencias.
