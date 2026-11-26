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

## Respaldo y restauración: estrategia pendiente de implementar

En FASE 7 se automatizará `pg_dump` en formato custom, con retención y copia cifrada fuera de la computadora. Las credenciales se obtendrán del entorno o un almacén seguro, nunca de argumentos registrados. Cada respaldo deberá comprobarse restaurando con `pg_restore` en una base separada antes de considerarlo recuperable. Se documentarán frecuencia, responsable y tiempo objetivo de recuperación.

Los comprobantes privados requerirán respaldo coordinado con sus referencias de base. Ningún comando de restauración debe sobrescribir la base operativa sin una decisión explícita. Esta entrega no instala trabajos automáticos de respaldo.

Relacionados: [[arquitectura]], [[roadmap]], [[pruebas]].

## Integración asistida y recuperación

Click-to-chat sigue [documentación oficial de WhatsApp](https://faq.whatsapp.com/5913398998672934), sin automatización de WhatsApp Web ni peticiones de envío desde el servidor. [pg_restore oficial](https://www.postgresql.org/docs/current/app-pgrestore.html) permite restaurar archivos custom en una transacción; se usa base nueva, sin --clean ni cambio de conexión de la aplicación.
