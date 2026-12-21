# Pruebas

Resultados históricos y detalle por entrega: `docs/pruebas.md`. Este archivo fija **qué ejecutar** y **qué no puede fallar**. Estado al 21/12/2026.

## Órdenes reales (`package.json`)

| Orden | Para qué |
| --- | --- |
| `npm.cmd run dev` | Servidor de desarrollo en `localhost` |
| `npm.cmd run lint` | ESLint |
| `npm.cmd run typecheck` | `prisma generate` + `next typegen` + `tsc --noEmit` |
| `npm.cmd run format:check` | Prettier (`ts`, `tsx`, `mjs`) |
| `npm.cmd run db:validate` | Valida el esquema Prisma |
| `npm.cmd test` | Unitarias: `node --test tests/*.test.ts` (55 aprobadas, 1 omitida al 21/12/2026) |
| `npm.cmd run build` | `prisma generate` + `next build` |
| `npm.cmd run test:e2e` | Playwright contra `E2E_BASE_URL` (por defecto `localhost:3000`) |
| `npm.cmd run test:integration` | Runner `tests/run-integration.ts`: clúster PostgreSQL temporal, migraciones, seed y pruebas |
| `npm.cmd run deploy:check` | Revisión de despliegue con variables de producción |

Modos del runner: `-- --simple-ui` (suite de interfaz, 32 pruebas, ~3 min, **requiere `npm.cmd run build` antes**), `--barcode-browser`, `--qr-whatsapp-browser`, `--brand-only`, `--security-only`, `--reports-only`, `--expenses-browser`, `--closings-only`, `--refunds-only`, `--sales-only`, `--cash-only`, etc. (ver el inicio de `tests/run-integration.ts`).

## Reglas

1. Durante el trabajo, ejecutar verificaciones dirigidas al cambio; la suite completa se reserva para cerrar un bloque.
2. Antes de cerrar: `typecheck`, `lint`, `format:check`, `test`, `build` y la suite de interfaz afectada.
3. Las pruebas de integración usan solo una base aislada y retiran lo que crean. Nunca contra `mastergym` ni producción.
4. No declarar aprobado lo no ejecutado: una prueba sin base disponible se informa como **omitida o bloqueada**.
5. No matar el runner con `timeout`: deja clústeres PostgreSQL huérfanos (`test-results/postgres-*`); se detienen con `pg_ctl stop -D <dir>/data -m fast`.
6. Playwright corre con `workers: 1`, sin trazas, video ni capturas automáticas (para no guardar credenciales).
7. Documentar el resultado real en `docs/pruebas.md`.
8. El clúster temporal de integración no demuestra que la base operativa del usuario esté configurada. No ejecutar el seed con contraseñas inventadas: salen de variables de entorno del usuario.

## Los 5 recorridos críticos

| # | Recorrido | Cobertura actual |
| --- | --- | --- |
| 1 | **Login sin slug visible** (error claro, Enter, recuperación, ambos temas; sesión segura; cookies falsas o vencidas rechazadas) | `signin.spec.ts` «acceso: sin identificador visible…», `auth.spec.ts` (sesión, cookies, POST de otro origen) |
| 2 | **Registro de entrada por QR** (descarga, lectura, revocación, excepción de ADMIN, solo efectivo confirmado da acceso) | `auth.spec.ts` «QR download, printing, camera decoding…» y «STAFF enrolls and charges…», `access-live.spec.ts` |
| 3 | **Cobro / POS + Caja** (efectivo, transferencia con aprobación, venta, apertura/cierre, corrección de cierre) | `auth.spec.ts` «cash receipt…», «inventory product entry and cash sale…», «cash opening closing…», «ADMIN corrects a closed cash count…» + `*.integration.ts` de caja y compensaciones |
| 4 | **WhatsApp + QR unificado** («Pago y acceso», sin envío automático) | `whatsapp-qr.spec.ts` (`--qr-whatsapp-browser`), `customers-ui.spec.ts` (envío tras cobro), `whatsapp-qr.integration.ts` |
| 5 | **Cambio de rol y permisos** (STAFF no abre rutas ADMIN; menús por rol; ADMIN gestiona empleados) | `auth.spec.ts` «STAFF cannot open ADMIN routes…» y «ADMIN manages employees…», `simple-ui.spec.ts` (menú por rol), `employees.integration.ts`, `tenant-isolation.integration.ts` |

Además, siempre: `shell-a11y.spec.ts` y `a11y-audit.spec.ts` (accesibilidad y sin desborde lateral en 18 pantallas), `theme.spec.ts` (claro/oscuro) y `rls.integration.ts` (RLS en todas las tablas).

## Dudas abiertas

- No hay CI: nada ejecuta estas pruebas automáticamente al hacer push.
- La suite `--simple-ui` no incluye `auth.spec.ts`; ese archivo corre en el modo completo (aún sin pasada completa registrada tras los últimos rediseños).
- El recorrido 5 cubre bloqueo de rutas y gestión de empleados; no consta una prueba específica de «cambiar el rol de un usuario y ver el efecto inmediato».
- Face ID en dispositivo real y envío real de WhatsApp no se pueden probar de forma automática.
