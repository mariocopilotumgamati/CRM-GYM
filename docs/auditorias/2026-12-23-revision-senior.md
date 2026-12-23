# Revisión senior — MASTER GYM CRM — 23 de diciembre de 2026

Alcance: código en `src/` (31 pantallas, 21 rutas de API, 38 servicios), scripts, pruebas, Vercel (despliegues, variables por nombre, registros) y Supabase (migraciones, avisos de seguridad y rendimiento). Revisión de lectura más arreglos dirigidos; no reescribe módulos.

## Calificación: 7.5 / 10

| Área | Nota | Por qué |
| --- | --- | --- |
| Seguridad y aislamiento por gimnasio | 9 | `gymId` siempre de la sesión. Las 20 rutas de API con datos exigen sesión o firma, y la única ruta sin sesión (QR) valida firma, vigencia y consentimiento. Las consultas de las páginas filtran por gimnasio (revisadas una por una). Hay CSP con nonce, HSTS, X-Frame-Options y RLS en las 42 tablas de Supabase. No hay SQL sin parametrizar. |
| Dinero e inventario | 9 | `Decimal`, transacciones, `requestKey` único por operación, compensaciones en vez de borrados y bloqueo por gimnasio en lo concurrente. Hay pruebas de concurrencia. |
| Pruebas | 8.5 | 26 archivos de unitarias (66 casos), 19 de interfaz y 17 de integración sobre base aislada, con axe (WCAG AA). |
| Código y arquitectura | 7 | Es coherente y estricto: no hay `any` ni `ts-ignore`. Pero unas 20 páginas consultan la base directamente, contra `CODE_STYLE.md` («la UI solo presenta»). Hay componentes de 500 a 790 líneas (`customer-directory`, `access-console`, `dashboard`, `reportes`). |
| Operación y producción | **5** | Producción estuvo caída unas 21 horas para todo el que tenía sesión y nadie se enteró (ver abajo). No hay alertas de caída. Respaldos y worker de WhatsApp no corren solos en la nube. El plan gratuito de Vercel no permite uso comercial. |

## Hallazgo crítico (corregido hoy)

- **Qué pasó:** desde el despliegue del 22/12 18:31 UTC, todas las pantallas con sesión fallaban en producción con `Gym.publicPageEnabled does not exist`. Vercel publica el código pero no migra Supabase. A la base le faltaban 2 migraciones (la del 16/12 de rostro o huella sin gimnasio y la del 22/12 de la página pública).
- **Corregido:**
  1. Se aplicaron las 2 migraciones en Supabase con autorización; hay 31 de 31 registradas con el checksum de Prisma.
  2. Las lecturas del gimnasio en la sesión, el inicio de sesión, el portal del socio, rostro o huella y WhatsApp usan columnas explícitas, y `tests/gym-select.test.ts` lo vigila.
  3. `scripts/check-migrations.ts` corre dentro del build y detiene la publicación en producción si falta una migración. Se verificó en Vercel: «Migraciones al día en producción (31)».
- **Comprobado después:** `/api/health` responde `ok` con la base conectada, y no hay errores en los registros de producción desde el despliegue `4f1167f`.

## Hallazgos pendientes, por prioridad

### Alta: antes de cobrar a un gimnasio real
1. **Plan de Vercel:** el plan Hobby es solo para uso no comercial. Para vender el sistema hace falta Pro, o un servidor propio. Lo decide el dueño; tiene costo.
2. **Alertas de caída:** nada avisa si `/api/health` falla. Lo mínimo es un monitor externo gratuito cada 5 minutos con aviso por correo. La alternativa es Vercel Observability o Log Drains.
3. **Respaldos en la nube:** `backup:cloud` existe pero nunca se ejecutó contra Supabase. Hay que confirmar los respaldos diarios del plan de Supabase y probar una restauración en una base aislada.
4. **Data API de Supabase:** sigue pendiente desactivarla desde el panel (la app usa solo PostgreSQL directo).
5. **Base local atrasada:** a la base de desarrollo le faltan 3 migraciones (`harden_functions`, `passkey_login_without_gym`, `public_gym_page`). Hay que respaldarla y correr `npm run db:migrate`.

### Media: calidad y mantenimiento

> 23/12: hechos el 6 (consultas a servicios, con prueba de frontera) y el 8 (Node `26.x`). Siguen pendientes el 7 y el 9.
6. **Consultas en páginas:** mover a `src/services/` las consultas de unas 20 páginas: `caja`, `gastos`, `inventario`, `planes`, `promociones`, `membresías`, `ventas`, `pagos`, `reportes`, `configuración`, `cuenta` y otras. Hoy filtran bien por gimnasio, pero la regla queda repartida y es más fácil romperla.
7. **Componentes grandes:** dividir `customer-directory.tsx` (790 líneas), `access-console.tsx` (508), `dashboard/page.tsx` (619) y `reportes/page.tsx` (611).
8. **Node sin fijar:** `"engines": ">=24.0.0"` hace que Vercel suba de versión mayor solo. Conviene fijarlo a `"24.x"`.
9. **Dependencias menores:** Next 16.5.3, @simplewebauthn 14.2, Playwright 1.66, Radix Slot 1.5.4 y lucide. El aviso «high» de `npm audit` es de `mysql2`, que llega a través del CLI de Prisma; no aplica porque la app usa PostgreSQL. Prisma 8 es un cambio mayor y va aparte.

### Baja: rendimiento a futuro
10. **Claves foráneas sin índice:** Supabase marca 59, de nivel INFO. Con el volumen actual no se nota. Conviene indexar las que se consultan por historial (`Payment.membershipId`, `Membership.customerId`, `Attendance.customerId`, `SaleItem.saleId`, `InventoryMovement.productId`) en una migración revisada.
11. **Índices sin uso:** hay 19 según Supabase. Es normal con poco tráfico; se revisa en 3 meses antes de borrar alguno.

### Producto (roadmap abierto)
- Lector de huella USB, verificación de hardware físico, activación real de WhatsApp (plantilla aprobada), pulido visual (fases B a F) y rediseño (fase 2 en adelante).
- Bloque 6 (arte promocional), que el dueño dejó para el final.

## Lo que no se verificó
- Flujos de cobro, venta y entrada en producción, que necesitarían datos reales.
- Instalación del ícono en iPhone o Android.
- WhatsApp real.
- Restauración de un respaldo de Supabase.
