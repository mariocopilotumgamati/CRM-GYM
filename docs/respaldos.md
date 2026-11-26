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

## Rutina recomendada

Haz una copia al cerrar cada jornada y antes de actualizar esquema. Mantén, por ejemplo, 7 copias diarias y 4 semanales en una segunda ubicación protegida. Verifica una restauración periódicamente. No hay programación automática, cifrado, subida remota ni eliminación por antigüedad implementados; el operador controla estas tareas.

`npm.cmd run test:integration` hace respaldo y restauración en un clúster temporal; compara contenido de tablas operativas, incluidas evidencias, y comprueba que no se recuperen sesiones ni se sobrescriba una base existente. No usa la base operativa para esas pruebas.
