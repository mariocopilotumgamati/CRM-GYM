# Permisos

Interfaz v2, fase 1 (08/12/2026): menú ADMIN = Inicio, Clientes, Productos, Gastos, Empleados, Ajustes (que enlaza el resto del control). Menú STAFF = Inicio, Entrada, Vender, Socios, Mi caja. Los permisos por rol no cambian. Rutinas, clases, portal del socio y promociones responden 404 o rechazan la acción salvo `ENABLE_LEGACY_MODULES="true"`; sus datos se conservan. Las passkeys (rostro o huella del dispositivo) están activas para ambos roles (16/12/2026).

Fase 4: ambos roles registran efectivo y transferencias de solicitudes del gimnasio. STAFF ve solo pagos/comprobantes propios; ADMIN ve todos y decide transferencias. Las comprobaciones se repiten en servidor y endpoints de evidencia/recibo. Notificaciones muestra a ADMIN transferencias pendientes reales. No hay integración bancaria ni mensajería automática.

Fase 3: ADMIN y STAFF descargan/imprimen QR y registran accesos validados. STAFF puede emitir el primer QR de clientes anteriores; solo ADMIN rota, revoca o reemite un QR revocado. Solo ADMIN puede autorizar visitas excepcionales con motivo de al menos 10 caracteres. La pantalla de acceso muestra al STAFF sus propias últimas visitas; ADMIN ve las del gimnasio. El perfil conserva el historial del cliente para ambos roles.

Fase 2: ADMIN y STAFF pueden consultar, crear y editar clientes activos y solicitar membresías. Solo ADMIN administra precios/planes, archiva clientes y cancela solicitudes pendientes. Las verificaciones de rol se realizan en servicios y las acciones obtienen el gimnasio desde la sesión. No se habilitó activación de membresías: depende de cobros confirmados.

## Operaciones disponibles

| Operación | ADMIN | STAFF |
| --- | --- | --- |
| Iniciar/cerrar su sesión | Sí | Sí |
| Dashboard de autenticación | Del gimnasio | De su propia cuenta |
| Ver auditoría reciente | Del gimnasio | Propia |
| Consultar usuarios en Configuración | Sí, del gimnasio | No |
| `GET /api/admin/users` | Sí, del gimnasio | 403 |
| Acceder a otro gimnasio manipulando parámetros | No | No |

Ocultar la navegación no es un control de seguridad: cada ruta y servicio aplica autorización en el servidor. La sesión se verifica contra una cuenta y gimnasio activos. Un usuario sin sesión no recibe datos protegidos.

El control administrativo de cuentas se limita en esta fase a la consulta y a la provisión mediante seed. Altas/bajas, cambios de rol y gestión completa de empleados requieren su flujo administrativo posterior.

## Reserva para fases siguientes

ADMIN administrará planes, inventario, aprobaciones, reportes, cajas y ajustes. STAFF operará clientes autorizados, cobros, ventas, asistencia y su caja, sin aprobar transferencias como administrador. Estos permisos previstos no habilitan funcionalidades que todavía no existen.

La matriz se ampliará junto con las rutas reales. Toda operación nueva deberá definir permiso, alcance de gimnasio y auditoría antes de quedar accesible.

## Inventario y ventas

ADMIN crea/edita/desactiva productos y registra entradas/salidas con motivo; ambos roles venden en efectivo o presentan transferencias con comprobante. Solo ADMIN aprueba/rechaza transferencias de su gimnasio. STAFF consulta únicamente sus ventas y comprobantes privados y no recibe costos de compra en el navegador. ADMIN consulta las del gimnasio. El endpoint `/api/sales/[id]/evidence` requiere sesión, tenant y autor autorizado; descarga sin caché. El servidor comprueba tenant, versión, stock disponible y cobro; no acepta totales del cliente. Aprobar requiere comprobar el dinero en el banco; rechazar exige motivo de al menos 10 caracteres.

## Caja y reportes

ADMIN y STAFF abren/cierran solo sus turnos. ADMIN consulta historial del gimnasio y reportes/exportación; STAFF ve solo turnos y cobros propios. CSV autenticado, sin caché y con protección frente a fórmulas introducidas en nombres. Las membresías vigentes/vencidas son estado operativo compartido del gimnasio.

## WhatsApp asistido

ADMIN configura contactos y consulta mensajes del gimnasio; STAFF prepara y consulta los propios. Preparación requiere cliente activo, consentimiento vigente y número válido; el enlace vuelve a comprobarlos y rechaza números modificados. Cambiar estado exige confirmación explícita y queda auditado. No se realiza ningún envío automático. Los respaldos se ejecutan localmente con permisos PostgreSQL del operador, fuera del navegador.

## Corrección controlada de cierres

Solo ADMIN del gimnasio corrige contado de un turno cerrado propio o de otro empleado, con motivo de 10–500 caracteres y versión vigente. STAFF consulta su propio historial, incluido original y correcciones, pero no puede corregir ni exportar reportes. Un turno abierto no admite correcciones. No hay reapertura física, modificación del esperado ni movimientos tardíos. La UI de Caja expone responsable, fecha, motivo y antes/después de cada corrección; Reportes y `/api/reports?view=cash` son exclusivos de ADMIN y exportan original/vigente, sin mezclarlo con ingresos.

## Anulaciones y devoluciones

Solo ADMIN registra compensaciones confirmadas de su gimnasio desde el detalle de Pagos/Ventas, con motivo de 10–500 caracteres y confirmación del reintegro realizado. Se usa el método del cobro original; transferencia exige referencia del reintegro, sin realizar operaciones bancarias automáticas. Efectivo exige turno ADMIN propio abierto y saldo suficiente. STAFF puede consultar compensaciones de sus propios cobros y sus recibos históricos; no puede crearlas. La devolución parcial de membresía conserva acceso y fechas; anulación o devolución acumulada total cancela la membresía, conservando asistencia e historial. Anular productos exige recuperación vendible de todas las unidades; devolución permite no reponer artículos dañados.

## Administración de empleados

Solo un ADMIN actualmente activo del gimnasio puede crear, editar, desactivar o restablecer cuentas. El servicio vuelve a verificar el rol dentro de la transacción. Las bajas/degradaciones concurrentes comparten el bloqueo por gimnasio y deben conservar otro ADMIN activo. Desactivar requiere cerrar previamente el turno del empleado. Una versión updatedAt obsoleta obliga a recargar. No se muestran hashes ni contraseñas en consultas o auditoría.
