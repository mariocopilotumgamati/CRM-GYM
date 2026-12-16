# Flujos de negocio

## Pagos (fase 4)

Efectivo recibido → validación del contrato/cliente/fechas → pago CONFIRMED + membresía ACTIVE + auditoría en una transacción. Transferencia → referencia y evidencia privada → PENDING sin activación. ADMIN contrasta el dinero con la cuenta bancaria y confirma (activación transaccional) o rechaza con motivo (membresía pendiente, permite nuevo intento de cobro).

La clave de solicitud y el índice parcial previenen doble cobro. Aprobar dos veces devuelve el mismo resultado sin duplicar auditoría ni ingreso. El estado financiero para reportes debe filtrar exclusivamente CONFIRMED. Solicitudes con pago pendiente no pueden cancelarse hasta resolverlo. No se cobran solicitudes ya vencidas ni de clientes archivados. Se preservan todos los pagos rechazados; no hay borrado financiero.

## Acceso (fase 3)

El QR se interpreta únicamente dentro de la sesión del gimnasio. Se rechazan códigos inválidos/revocados/de otro gimnasio y clientes archivados. Solo ACTIVE con inicio ≤ hoy ≤ vencimiento en Guatemala permite acceso normal. Pendientes, congeladas, canceladas, futuras y vencidas no conceden acceso.

El registro de visita y su auditoría se confirman en la misma transacción. Una clave de solicitud evita reintentos duplicados y una ventana de 60 segundos evita reescaneos accidentales, incluso concurrentes. La entrada bloquea solo al socio y sus membresías (no al gimnasio): espera a quien esté archivándolo, rotando su credencial o cambiando su membresía, pero no a ventas ni cierres. Las excepciones administrativas registran responsable, motivo y fecha; no modifican la membresía. Los rechazos identificables quedan en auditoría, sin crear visita autorizada.

La cámara se inicia solo a petición del operador y se detiene tras leer, al cancelar o al salir. El video se decodifica localmente y no se sube al servidor.

## Clientes y solicitudes (fase 2)

ADMIN y STAFF registran y editan clientes activos. El sistema alerta por teléfono o nombre/apellido coincidentes; la confirmación explícita de persona distinta queda auditada. Los cambios concurrentes exigen recargar. ADMIN puede archivar conservando historial.

ADMIN crea/edita planes en `/planes`; precio en GTQ con hasta dos decimales y duración de 1 a 3660 días. Un mensual predeterminado se configura con 30 días, no mes calendario. Los precios no vienen inventados ni sembrados.

Desde el perfil se solicita una membresía con precio tomado del servidor. El último día es inclusivo (inicio + duración − 1). Las renovaciones sugieren el día posterior al último contrato y conservan todos los anteriores. No se permiten intervalos superpuestos con solicitudes pendientes o membresías activas/congeladas. Una clave UUID evita crear dos registros por repetir el mismo envío. Solo ADMIN cancela solicitudes pendientes. No existe activación manual ni comprobación ficticia de pagos.

Pendientes: fotografía opcional del cliente; QR/asistencia (fase 3); historial de pagos y activación tras cobro (fase 4); operación de congelación.

## Preparación local

1. Instalar dependencias y configurar `.env` sin secretos en Git.
2. Crear `mastergym` si no existe, aplicar migraciones versionadas y generar Prisma.
3. Ejecutar seed con las contraseñas elegidas; se crea gimnasio y cuenta ADMIN, y opcionalmente STAFF.
4. Iniciar Next.js y abrir `http://localhost:3000`.

El asistente de base no modifica el contenido de una base existente ni configura contraseñas de PostgreSQL.

## Autenticación

1. Recibir slug de gimnasio, correo y contraseña; validar límites y origen de la petición.
2. Aplicar límite persistente de intentos y validar cuenta/gimnasio activos. Con IP de confianza (Vercel o `TRUSTED_IP_HEADER`): 5 por cuenta+IP, 30 por IP y 100 por cuenta desde cualquier IP, en 15 minutos; así los fallos de un tercero no bloquean al dueño desde otra red. Sin IP de confianza: 5 por cuenta. La recuperación con código usa el mismo esquema con contadores propios.
3. Verificar el hash de contraseña con scrypt; errores de acceso usan un mensaje genérico.
4. Persistir una sesión con vencimiento a ocho horas y registrar su evento de auditoría.
5. Entregar cookie HttpOnly/SameSite; usar Secure cuando `APP_URL` usa HTTPS.
6. Verificar sesión, tenant y rol al leer información protegida.

Cerrar sesión revoca la sesión en PostgreSQL y elimina la cookie. Reiniciar Next.js no elimina usuarios ni sesiones persistidas.

## Dashboard inicial

ADMIN consulta actividad y cuentas del gimnasio; STAFF consulta su propia actividad. Los datos se obtienen de PostgreSQL. Un fallo de conexión no se transforma en un dashboard de ceros. Los datos financieros permanecen pendientes hasta implementar sus operaciones.

Seguimiento de asistencia: mostrar hasta ocho clientes activos del gimnasio con membresía ACTIVE vigente y última visita registrada hace al menos 14 días. Se excluyen clientes archivados, membresías no vigentes y personas sin visitas previas. STAFF y ADMIN pueden ver la lista del gimnasio y abrir el perfil para seguimiento. El enlace solo lleva al perfil; cualquier preparación de WhatsApp sigue exigiendo consentimiento y revisión manual, sin envío automático.

## Portal del socio, rutinas y clases

ADMIN/STAFF activa o restablece una cuenta desde el perfil del cliente activo. El sistema genera una contraseña temporal aleatoria, la muestra una sola vez y conserva únicamente su hash scrypt. La primera sesión exige cambio de contraseña; cambiarla o restablecerla revoca las demás sesiones. El portal usa cookie HttpOnly/SameSite Strict propia, con vencimiento de 30 días, sin añadir roles al personal. La autenticación requiere slug del gimnasio y código de socio, y mantiene respuestas genéricas y límite persistente de intentos.

El personal asigna una rutina con ejercicios por día. Una rutina nueva desactiva la anterior del socio, sin borrar ejercicios ni progreso. El socio consulta solo sus propias rutinas y registra series, repeticiones, peso decimal opcional y nota; las relaciones compuestas impiden acceder al ejercicio de otro cliente o gimnasio. No se requiere membresía vigente para consultar el historial del portal.

ADMIN/STAFF programa clases futuras usando hora explícita de America/Guatemala. Una reserva requiere sesión válida, cliente activo y membresía ACTIVE vigente en el día local. El bloqueo transaccional de la clase serializa la comprobación de cupo; un índice parcial impide dos reservas no canceladas del mismo socio y clase. La reserva, asistencia y ausencia conservan su historial. El socio puede cancelar mientras la clase no haya comenzado, liberando el cupo; el personal marca asistencia durante la clase o ausencia después de su fin. No hay lista de espera ni vencimiento automático de reservas.

## Flujos previstos, aún no implementados

- Efectivo: registrar, confirmar, generar recibo interno y aplicar la operación en transacción.
- Transferencia: guardar solicitud y evidencia privada; esperar decisión administrativa antes de activar membresía o contabilizar ingreso.
- Venta: reservar/descontar existencias y registrar cobro de forma atómica e idempotente.
- QR: identificar sin datos sensibles, validar gimnasio/membresía, deduplicar visita y auditar excepciones.

Estos contratos guían fases futuras; no hay operaciones comerciales simuladas en la entrega actual.

## Venta de productos

ADMIN crea el producto y registra existencias con motivo. Recepción selecciona cantidades, revisa el total y confirma el efectivo recibido. El servidor verifica precios/versiones y stock; guarda venta, detalle, cobro y movimientos atómicamente. Repetir una solicitud no descuenta dos veces. Si otra venta o edición cambió la versión, se exige recargar antes de confirmar. Se imprime un recibo interno, no FEL.

También admite transferencia con referencia y comprobante privado PNG/JPEG ≤ 2 MB: solicitud PENDING → reserva de unidades → revisión bancaria ADMIN → CONFIRMED (libera reserva y descuenta físico) o REJECTED (motivo obligatorio, libera reserva sin descuento). No hay entrega, recibo confirmado ni ingreso mientras esté pendiente; tampoco vencimiento automático. Disponible = físico − reservado; otras ventas y ajustes deben respetarlo. Precios y costos permanecen fijados al solicitar, incluso si luego se edita/desactiva el producto. Se conserva el historial de solicitud, comprobante y decisión; los reintentos son idempotentes y decisiones opuestas posteriores se rechazan. Devoluciones/anulaciones se registran mediante Compensation, conservando originales y límites acumulados; la paginación más allá de los límites visibles sigue pendiente. Ingresos suman Payment confirmado (membresías) y SalePayment confirmado (productos), sin contar Sale nuevamente. Las transferencias de productos no pertenecen a turnos de efectivo ni generan entradas/salidas extra de caja.

## Cierre e ingresos

Esperado = fondo + Payment CASH/CONFIRMED del turno + SalePayment CASH/CONFIRMED del turno. Diferencia = contado − esperado. Se exige motivo para diferencias. Cierre original idempotente e intacto; ADMIN puede corregir el contado mediante versiones separadas con motivo, sin reabrir el turno. El ingreso comercial excluye el fondo inicial, pendientes y rechazados; suma ambas fuentes una vez. Las transferencias aprobadas de membresías y productos usan decidedAt; ventas en efectivo usan createdAt. Fechas de negocio Guatemala (UTC−06), intervalos inclusivos de fechas convertidos a límite final exclusivo. Los indicadores de pendientes y estado de membresía son actuales, no históricos al final del filtro.

Reportes permite fecha, empleado, método y búsqueda por ID de cobro/turno o nombre de empleado; el detalle muestra 25 movimientos por página y conserva totales del filtro completo. Los reintegros pertenecen al empleado del cobro original y al turno del reintegro. Clientes atendidos son clientes únicos con asistencia, incluidas excepciones; visitas diarias aplican fecha y empleado, no método ni búsqueda. Cierres aplican fecha original, empleado y búsqueda por turno/empleado; muestran siempre corrección vigente y 25 filas por página. Los CSV incluyen todos los resultados filtrados mediante lotes de 500, sin comprobantes privados; el comercial ordena por fuente/ID y fija un límite temporal al iniciar. No son una instantánea transaccional entre lotes: nombres y correcciones pueden cambiar durante la descarga. No hay arqueo físico compartido, reapertura ni conciliación bancaria automática.

La conexión Prisma fija UTC para interpretar parámetros de timestamp sin depender de la zona del servidor PostgreSQL; las fechas comerciales se convierten explícitamente a America/Guatemala. No se reescribe historial: los timestamps previos registrados con una conexión en otra zona requieren revisión antes de plantear cualquier corrección de datos.

## Mensajes manuales

Preparar → revisar destinatario/texto → abrir WhatsApp → enviar manualmente (opcional) → declarar resultado o cancelar. Abrir el enlace no cambia PREPARED y no demuestra envío. Revocar consentimiento, archivar cliente o cambiar teléfono bloquea el enlace preparado. La declaración manual no equivale a entrega ni lectura verificadas. Contacto ADMIN es configuración para integración posterior, sin avisos automáticos.

## Recordatorios automáticos de vencimiento

En cada ejecución, el worker revisa la ventana vigente (por defecto, tres días antes del último día) y encola como máximo una plantilla aprobada por membresía y fecha. Solo procesa la membresía ACTIVE más reciente, vigente, con cobro CONFIRMED, cliente activo, consentimiento explícito y teléfono WhatsApp válido. La idempotencia se guarda con una clave única no identificable; un bloqueo por gimnasio evita doble encolado concurrente. La cola registra actor nulo y auditoría del sistema. Antes de despachar se vuelve a validar membresía, pago, cliente, teléfono, consentimiento, renovación posterior y configuración.

`WHATSAPP_AUTOMATIC_REMINDERS_ENABLED` permite generar esos trabajos; `WHATSAPP_SEND_ENABLED` es un interruptor separado requerido para contactar al proveedor. Los dos deben autorizarlo. La plantilla de vencimiento usa tres parámetros: nombre del socio, vencimiento en DD/MM/AAAA y plan. Los timeouts no se reintentan; los trabajos desconocidos requieren revisión manual. Pruebas y vista previa del Programador de tareas nunca contactan WhatsApp.

## Gestión de acceso del equipo

ADMIN crea una cuenta con contraseña inicial privada o restablece el acceso tras verificar identidad. Editar o restablecer revoca todas sus sesiones. El inicio de sesión vuelve a comprobar correo, hash y estado bajo bloqueo de fila para evitar emitir sesiones con credenciales modificadas. Los cambios conservan el historial del empleado y generan auditoría sin contraseñas. No existe envío de credenciales, recuperación por correo ni eliminación de cuentas.
