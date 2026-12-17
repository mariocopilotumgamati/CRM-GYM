# Decisiones técnicas

Fase 3 usa `qrcode` 1.5.4 para PNG en el servidor y `jsqr` 1.4.0, cargado bajo demanda, para leer el video localmente. Referencias: [generación QR](https://github.com/soldair/node-qrcode), [decodificación jsQR](https://github.com/cozmo/jsQR). No se usan servicios externos ni se sube video. La política de permisos habilita cámara solo para el mismo origen. El token QR se guarda como identificador opaco para permitir reimpresión, protegido mediante endpoints autenticados; no sirve para iniciar sesión. Revocación y visitas comparten el bloqueo transaccional por gimnasio usado por clientes y membresías.

| Decisión | Motivo |
| --- | --- |
| Una aplicación en `CRM` | La carpeta no contenía código; se preservan las notas existentes. |
| Next.js App Router + TypeScript estricto | UI y servidor en un monolito modular, verificable y desplegable. |
| Prisma 7.10.1 + adaptador PostgreSQL | Versión estable; se evita Prisma 8 en release candidate. |
| Dependencias fijadas y lockfile | Instalación reproducible con compatibilidad revisada. |
| PostgreSQL desde el inicio | Persistencia real y misma familia de base al migrar a web. |
| `Gym` y filtros de tenant desde FASE 1 | Evitar incorporar aislamiento después de acumular datos. |
| Sesiones opacas persistidas | Revocación y vencimiento comprobados en servidor. |
| Hash scrypt de Node.js | Hash de contraseñas con sal y coste explícito, sin dependencia nativa adicional. |
| Componentes shadcn/ui editables | Reutilización y control visual del tema dark. |
| Sin tablas comerciales prematuras | Mantener fases pequeñas, con reglas y pruebas reales. |
| Sin fuentes o servicios externos obligatorios | La aplicación debe arrancar localmente. |
| Override de `effect` 3.22.5 | Corrige un hallazgo de auditoría en la dependencia transitiva de Prisma; conservarlo mientras el árbol instalado lo requiera. |
| ESLint 9 | Compatible con las dependencias de lint de React usadas por la configuración de Next.js. |

Referencias consultadas: [requisitos de Next.js](https://nextjs.org/docs/app/getting-started/installation), [requisitos de Prisma 7](https://www.prisma.io/docs/orm/v7/reference/system-requirements), [instalación manual de shadcn/ui](https://ui.shadcn.com/docs/installation/manual). Las versiones efectivamente resueltas quedan en `package-lock.json`; la compatibilidad se comprueba también al compilar y ejecutar pruebas.

El perfil de scrypt para contraseñas es `N=32768`, `r=8`, `p=3`, con sal aleatoria, siguiendo el [perfil publicado por OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#scrypt). Cambiar el coste exige medir el tiempo de autenticación y revisar el formato de hashes existentes.

## Respaldo y restauración cifrada

FASE 7 incorpora `pg_dump` en formato custom, retención, cifrado AES-256-GCM y copia secundaria. Las credenciales se obtienen del entorno o un almacén seguro, nunca de argumentos registrados. Cada respaldo se verifica antes de copiar y una restauración solo puede crear una base `mastergym_restore_*` separada.

Los comprobantes privados requerirán respaldo coordinado con sus referencias de base. Ningún comando de restauración debe sobrescribir la base operativa sin una decisión explícita. Esta entrega no instala trabajos automáticos de respaldo.

Relacionados: [[arquitectura]], [[roadmap]], [[pruebas]].

## Mantenimiento y módulos congelados (14/12/2026)

- Permiso ADMIN en servicios: `assertAdmin(ctx, mensaje)` (`src/lib/auth/roles.ts`); las comprobaciones con condición adicional (QR, tarjeta, excepción de acceso) quedan explícitas en su servicio.
- Comprobantes: `evidenceResponse` (`src/lib/evidence-response.ts`) aplica cabeceras privadas, adjunto y error genérico; cada ruta solo decide qué registro puede ver el usuario.
- `todayGuatemala()` usa `Intl` con `America/Guatemala`; `WHATSAPP_CONFIG_JSON` se valida una vez por valor.
- Módulos congelados (compilan, ocultos tras `ENABLE_LEGACY_MODULES`; sin cambios funcionales salvo seguridad): rutinas, clases, portal del socio y promociones (las passkeys se reactivaron el 16/12/2026).

## Concurrencia: pool y espera acotada del candado (14/12/2026)

- Se conserva el candado transaccional por gimnasio en dinero, stock, credenciales y membresías: es la garantía de saldo de caja, reservas y anulaciones. Las 34 llamadas pasan por `lockGym` (`src/lib/tenant-lock.ts`).
- `lockGym` fija `lock_timeout = 4s` solo para esa transacción: si otra operación del mismo gimnasio tarda, la nueva se rechaza con «BUSY» (503) en lugar de retener conexiones hasta agotar el pool. Nada se escribe; reintentar con la misma clave de solicitud no duplica.
- Pool por proceso con `DATABASE_POOL_MAX` (2–30; por omisión 10, o 5 en Vercel).
- Entrada (16/12/2026): `registerAccess` ya no usa `lockGym` sino `lockCheckIn` (clave de solicitud, fila del socio `FOR NO KEY UPDATE`, membresías `FOR SHARE`, mismo `lock_timeout`). Cambios en curso sobre ese socio se esperan; el resto del gimnasio no detiene la puerta. Un cambio futuro que afecte el acceso debe escribir en `Customer` o `Membership` para conservar esa garantía.
- Dinero, stock, caja y el resto de cambios siguen con `lockGym`: es deliberado mientras los saldos y reservas dependan de él.

## Límite de intentos y cabeceras de seguridad (14/12/2026)

- Intentos de acceso y recuperación: contadores por cuenta+IP (5), por IP (30) y techo por cuenta (100) en 15 minutos, en `LoginAttempt` sin migración (solo cambian las claves). La IP solo se toma de un proxy de confianza (`VERCEL=1` o `TRUSTED_IP_HEADER`); sin ella se conserva el límite histórico de 5 por cuenta. Un acceso correcto libera los contadores de la cuenta, no el de la IP.
- CSP por solicitud en `src/proxy.ts`: scripts solo con nonce y `'strict-dynamic'`; estilos con `'unsafe-inline'` porque React, Recharts y Sonner usan atributos `style`; `frame-ancestors 'none'`, `object-src 'none'`, `form-action 'self'`. HSTS de un año solo con `APP_URL` en HTTPS. Todas las páginas pasan a renderizarse por solicitud (ya lo eran salvo `/recuperar`).
- Pendiente: el portal del socio (módulo oculto) sigue con su límite anterior por cuenta. El ingreso con passkey se limita por IP (30 por 15 minutos; sin IP de confianza, 300 en total): sin la clave privada una ceremonia no se puede adivinar, el límite solo evita llenar la tabla de desafíos.

## Integración asistida y recuperación

Click-to-chat sigue [documentación oficial de WhatsApp](https://faq.whatsapp.com/5913398998672934), sin automatización de WhatsApp Web ni peticiones de envío desde el servidor. [pg_restore oficial](https://www.postgresql.org/docs/current/app-pgrestore.html) permite restaurar archivos custom en una transacción; se usa base nueva, sin --clean ni cambio de conexión de la aplicación.
