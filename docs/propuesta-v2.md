# Propuesta v2 — simple, visual y vendible

Estado: **propuesta para revisión (08/12/2026). Nada de esto está implementado.**

## Idea

Un sistema para gimnasios pequeños y medianos de Guatemala que recepción aprende en minutos: **entrar con QR, cobrar, vender y avisar por WhatsApp**. El dueño ve su negocio en una sola pantalla.

## Mercado (búsqueda web; precios publicados por terceros o por cada proveedor, sin confirmar)

| Producto | Enfoque | Precio publicado |
|---|---|---|
| [Mindbody](https://gymdesk.com/best-gym-management-software), PushPress, Wodify, Glofox | Mundial: reservas, clases, cobro automático | aprox. US$79–200/mes o más |
| [MasterGym](https://mastergym.app/) | Latinoamérica | US$49 / 99 / 199 al mes |
| [GymPro](https://getgympro.com/) | Socios, check-in, cobros | US$25/mes |
| [gym-sys](https://gym-sys.com/) | Recordatorios por WhatsApp en plan alto | MXN 500–1,500/mes |

No encontré un producto con precio publicado en quetzales. Eso no demuestra que no haya competencia local.

**Ventajas que podemos ofrecer:** español y quetzales, cobro en efectivo y transferencia con comprobante, WhatsApp automático, punto de venta incluido, precio local, marca propia por gimnasio.

**Desventajas hoy:** no está publicado en internet, no emite factura FEL, no cobra con tarjeta en línea, no controla puertas ni torniquetes.

**Riesgo de nombre:** ya existe [MasterGym](https://mastergym.app/) en el mismo rubro. Conviene elegir otro nombre antes de vender.

## Estructura por rol

### Administrador (dueño)

1. **Inicio**: tarjetas de colores clicables (socios activos, nuevos, por vencer, ingresos del mes, gastos, utilidad), gráficas y calendario con puntos por día (vencimientos, altas, cobros, gastos).
2. **Clientes y membresías**: lista con filtros (activos, por vencer, vencidos), ficha con pagos y asistencias, planes y precios.
3. **Productos**: foto PNG, código de barras, precio, existencias, etiqueta imprimible.
4. **Gastos**: ver por fecha y categoría, registrar y anular.
5. **Empleados**: crear, desactivar, cambiar contraseña.
6. **Ajustes** (engranaje): logo, colores, WhatsApp. Aquí quedan también aprobar transferencias, devoluciones y cierres.

### Empleado (recepción): 3 botones grandes

1. **Entrada**: leer QR; pantalla verde o roja con foto, nombre y días restantes.
2. **Vender**: cuadrícula con fotos; tocar o escanear suma al carrito; cobrar en efectivo (calcula vuelto) o transferencia.
3. **Socios**: inscribir o renovar y cobrar en un solo flujo; reenviar QR.

Más abrir y cerrar caja al empezar y terminar el turno.

### Lo que se oculta

Rutinas, clases grupales, portal del socio, promociones, passkeys y mensajería asistida (queda solo como respaldo del WhatsApp automático). Se **ocultan y bloquean en el servidor**; no se borran tablas ni datos.

## WhatsApp automático

- Al inscribir con pago confirmado: bienvenida con imagen del QR.
- Al renovar después de vencido: mensaje de reingreso con el QR.
- Opcional: aviso antes del vencimiento.
- Ya existe: cola, bienvenida con QR, consentimiento y recordatorios. Falta: mensaje de reingreso y disparo al confirmar el pago (hoy se encola al crear el cliente).
- Requisitos externos por cada gimnasio: cuenta de WhatsApp Business Platform de Meta, número, plantillas aprobadas, consentimiento del cliente y servidor encendido con HTTPS.
- Costo orientativo en Guatemala según [terceros](https://www.plivo.com/whatsapp/pricing/gt/): US$0.0113 por mensaje de utilidad y US$0.074 de marketing. Meta decide la categoría; confirmar en su tarifa oficial.

## Diseño

Disposición de la foto de referencia: menú lateral oscuro, fondo claro, tarjetas de colores, gráficas y calendario. El color principal sigue la marca de cada gimnasio. Usable en tablet y celular. Sin cifras inventadas: sin datos se muestra cero o vacío.

## Fases

| Fase | Entrega |
|---|---|
| 1 | Diseño nuevo, menús reducidos por rol y permisos en servidor |
| 2 | Inicio interactivo |
| 3 | Productos con foto y pantalla de venta táctil |
| 4 | Recepción: entrada, inscripción y cobro en un flujo |
| 5 | WhatsApp: bienvenida y reingreso |
| 6 | Para vender: nombre, publicación en la nube, respaldos programados, alta de gimnasios y licencias |
| Después | FEL, pago con tarjeta, torniquetes |

## Decisiones pendientes

1. **Colores**: ¿los vivos de la foto o el verde actual sobre fondo claro? Recomendado: verde como principal y colores vivos en las tarjetas.
2. **Cobro de membresías en recepción**: recomendado sí; sin pago confirmado no hay acceso.
3. **Caja**: recomendado conservar apertura y cierre para controlar el efectivo de cada empleado.
4. **Reingreso**: se entiende como renovar tras haber vencido, no cada visita.
5. **Venta del sistema**: recomendado en la nube con mensualidad en quetzales.
