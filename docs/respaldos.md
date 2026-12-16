# Respaldos y recuperación local

## Crear copia

Desde la carpeta CRM: `npm.cmd run db:backup`. Requiere `.env` con DATABASE_URL local y los binarios PostgreSQL; PG_BIN permite indicar otra carpeta. Por defecto usa PostgreSQL 19 en Windows.

Genera `backups/mastergym-fecha-id.dump` y su `.dump.json` con SHA-256. Copia ambos juntos. El formato custom incluye esquema, migraciones, clientes, pagos, evidencias privadas, QR, inventario, caja y auditoría. Se excluyen los datos de Session y LoginAttempt: una restauración requiere iniciar sesión nuevamente. No incluye código, dependencias, `.env`, roles globales PostgreSQL ni archivos externos futuros.

Los respaldos contienen datos personales y hashes de contraseñas; no están cifrados. Conserva acceso restringido al equipo, usa una unidad cifrada para la segunda copia y no los envíes por chat ni los subas a Git. El manifiesto detecta corrupción accidental, no acredita el origen: restaura solo archivos propios de confianza. Guarda credenciales aparte con protección adecuada.

## Restaurar sin sobrescribir

```powershell
npm.cmd run db:restore -- backups/archivo.dump mastergym_restore_revision
```

El script verifica el manifiesto y crea una base nueva en el mismo servidor local. Rechaza destinos existentes y nombres que no comiencen por `mastergym_restore_`. Requiere permiso CREATE DATABASE. Usa una transacción, sin borrar objetos existentes. Si falla la carga, conserva la base nueva para inspección. La aplicación sigue conectada a su base original.

Comprueba cuentas, clientes, planes, pagos confirmados/pendientes, evidencias, ventas, stock, caja y auditoría antes de adoptar una copia. Compara cantidades e importes con la base original. Solo después de verificar, detén la aplicación, conserva un respaldo reciente, cambia privadamente DATABASE_URL al destino y reinicia. No pruebes cobros ni envíes mensajes reales desde una copia de recuperación. No elimines la base original como parte de la verificación.

## Respaldo programado de la base en la nube

Se ejecuta en tu computadora: lee Supabase, cifra (AES-256-GCM), guarda en `backups/cloud` y copia a una segunda ubicación. Nunca escribe en la nube. No pegues la cadena de conexión ni la clave en chats.

1. Crear la clave, fuera del proyecto, y guardar otra copia aparte (sin ella los respaldos no se pueden abrir):

```powershell
npm.cmd run backup:key -- C:\MasterGym-Privado\mastergym.key
```

2. Crear el archivo privado `.env.backup` (Git y Vercel lo ignoran) con estas líneas:

```powershell
notepad .env.backup
```

```ini
BACKUP_DATABASE_URL="cadena de Supabase > Connect > Session pooler (puerto 5432)"
BACKUP_KEY_FILE="C:\MasterGym-Privado\mastergym.key"
BACKUP_SECONDARY_DIR="carpeta en otro disco o en OneDrive"
BACKUP_RETENTION_DAYS="14"
```

La conexión va cifrada. Para verificar además el servidor, descarga el certificado de Supabase (Database > Settings > SSL) y añade `BACKUP_SSL_ROOT_CERT="ruta al .crt"`.

3. Hacer el primer respaldo y comprobar que responde «Respaldo cifrado y segunda copia verificados»:

```powershell
npm.cmd run backup:cloud
```

4. Programarlo a diario (la sesión de Windows debe estar iniciada; el resultado queda en `backups/cloud/status.json`):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/schedule-backup.ps1 -Cloud -Time 23:00 -Install
```

5. Probar una restauración en una base local nueva (usa el `DATABASE_URL` local de `.env`):

```powershell
npm.cmd run backup:restore -- backups\cloud\NOMBRE-DEL-PAQUETE mastergym_restore_revision
```

El respaldo de la nube contiene solo el esquema de la aplicación (`public`), no los esquemas propios de Supabase.

## Rutina recomendada

Haz una copia al cerrar cada jornada y antes de actualizar esquema. Mantén, por ejemplo, 7 copias diarias y 4 semanales en una segunda ubicación protegida. Verifica una restauración periódicamente. `db:backup` es manual y sin cifrar; la versión cifrada, programable y con retención es `backup:secure` (local) o `backup:cloud` (nube).

`npm.cmd run test:integration` hace respaldo y restauración en un clúster temporal; compara contenido de tablas operativas, incluidas evidencias, y comprueba que no se recuperen sesiones ni se sobrescriba una base existente. No usa la base operativa para esas pruebas.
