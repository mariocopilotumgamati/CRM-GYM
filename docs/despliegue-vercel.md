# Publicación en Vercel (preparada, no ejecutada)

Estado: **guía del 11/12/2026. Nada se ha publicado.** Necesita autorización explícita antes de subir código o datos.

## Qué encaja y qué no

- Next.js corre en Vercel sin cambios de arquitectura. Evidencias, fotos y PNG de productos viven en PostgreSQL, no en disco; no hay escritura local en la aplicación.
- **PostgreSQL no va en Vercel.** Base elegida: **Supabase** (11/12/2026), en la región más cercana a la de Vercel. Solo se usa como PostgreSQL; el sistema no usa su API ni su autenticación.
- Migraciones: `npm.cmd run db:migrate` con una conexión que no sea el pooler de transacciones (la directa, o el pooler en modo sesión si tu red no tiene IPv6), desde el equipo del operador, nunca en el build. Respaldar antes.
- La app en Vercel usa el pooler de transacciones (puerto 6543) en `DATABASE_URL`, con SSL; cada instancia abre hasta 5 conexiones (`src/lib/db.ts`; ajustable con `DATABASE_POOL_MAX`, 2–30). El candado del gimnasio y su `lock_timeout` son locales a la transacción, compatibles con el pooler en modo transacción. **Por verificar antes de usar datos reales:** que el adaptador de Prisma funcione en ese modo (sin sentencias preparadas con nombre); si falla, usar el pooler en modo sesión.
- **Seguridad de Supabase:** las tablas del esquema público quedan expuestas por su API con la clave pública si no se protege. La migración `20261211000100_enable_rls` activa RLS en todas las tablas y retira permisos a `anon` y `authenticated`; una prueba falla si una migración futura deja una tabla sin RLS. Estado 11/12/2026: aplicada a Supabase (28 migraciones, RLS activa en las 42 tablas). La migración `20261211000200_harden_functions` cierra los avisos restantes del asesor de seguridad; aplicada (verificado el 16/12/2026: quedan solo avisos informativos «RLS sin políticas», que es lo esperado). En la base local se aplicó por error la migración al ejecutar `db:migrate` sin `DATABASE_URL` definida. Además, desactivar la Data API del proyecto en el panel antes de cargar datos. La app se conecta con el rol de base de datos, no con esa API.
- Respaldos: Supabase hace copias diarias en planes de pago; además conservar `backup:secure` desde el equipo del operador contra la URL directa.
- Worker de WhatsApp y respaldos son scripts locales: en Vercel no corren solos. Opciones: Vercel Cron hacia una ruta protegida (por construir, con autorización) y respaldos automáticos de la base gestionada más `backup:secure` desde el equipo del operador. Mientras no se configure, los envíos siguen deshabilitados.
- El plan gratuito de Vercel es solo para uso no comercial; para vender se necesita un plan de pago (verificar condiciones vigentes).

## Variables de entorno (valores en el panel de Vercel, nunca en Git)

`DATABASE_URL`, `APP_URL` (https del dominio), `NEXT_PUBLIC_PRODUCT_NAME`, `WHATSAPP_SEND_ENABLED=false`, `WHATSAPP_AUTOMATIC_REMINDERS_ENABLED=false`, y más adelante `WHATSAPP_CONFIG_JSON`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`. Build: `npm run build`; Node 24.

En Vercel el límite de intentos usa la IP del cliente automáticamente (Vercel reescribe `x-forwarded-for`). Detrás de un proxy propio, definir `TRUSTED_IP_HEADER` con la cabecera que ese proxy fija (se toma su último valor); nunca activarla sin proxy, porque el navegador podría inventar la IP. Con `APP_URL` en HTTPS se envían `Strict-Transport-Security` (un año, sin subdominios) y `upgrade-insecure-requests`; la CSP con nonce se aplica siempre desde `src/proxy.ts`.

## Pasos

1. Elegir nombre comercial y plan de Vercel y de Supabase; crear el proyecto de Supabase (lo hace el propietario).
2. Crear la base; respaldar la local y decidir si se migran datos reales o se empieza vacía.
3. Aplicar migraciones y crear el primer gimnasio con `gym:manage` (credenciales por entorno privado).
4. Importar el proyecto, configurar variables y dominio; esperar el certificado HTTPS.
5. `npm.cmd run deploy:check` con las variables de producción y revisar el primer inicio de sesión.
6. Probar restauración de un respaldo en una base nueva antes de recibir datos reales.

`.vercelignore` excluye respaldos, pruebas, notas y `.env` si se sube con la CLI.
