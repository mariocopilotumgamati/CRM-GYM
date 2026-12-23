# PRD — MASTER GYM CRM (v1)

Resumen del producto tal como existe al 21/12/2026. Detalle histórico: `docs/alcance-producto.md`, `docs/propuesta-v2.md`, `docs/flujos-negocio.md` y `docs/roadmap.md`.

## Problema

Un gimnasio pequeño o mediano controla membresías, cobros, ventas y entradas con hojas de cálculo y mensajes sueltos: se pierden renovaciones, no se sabe quién está al día, la caja no cuadra y recepción atiende todo a mano. MASTER GYM CRM ordena el ciclo **socio → membresía → cobro → entrada → seguimiento** en una sola herramienta, usable en computadora y teléfono.

## Perfiles

- **Dueño / Administrador (`ADMIN`):** ve y decide todo su gimnasio: precios y planes, aprobación de transferencias, inventario, gastos, reportes, cierres y correcciones, anulaciones, empleados y ajustes. En gimnasios pequeños también atiende recepción.
- **Staff / Recepción (`STAFF`):** opera el día a día: entrada por QR, inscribir y cobrar, vender, atender socios, su propia caja y cobranza. No ve costos, reportes ni ajustes ni decide transferencias.

Cada gimnasio es un espacio aislado (multi-tenant por `gymId`); el nombre y la marca (logo, color) son configurables.

## Módulos activos de la v1

| Módulo | Qué resuelve |
| --- | --- |
| Inicio | Resumen por rol (en teléfono, por pestañas); accesos rápidos a Entrada, Vender, Inscribir y Caja |
| Entrada | Registro de ingreso por QR, tarjeta o búsqueda; muestra si la membresía está vigente; excepciones solo ADMIN con motivo |
| Socios | Directorio con búsqueda y filtros, ficha con membresía, historial, QR y datos |
| Cobranza | Quién vence, quién ya venció y qué falta por cobrar; WhatsApp asistido |
| Planes y Membresías | Precios y duraciones; solicitudes y estado contratado (solo un cobro confirmado activa) |
| Pagos | Efectivo y transferencia con comprobante privado; aprobación de ADMIN; anulaciones y devoluciones auditadas |
| Vender (POS) y Productos | Venta táctil con carrito, stock y reservas por transferencia, código de barras, fotos |
| Caja | Turnos, entradas y salidas, cierres y correcciones del contado |
| Gastos y Reportes | Registro de gastos; reportes de ingresos, gastos y utilidad con comparativos y exportación CSV |
| Empleados y Ajustes | Cuentas y roles; marca, contactos de WhatsApp, licencia y estado de respaldos |
| Mi cuenta | Contraseña y entrada con rostro o huella (Face ID del dispositivo) |
| WhatsApp asistido | Mensajes preparados y QR de «Pago y acceso», bienvenida y reingreso; **el humano envía** |

Moneda **GTQ (símbolo `Q`)**; zona horaria `America/Guatemala`; interfaz en español; modo claro y oscuro.

## Reglas de producto clave

- Una membresía solo se activa con un pago confirmado (efectivo, o transferencia aprobada por ADMIN).
- El QR es opaco, revocable y sin datos personales; nunca se mezcla con documentos de identidad.
- El historial financiero no se borra: se corrige con compensaciones auditadas.
- Un recibo interno no equivale a una factura FEL. Lleva el logo y el nombre del gimnasio y se imprime, se guarda en PDF o se descarga como imagen PNG.

## Fuera de esta versión

- Rutinas, clases grupales, portal del socio y promociones: existen en código y datos pero están **congeladas** (`ENABLE_LEGACY_MODULES`).
- Envío automático de WhatsApp, recordatorios automáticos y bandeja de conversaciones (el transporte existe pero está desactivado).
- Facturación electrónica FEL e integración bancaria.
- Lector de huella USB para entradas (por definir según el hardware).
- Reapertura física de cierres de caja; app móvil instalable nativa (es una aplicación web).
- Dominio propio, plan de pago de Vercel y respaldos programados en la nube (pendientes de operación).

## Dudas abiertas

- Nombre comercial definitivo y precio del servicio (`NEXT_PUBLIC_PRODUCT_NAME` hoy vale «MASTER GYM»).
- Cuántos gimnasios se piensa atender y cómo se dan de alta (hoy `gym:manage` desde el equipo del operador).
- Métricas de éxito del producto: no están definidas en el repositorio.
- Alcance exacto de «alerta temprana de abandono»: aparece en `alcance-producto.md`; falta confirmar qué parte está en la interfaz actual.
