# MASTER GYM CRM

Sistema local de administración de gimnasios. Implementación progresiva hasta **FASE 4**: arquitectura, autenticación, clientes, planes, membresías, QR, asistencia y pagos.

Clientes y planes pueden crearse y editarse. Las membresías se activan al confirmar su pago: efectivo al registrarlo y transferencia tras aprobación ADMIN. Incluye comprobantes privados y recibos internos, inventario, ventas en efectivo o transferencia y caja. Los pendientes se detallan en `docs/roadmap.md`. No se muestran ingresos ficticios.

## Requisitos

- Windows y Node.js 24 LTS o una versión posterior compatible. La máquina inspeccionada dispone de Node.js 26.13.1.
- PostgreSQL local activo en `localhost:5432`; en esta máquina se detectó PostgreSQL 19.
- Usuario PostgreSQL `umg` con contraseña propia y permisos sobre `mastergym`.
- Terminal abierta en la carpeta `CRM`. Se usa `npm.cmd` para evitar restricciones de ejecución de `npm.ps1` en PowerShell.

Versiones fijadas: Next.js 16.4.6, React 19.3.1, Prisma 7.10.1, TypeScript 5.9.3 y Tailwind CSS 4.3.5. El archivo `package-lock.json` fija el árbol instalado. Referencias de compatibilidad: [Next.js](https://nextjs.org/docs/app/getting-started/installation), [Prisma 7](https://www.prisma.io/docs/orm/v7/reference/system-requirements) y [shadcn/ui](https://ui.shadcn.com/docs/installation/manual).

## Primera instalación

```powershell
npm.cmd ci
npm.cmd run setup:local
```

El asistente solicita las contraseñas de forma oculta y crea `.env`; conserva cualquier `.env` existente. La contraseña PostgreSQL debe ser la que ya tiene `umg`; el asistente no cambia usuarios ni contraseñas de PostgreSQL. Las contraseñas de acceso al CRM se eligen aquí y requieren entre 12 y 128 caracteres.

Alternativamente, si todavía no existe `.env`, copia `.env.example` y edítalo localmente. Conserva tu `.env` si ya lo configuraste:

```powershell
Copy-Item -LiteralPath .env.example -Destination .env
notepad.exe .env
```

Completa `DATABASE_URL` con tu contraseña PostgreSQL, codificando sus caracteres especiales para una URL. Define `SEED_ADMIN_EMAIL` y `SEED_ADMIN_PASSWORD`. Para crear el usuario STAFF, completa también `SEED_STAFF_EMAIL` y `SEED_STAFF_PASSWORD`; deja su contraseña vacía si no lo necesitas. No publiques `.env` ni compartas su contenido.

Prepara la base y las cuentas:

```powershell
npm.cmd run db:setup
npm.cmd run db:migrate
npm.cmd run db:generate
npm.cmd run db:seed
npm.cmd run dev
```

Abre **http://localhost:3000**. En el inicio de sesión usa el gimnasio `master-gym`, el correo configurado y la contraseña elegida. Los correos propuestos por `.env.example` son `admin@mastergym.local` y `recepcion@mastergym.local`; no tienen contraseñas predeterminadas.

`db:setup` crea únicamente `mastergym` en un servidor local, y no modifica una base existente. Si `umg` no tiene permiso de creación, un administrador de PostgreSQL debe crear `mastergym` con propietario `umg`; después repite los comandos. No uses `prisma db push` ni resetees la base para instalar una actualización.

El seed conserva las contraseñas de cuentas existentes. Modificar una variable `SEED_*_PASSWORD` y volver a ejecutarlo **no restablece** una contraseña. Después de la creación inicial puedes quitar las contraseñas `SEED_*_PASSWORD` de `.env`; no son necesarias para iniciar sesión ni arrancar la aplicación.

## Arranques siguientes

### QR y control de acceso

Los clientes nuevos reciben un QR al guardarse. Para clientes anteriores, abre su perfil y pulsa **Generar QR**. Desde el perfil puedes descargar el PNG o imprimir la credencial. ADMIN puede rotar/revocar; un código revocado solo puede reemitirlo ADMIN.

En **Control de acceso** puedes escanear con cámara (permiso del navegador), lector USB que envíe Enter o buscar al cliente y usar su código. Una visita requiere cliente activo y membresía ACTIVE vigente, incluyendo su último día. Los escaneos repetidos en 60 segundos no crean otra visita. Sin membresía vigente se rechaza el ingreso; ADMIN puede autorizar una excepción con motivo auditado, sin activar la membresía.

Las solicitudes permanecen pendientes hasta confirmar su cobro en **Pagos**. No cambies estados directamente en la base. Cámara y lector físicos requieren comprobación en tu equipo; las pruebas automáticas usan video sintético y entrada de teclado. Para acceder desde otro dispositivo será necesario configurar HTTPS y el despliegue correspondiente; el servidor actual escucha solo en localhost.

### Cobros y aprobaciones

Abre **Pagos**, selecciona una solicitud y confirma el efectivo recibido o registra la transferencia con referencia y comprobante PNG/JPEG de hasta 2 MB. El importe proviene del contrato, sin recalcular precios históricos. ADMIN revisa pendientes desde **Notificaciones** y confirma dinero recibido en el banco o rechaza con motivo. Los pagos pendientes/rechazados no activan membresías ni generan recibo confirmado. Tras confirmar, se puede imprimir o descargar un recibo de texto; no es factura fiscal FEL. STAFF solo consulta sus propios pagos y evidencias. El perfil del cliente muestra su historial autorizado.

Los comprobantes se guardan privados en PostgreSQL; sus bytes quedan incluidos en un respaldo de base. No se permite borrar pagos ni cambiar una decisión final desde la interfaz. Anulaciones/devoluciones y conciliación de caja se incorporarán con sus flujos auditables, antes del uso comercial completo.

Si PostgreSQL rechaza las credenciales (`28P01` / `P1000`), corrige solo la conexión conservando ADMIN/STAFF con `npm.cmd run setup:local -- -DatabaseOnly`. Usa la contraseña actual del usuario PostgreSQL `umg`; el asistente no crea ese usuario ni cambia su contraseña en PostgreSQL. Comprueba con `npm.cmd run db:setup` antes de continuar con migraciones y seed. Si desconoces esa contraseña, verifica la cuenta con quien instaló PostgreSQL.

Abre `scripts/start-dev.cmd` o ejecuta:

```powershell
.\scripts\start-dev.cmd
```

El script comprueba dependencias, configuración y migraciones antes de iniciar. Mantén su terminal abierta; `Ctrl+C` detiene el servidor. También puedes usar directamente `npm.cmd run dev`.

Para un inicio rápido desde la carpeta:

```powershell
npm.cmd run start:app
```

También puedes hacer doble clic en `INICIAR-MASTER-GYM.cmd`. Comprueba la configuración, inicia el servidor y abre `http://localhost:3000` automáticamente cuando esté listo.

Para probar una compilación de producción local:

```powershell
npm.cmd run build
npm.cmd start
```

Ambos modos escuchan únicamente en `localhost`. `APP_URL` debe coincidir con la dirección que uses en el navegador. No abras el mismo servidor usando indistintamente `localhost` y `127.0.0.1`. Una futura publicación web necesitará HTTPS y su correspondiente `APP_URL`.

## Verificación

```powershell
npm.cmd run db:validate
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run format:check
npm.cmd test
npm.cmd run build
npm.cmd run test:e2e
npm.cmd run test:integration
```

Consulta resultados y requisitos específicos de cada prueba en [docs/pruebas.md](docs/pruebas.md). `test:integration` usa un clúster PostgreSQL temporal y credenciales aleatorias de ejecución; no configura ni valida tu base operativa `mastergym`. Las pruebas que necesitan PostgreSQL no deben considerarse aprobadas si se omiten por falta de conexión.

La conexión operativa local ya se configuró con el usuario PostgreSQL `postgres` identificado por el usuario. Se creó `mastergym`, se aplicó la migración y se ejecutó el seed; las contraseñas de las dos cuentas se verificaron sin mostrarlas. `.env.example` conserva `umg` como usuario de desarrollo propuesto; la instalación actual utiliza el valor privado de `.env`. No vuelvas a ejecutar `setup:local -- -DatabaseOnly` para esta instalación: ese helper configura específicamente `umg`.

Comprobaciones manuales:

1. ADMIN entra al dashboard y a Configuración; las cuentas mostradas pertenecen a su gimnasio.
2. STAFF entra al dashboard, ve únicamente información de su usuario y no puede entrar a `/configuracion` ni consultar `/api/admin/users`.
3. Un acceso sin sesión redirige al formulario. Una contraseña incorrecta devuelve un mensaje genérico.
4. Cerrar sesión impide volver a páginas protegidas con la cookie anterior.
5. Reinicia el proceso de Next.js; las cuentas siguen existiendo en PostgreSQL y las sesiones vigentes siguen almacenadas allí.

`GET /api/health` indica disponibilidad sin mostrar credenciales. Si PostgreSQL no está disponible, responde con estado 503; un servidor web activo no implica que la base esté configurada.

## Documentación y alcance

- [Arquitectura](docs/arquitectura.md), [modelo de datos](docs/modelo-datos.md), [permisos](docs/permisos.md).
- [Flujos](docs/flujos-negocio.md), [decisiones](docs/decisiones-tecnicas.md), [roadmap](docs/roadmap.md), [pruebas](docs/pruebas.md).
- [AGENTS.md](AGENTS.md) conserva las reglas de desarrollo para futuras fases.

Las notas originales de Obsidian se conservan. No hay emisión fiscal en esta entrega. El ingreso con rostro o huella usa las passkeys del dispositivo (no hay reconocimiento facial propio). La moneda es GTQ y la zona horaria es `America/Guatemala`.

## Inventario y punto de venta

ADMIN: abre Inventario, crea producto con SKU/costo/precio/mínimo y registra una entrada positiva con motivo. STAFF: abre Ventas, selecciona cantidades y confirma únicamente el efectivo recibido, o selecciona Transferencia y adjunta referencia y comprobante privado PNG/JPEG de hasta 2 MB. ADMIN revisa en Notificaciones o en el detalle de venta y aprueba tras verificar el banco, o rechaza con motivo de al menos 10 caracteres. STAFF solo consulta sus ventas y comprobantes; ADMIN consulta los de su gimnasio.

Las transferencias pendientes reservan unidades: disponible = stock físico − reservado. No descontar ni entregar físicamente antes de aprobar. Aprobar libera la reserva y descuenta stock en una sola transacción; rechazar solo libera la reserva. No hay vencimiento automático. Ventas y ajustes no pueden consumir unidades reservadas. Precios/costos quedan fijados al registrar la solicitud; desactivar el producto no cancela reservas previas. Reintentos y doble aprobación no duplican descuentos. Solo las confirmadas muestran recibo imprimible (no FEL) e ingresos; la fecha del ingreso por transferencia es su aprobación. Las transferencias no se asocian a turnos de efectivo. Devoluciones/anulaciones disponibles mediante compensaciones auditadas (ver apartado siguiente).

Despliegue de este bloque: respaldar antes de aplicar `20261126000100_sale_transfers` mediante `npm.cmd run db:migrate` y regenerar Prisma/reiniciar la aplicación. La migración agrega reservas, evidencia privada y decisión ADMIN; conserva ventas en efectivo previas. Las evidencias de productos se guardan en `SalePayment` y quedan incluidas en los respaldos existentes. Verificación aislada dirigida: `npm.cmd run test:integration -- --sales-only`.

## Anulaciones y devoluciones de cobros

ADMIN abre el detalle de un pago confirmado o venta y despliega **Registrar anulación o devolución**. Anulación: importe total, sin devoluciones previas; en productos exige recuperar todas las unidades vendibles. Devolución: indicar importe para membresía, o unidades de producto (importe calculado al precio original), y si se reponen al inventario. Nunca devolver más que el saldo/unidades originales. Motivo obligatorio; confirmar el reintegro realmente realizado por el mismo método. Transferencias requieren referencia bancaria. Efectivo exige turno ADMIN abierto y suficiente saldo; registra una salida compensatoria, sin alterar cierres anteriores ni duplicar movimientos extra.

La devolución total cancela la membresía y su acceso; una parcial conserva fechas/acceso. Recibos e importes originales se conservan junto al historial compensatorio y neto actualizado. Reportes muestra cobros brutos, reintegros y neto por fecha real de cada operación. Las correcciones aparecen en el CSV con ID del cobro original. Reintentar no duplica y un formulario obsoleto exige recargar.

Migración `20261126000200_compensations`: pendiente operativa hasta respaldar, ejecutar `npm.cmd run db:migrate`, regenerar Prisma y reiniciar. Pruebas aisladas: `npm.cmd run test:integration -- --refunds-only`.

## Caja y reportes

Cada empleado abre Caja con su fondo inicial antes de cobrar. Los nuevos pagos y ventas en efectivo se asocian automáticamente a su turno abierto. Para cerrar, introduce el efectivo contado y explica cualquier diferencia (mínimo 10 caracteres). El cierre guarda un saldo definitivo; las transferencias no forman parte del efectivo. Cobrar sin turno sigue permitido, pero se muestra como efectivo sin turno y no se asigna retroactivamente. ADMIN consulta los turnos del gimnasio; cada empleado solo cierra los propios.

Reportes (ADMIN) filtra 1–366 días de Guatemala, empleado y método; busca por ID de cobro/turno o nombre del empleado. Muestra clientes únicos atendidos, visitas diarias, ingresos por turno/empleado y productos netos. Movimientos y cierres tienen páginas de 25 filas; los CSV exportan todo el filtro en lotes de 500. «Imprimir» imprime resumen y páginas visibles, con colores legibles y tablas ajustadas. Asistencia aplica fecha/empleado; cierres ignoran método y buscan turno/empleado. La fecha de ingreso de membresía es la confirmación, no la presentación de la transferencia. El dashboard muestra ingresos de hoy/mes y vencimientos próximos; STAFF ve únicamente sus cobros/actividad y el estado compartido de membresías. La conexión de base usa UTC; las fechas de negocio siguen en Guatemala. No se modifica historial previo.

## Corregir un cierre de caja

ADMIN abre Caja → historial de turnos → turno cerrado → **Corregir contado del cierre**. Introduce contado corregido y motivo (mínimo 10 caracteres). Se agrega una versión auditable; se conservan fecha, contado, diferencia y observación originales. El esperado no se edita. No se reabre el turno ni se aceptan movimientos tardíos; el ajuste del contado tampoco mueve dinero. STAFF puede ver las correcciones de sus propios turnos.

Reportes muestra **Cierres del periodo: original y vigente** y ofrece **Descargar cierres CSV**. El período selecciona fecha de cierre original; la versión vigente puede haberse registrado después. Los ingresos comerciales se mantienen independientes. Para probar sin datos operativos: `npm.cmd run test:integration -- --closings-only`. Antes del uso operativo: respaldo, migraciones (incluida `20261127000100_cash_closing_corrections`), regenerar Prisma y reiniciar la aplicación.

## WhatsApp asistido y respaldo local

ADMIN configura números de gimnasio/administrador en Configuración. En la ficha de un cliente activo, registra WhatsApp y consentimiento; prepara el mensaje, revisa el borrador y ábrelo manualmente. El CRM no envía ni acredita entrega/lectura: solo registra preparación, cancelación o declaración manual del empleado. QR y recibos se descargan desde la ficha para adjuntarlos manualmente.

Respaldo: `npm.cmd run db:backup`. Crea un `.dump` y manifiesto SHA-256 en `backups/`. Restauración segura en una base NUEVA: `npm.cmd run db:restore -- backups/archivo.dump mastergym_restore_revision`. Nunca sobrescribe bases existentes ni cambia DATABASE_URL. Ver [procedimiento de recuperación](docs/respaldos.md).

## Empleados

ADMIN puede crear cuentas, editar nombre/correo/rol, activar o desactivar y restablecer contraseñas desde Empleados. La contraseña requiere 12–128 caracteres; se acuerda de forma privada con el empleado. No se envía por correo ni se muestra posteriormente. Toda edición o restablecimiento cierra las sesiones de esa cuenta. Si modificas tu propia cuenta, vuelve a iniciar sesión.

Debe quedar un ADMIN activo y no se permite desactivar empleados con caja abierta. Las cuentas se desactivan, no se eliminan, para conservar operaciones y auditoría. La búsqueda muestra hasta 100 cuentas. Si se pierde acceso a todos los administradores, todavía no hay recuperación autónoma: conserva un segundo ADMIN autorizado.
