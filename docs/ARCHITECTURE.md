# Arquitectura

Monolito modular: una sola aplicación Next.js (App Router) con servicios de negocio y Prisma sobre PostgreSQL. No hay microservicios, Electron ni estado persistente en memoria. Estado real al 21/12/2026.

## Stack

Next.js 16.4.6 · React 19.3.1 · TypeScript estricto · Tailwind 4 · Prisma 7.10.1 (`@prisma/adapter-pg`) · PostgreSQL · Zod 4 · `@simplewebauthn` (rostro/huella) · `qrcode`, `jsqr`, `bwip-js` (QR y código de barras) · `sharp` (imágenes) · `recharts` · `sonner` · `lucide-react`. Pruebas: `node --test`, Playwright y un runner de integración. Producción: Vercel + Supabase (usado solo como PostgreSQL). Local: Windows con PowerShell.

## Mapa de carpetas

| Ruta | Contenido |
| --- | --- |
| `src/app/(workspace)/` | Módulos autenticados: `dashboard`, `acceso`, `ventas`, `clientes`, `cobranza`, `inventario`, `planes`, `membresias`, `pagos`, `caja`, `gastos`, `reportes`, `empleados`, `configuracion`, `cuenta`, `notificaciones`, `mensajes`. Congelados (404 salvo flag): `clases`, `rutinas`, `promociones`. |
| `src/app/(workspace)/operation-handlers/` y `operations.ts` | Mutaciones del formulario genérico (`RecordForm`): una operación = un manejador con validación Zod. |
| `src/app/g/[slug]` | Página pública del gimnasio (sin sesión, solo si ADMIN la publicó). Lee únicamente campos publicados y planes activos vía `getPublicGym` (`src/services/public-page.ts`). Es lo único con `index`; el resto sigue con `noindex`. Incluye JSON-LD, preguntas frecuentes y `/g/[slug]/llms.txt` (`src/lib/public-page-seo.ts`); `src/app/robots.ts` y `sitemap.ts` exponen solo estas páginas. |
| `src/app/login`, `recuperar`, `socio` | Acceso público (login, recuperación con código, portal del socio congelado). |
| `src/app/api/` | Rutas HTTP: `access`, `account`, `admin`, `customers`, `export`, `gym`, `health`, `messages`, `payments`, `products`, `reports`, `sales`, `search`, `webhooks/whatsapp`, `whatsapp`. |
| `src/services/` | Reglas de negocio y consultas (38 archivos). Aquí se verifican roles y gimnasio. |
| `src/lib/` | Utilidades: `auth/` (sesión, roles, tokens), `security/` (contraseñas, CSP, origen, imágenes), reglas puras (`membership-rules`, `time`, `format`…). `db.ts` entrega el cliente Prisma. |
| `src/components/` | UI compartida; `ui/` son los componentes base. |
| `src/proxy.ts` | CSP con nonce por solicitud y HSTS en HTTPS. |
| `src/generated/prisma/` | Salida generada de Prisma. Ignorada por Git; **no editar**. |
| `prisma/` | `schema.prisma`, 31 migraciones, seed. |
| `scripts/` | Instalación/arranque Windows, respaldos, worker de WhatsApp, `gym:manage`, `deploy:check`. |
| `tests/` | Unitarias (`*.test.ts`), integración (`*.integration.ts`) y `e2e/` (Playwright). |
| `docs/` | Documentación: archivos en MAYÚSCULAS = fuente vigente; en minúscula = historial por fases. |

## Flujo de datos

```
UI (Server Components + componentes cliente)
  → Server Actions / operation-handlers / rutas /api
    → requireSession / requireRole  (sesión → gymId y rol)
      → services/*  (reglas, Zod, transacciones, auditoría)
        → Prisma → PostgreSQL
  → WhatsApp asistido: el servicio PREPARA el mensaje; la UI abre wa.me y el humano envía
  → QR: token opaco → imagen PNG (api/customers/[id]/qr) → lectura en Entrada → services/access
```

- Los componentes cliente **nunca** importan `lib/db.ts` ni servicios.
- El `gymId` sale de la sesión verificada, nunca del navegador.
- Dinero con `Decimal` (GTQ); fechas de negocio en `America/Guatemala`; instantes con zona horaria.
- WhatsApp: envío real deshabilitado salvo `WHATSAPP_SEND_ENABLED="true"`; existe transporte y worker (`scripts/whatsapp-worker.ts`) y un webhook, ambos inactivos por defecto.

## Reglas de convivencia

1. Una sola aplicación; no crear otra dentro del repositorio ni cambiar de arquitectura por comodidad.
2. Servicios y componentes de UI no se mezclan: la presentación no contiene reglas de negocio.
3. Reutilizar antes de crear (`rg` en `components/` y `services/`).
4. Módulos congelados controlados por `ENABLE_LEGACY_MODULES`; no añadir `loading.tsx` a rutas con `notFound` o `[id]` (el streaming convierte el 404 en 200; por eso existen los grupos `(lista)`).
5. Cambios de esquema solo con migración nueva y `DATABASE.md` actualizado.
6. Cada operación nueva define permiso, alcance de gimnasio y auditoría antes de quedar accesible.

## Dudas abiertas

- Documentación histórica por fases en `docs/` (`arquitectura.md`, `modelo-datos.md`, `permisos.md`, `pruebas.md`, `roadmap.md`…): sigue vigente como historial; este archivo es la vista actual.
- No existe CI (`.github/` no está) ni `docs/API.md`; las rutas `/api` no están documentadas una por una.
- Worker de WhatsApp y respaldos son scripts locales; en Vercel no corren solos.
- Vercel no migra la base. `npm run build` incluye `scripts/check-migrations.ts`, que en producción de Vercel detiene la publicación si falta una migración; se aplican antes, con respaldo (`npm run db:migrate`).
