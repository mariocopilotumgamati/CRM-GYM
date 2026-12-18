# Roadmap

## Checklist de pendientes (orden de ejecución)

### Propuesta v2 ([[propuesta-v2]])

- [x] Fase 1 (08/12/2026): tema claro, menús reducidos por rol y módulos ocultos bloqueados en servidor. Regla elegida: ocultar con `ENABLE_LEGACY_MODULES`, sin borrar código ni datos.
- [x] Fase 2 (08/12/2026): inicio ADMIN con tarjetas, gráfica diaria y calendario. Regla elegida: socio activo = una vez por cliente con membresía vigente; por vencer = su última membresía pagada termina en 7 días; ingresos = cobros confirmados menos reintegros.
- [x] Fase 3 (08/12/2026): foto PNG por producto y venta táctil con carrito y vuelto. Regla elegida: solo PNG de hasta 1 MB, reducido a 600 px; el vuelto es ayuda visual y el total lo confirma el servidor.
- [x] Aplicar `20261208000100_product_image` a `mastergym` (08/12/2026) tras respaldo verificado; ver [[pruebas]].
- [x] Fase 4 (08/12/2026): recepción en un flujo (entrada, inscripción y cobro). Regla elegida: un envío inscribe y cobra; solo efectivo confirmado activa; transferencia queda pendiente de ADMIN; si el cobro falla, el cliente se conserva y se retoma desde su renovación.
- [x] Fase 5 (08/12/2026): WhatsApp de bienvenida y reingreso con QR, probado sin envíos reales. Regla elegida: se encola al confirmar el pago; primera vez = bienvenida, volver tras vencer = reingreso, renovar antes de vencer = nada.
- [x] Rediseño SaaS (09/12/2026): estilos globales, menú, cabecera, indicadores, tablas, formularios, venta, recepción e inicio de sesión, con tema claro u oscuro. Pantallas ocultas del portal del socio no revisadas. Regla elegida: porcentajes solo calculados con datos del mes; sin tendencias inventadas.
- [x] Ingreso con rostro o huella del teléfono (16/12/2026): passkeys reactivadas y botón «Entrar con rostro o huella» en el ingreso, sin escribir correo ni gimnasio. Regla elegida: el sistema no guarda datos biométricos, solo la llave pública; el rostro o la huella los verifica el dispositivo. Cambiar de dominio exige volver a activarlo. Mejora (18/12/2026): un dispositivo ya activado ofrece primero «Entrar con rostro o huella» y deja el correo como alternativa (marca local no secreta en el navegador); Inicio invita una vez a activarlo; si el dispositivo no se reconoce, se explica y se vuelve al formulario. Pendiente: aplicar la migración `20261216000100_passkey_login_without_gym` en Supabase antes de que funcione en producción.
- [x] Entrada más ágil y Reportes comparativos (17/12/2026): búsqueda en vivo con vigencia y registro de un toque (teclado: ↑ ↓ Enter), contador de ingresos del día; Reportes con filtros que se aplican solos y variación contra el período anterior de igual duración (sin base no hay porcentaje). Sin migración.
- [ ] Lector de huella USB para marcar entradas de socios (16/12/2026): por definir según el modelo que se compre (el SDK debe identificar 1:N en Windows). Diseño: programa puente en la PC de recepción, llave de dispositivo revocable, el CRM no guarda plantillas biométricas, con consentimiento del socio; ver [[decisiones-tecnicas]].
- [ ] Pulido visual (09/12/2026): hecho tipografía (Plus Jakarta Sans y Inter, cifras tabulares), micro-interacciones y panel lateral de producto con vista previa, arrastrar foto, margen y aviso al guardar. Clientes (09/12/2026): panel lateral de alta con el mismo formulario y acción, búsqueda y filtros al instante, vista de tabla o tarjetas, acciones al pasar el mouse y panel de resumen. Sin correo, empresa ni etiquetas porque no existen en los datos; el resumen no muestra importes. Regla elegida: sin estados inventados (Borrador); solo Disponible/No disponible y Agotado derivado del stock.
- [ ] Fase 6: nombre, publicación en la nube, respaldos y licencias. Hecho (08/12/2026): WhatsApp por Zernio probado con transporte simulado; alta/licencias (`gym:manage`), respaldos cifrados y `deploy:check` ya existían. Falta: nombre, servidor y dominio HTTPS, programar respaldos (requiere autorización) y envío real. Regla elegida: QR por enlace propio firmado de una hora, no en el almacenamiento público del proveedor.
  - [x] (08/12/2026) Nombre configurable, aviso de licencia y listado de gimnasios. Regla elegida: avisar solo a ADMIN cuando queden 15 días o menos; el vencimiento sigue bloqueando el acceso.
  - [x] Proveedor de aplicación elegido: Vercel (11/12/2026); guía en [[despliegue-vercel]]. Base elegida: Supabase. Falta crear el proyecto, el nombre comercial y el precio.
  - [x] (11/12/2026) Migración RLS preparada para Supabase y probada en base aislada. Verificado el 16/12/2026 (solo lectura): 29 migraciones aplicadas, incluidas RLS y `harden_functions`; `anon` y `authenticated` sin permisos sobre tablas. Falta confirmar en el panel que la Data API esté desactivada.
  - [x] (11/12/2026) Publicado en Vercel + Supabase: https://crm-gym-three.vercel.app (HTTPS de Vercel); inicio de sesión del administrador verificado por el propietario con el pooler de transacciones (6543). Regla elegida: `DATABASE_URL` solo como variable sensible en Vercel; migraciones desde el equipo del operador por el pooler de sesión (5432).
  - [x] (16/12/2026) Respaldo cifrado de la nube listo para programar (`backup:cloud`, ver [[respaldos]]). Regla elegida: desde la nube solo se lee; restaurar siempre en una base local nueva. Falta que el propietario configure la conexión y la clave, ejecutarlo e instalar la tarea.
  - [ ] Pendiente: dominio propio, plan de pago de Vercel (el gratuito es no comercial), Data API de Supabase desactivada, respaldos programados, WhatsApp real y nombre comercial.
- [x] Actualizar dos E2E antiguos a los formularios rápidos de cliente y producto.
- [x] Auditoría ([[AUDIT_REPORT]]), lote A (14/12/2026): límites de acceso por IP/cuenta y CSP+HSTS. Regla elegida: sin IP de confianza se conserva 5 por cuenta; un acceso correcto no reinicia el contador de la IP.
- [x] Auditoría, lote B (14/12/2026): WhatsApp con variables obligatorias, reintento de 429 en todos los envíos, webhook tolerante y números sin país adivinado. Regla elegida: sin «+», solo 8 dígitos o 502 + 8; los números ya guardados no se reescriben.
- [x] Auditoría, lote C (14/12/2026): Clientes busca, filtra, cuenta y pagina en el servidor (50 por página); búsqueda, filtro, vista y página quedan en la URL. Regla elegida: cada palabra debe aparecer en nombres, apellidos o código; los dígitos (4+) buscan en teléfono y WhatsApp sin espacios.
- [x] Auditoría, lote D (14/12/2026): Cobranza elige la membresía más reciente en SQL sin tope de 2 000; gráfica de Reportes diferida; visitas de Inicio contadas por día en SQL. Regla elegida: los cobros de Reportes siguen sumándose en la app con `Decimal` (mismos filtros y detalle paginado); pasar dinero a SQL queda pendiente.
- [x] Auditoría, lote E (14/12/2026): pool configurable (`DATABASE_POOL_MAX`) y espera máxima de 4 s por el candado del gimnasio con error claro y reintento seguro. Regla elegida: se mantiene un solo candado por gimnasio; candados por recurso quedan pendientes de una prueba de carga.
- [x] Auditoría, lote F (14/12/2026): lista de artículos dañada da error 400 de formulario; error dentro del área de trabajo conserva el menú, con mensaje neutro y `global-error`; descarga del QR libera la URL tras 60 s; ADMIN ve Entrada y Vender; cada operación invalida solo sus rutas. Regla elegida: dinero, stock, membresías y operaciones desconocidas siguen invalidando todo (ahora también Gastos y Cobranza).
- [x] Auditoría, lote G (14/12/2026): `assertAdmin` en 17 servicios, descarga de comprobantes compartida, configuración de WhatsApp memorizada por valor de la variable, fecha de Guatemala con `Intl` y módulos congelados listados. Regla elegida: sin cambio de comportamiento; formateo con Prettier y división de `operations.ts` se dejan para cuando no haya otra sesión editando.
- [x] Auditoría, división de `operations.ts` (16/12/2026): despachador único con origen, errores, revalidación y redirección; operaciones en `operation-handlers/` (clientes, dinero, inventario, ajustes). Regla elegida: sin cambio de comportamiento; mismo campo `operation`, mismos destinos y mapa de revalidación en `form-operations.ts`.
- [x] Auditoría, Prettier (16/12/2026): `format` y `format:check` para TS/TSX/MJS (ancho 120); 283 archivos reformateados sin cambiar lógica. Regla elegida: Markdown de Obsidian, CSS, migraciones y código generado quedan fuera.
- [x] Auditoría, P1‑2 completo (16/12/2026): Reportes suma en SQL (totales, turnos, empleados, días, productos, descuentos) y trae solo la página visible; Inicio suma ingresos y gastos por día en SQL con los mismos movimientos. Regla elegida: resultados idénticos a la versión anterior (comprobado filtro por filtro); la búsqueda conserva el comportamiento de Prisma (`%` y `_` actúan como comodines), igual que el CSV; el nombre de un producto renombrado es el de su venta más reciente.
- [x] Auditoría, P1‑1 (16/12/2026): el registro de entradas usa candados del socio y no del gimnasio; con una operación lenta en curso, p95 de 20 entradas pasó de 1 843 ms a menos de 65 ms. Regla elegida: solo la entrada cambia; dinero, stock y caja conservan el candado global y la entrada sigue esperando cambios en curso de ese socio.
- [x] Cobro en efectivo exige turno abierto (P1‑9, 14/12/2026). Regla elegida: membresías, inscripciones y ventas en efectivo pertenecen al turno de quien cobra; las transferencias no requieren turno y los cobros antiguos sin turno se conservan.

- [x] Envío rápido de WhatsApp y acciones en filas de socios (13/12/2026). Regla elegida: plantillas fijas, solo con consentimiento; queda PREPARED y el envío es manual. Leads, órdenes, bandeja, Evolution y modo demo quedan fuera por decisión del usuario.
- [x] Envío del QR por WhatsApp en un solo botón (13/12/2026). Regla elegida: celular comparte imagen y mensaje juntos; computadora abre el chat con el mensaje y copia el QR; PREPARED al preparar, MANUAL_REPORTED solo si el empleado lo anota.
- [x] Acabado premium, paso 1 (14/12/2026): superficies, tendencias reales con mini gráfica y paleta Ctrl+K. Regla elegida: comparar con los mismos días del mes anterior; sin base no se muestra porcentaje.
- [x] Acabado premium, paso 2 (14/12/2026): tablero por estado, acciones en lote y actividad. Regla elegida: socios por estado, sin arrastrar; en lote solo exportar y archivar.
- [x] Acabado premium, paso 3 (14/12/2026): espera de 250 ms, filas memorizadas, carga diferida y limpieza. Regla elegida: solo optimizar lo medible sin tocar lógica.
- [x] Paleta ejecutiva claro/oscuro (14/12/2026): tokens esmeralda/gris, KPI uniformes, iconos monocromáticos y badges neutro/positivo en todas las pantallas. Regla elegida: solo capa visual; la marca del gimnasio sigue reemplazando el acento y los botones usan texto con contraste ≥ 3:1.
- [x] Paleta de alto contraste (16/12/2026): menú lateral verde bosque, tarjetas blancas radio 16 px, iconos KPI semánticos y tabla accionable de vencimientos. Regla elegida: solo capa visual; Monto muestra el precio del contrato que vence y «Registrar pago» abre la ficha del cliente para renovar.
- [x] Envío asistido del QR por WhatsApp desde Clientes (10/12/2026). Regla elegida: abrir `wa.me` con el mensaje (PREPARED) y adjuntar el QR con la hoja de compartir; «Ya lo envié» solo declara el envío (MANUAL_REPORTED).
- [x] QR automático por WhatsApp (04/12/2026): alta encola bienvenida en OfficialMessage, PNG privado enviado por media ID, estado y reenvío idempotente en ficha; typecheck/lint/build, integración simulada y E2E aprobados. Regla elegida: consentimiento/número/QR vigentes antes de subir y antes de enviar; máximo tres intentos seguros con espera; timeout/5xx del envío queda UNKNOWN sin repetición; conservar siempre el flujo manual y no incluir qrToken en URLs, cola ni auditoría.
- [x] Migración `20261204000300_whatsapp_qr` aplicada a `mastergym` (08/12/2026) tras respaldo verificado y ensayo en copia restaurada; ver [[pruebas]]. Regla elegida: ensayar la migración en una base `mastergym_restore_*` antes de la operativa.
- [ ] Activación de QR WhatsApp: plantilla aprobada con encabezado IMAGE/un parámetro y configuración privada `qrWelcome` y `qrReentry`; revisar cola antes de activar worker/envíos. Requiere autorización explícita.

- [x] Gastos ADMIN (04/12/2026): modelo/migración, alta/anulación auditada e idempotente, filtros y totales por categoría; dashboard/reportes con resultado por fechas y CSV; typecheck, lint, build, integración y navegador dirigidos aprobados. Regla elegida: utilidad por cobros = membresías + ventas confirmadas − reintegros − Expense vigente por paidAt Guatemala; CashMovement no se suma y registrar/anular gastos no mueve caja; anulación corrige el período original sin borrar datos.
- [x] Aplicar `20261204000200_expenses` a `mastergym` (04/12/2026), tras respaldo verificado `backups/mastergym-2026-12-04T18-55-30-691Z-99b066e7.dump`; ver diagnóstico y validación en [[pruebas]].

- [x] Ofertas y combos (04/12/2026): modelos/servicio y pantalla ADMIN; POS y alta de membresías recalculan en servidor, guardan precio aplicado y promoción; reporte suma descuentos de cobros confirmados. Migración aplicada a `mastergym` tras respaldo verificado. Regla elegida: promociones vigentes en ambos extremos, no acumulables (mayor descuento); porcentaje redondeado a centavos, importe limitado al subtotal elegible y combo como precio fijo para cantidades requeridas, extras a precio normal.

- [x] Productos con barcode (04/12/2026): campo opcional único por gimnasio, generación/etiqueta Code128 ADMIN, búsqueda exacta en servidor y lector Enter en POS/ajustes; migración con respaldo, unitarias/integración/E2E dirigidos aprobados. Regla elegida: vacío = NULL; conservar SKU, ceros iniciales y mayúsculas; coincidencias entre barcode/SKU de productos distintos se rechazan; cada escaneo suma una unidad preparada, nunca confirma cobros ni movimientos automáticamente. Hardware físico pendiente.

- [x] Marca por gimnasio (03/12/2026): editor ADMIN de nombre/color/logo privado, sesión y tenant, auditoría/idempotencia, migración aplicada con respaldo; unitarias, PostgreSQL y navegador dirigidos aprobados. Regla elegida: PNG/JPG/WebP ≤512 KB, imagen estática decodificable ≤16 megapíxeles; sin logo/color configurado se conserva la presentación anterior, el nombre proviene del gimnasio; cambios de marca no alteran slug ni acceso.

- [x] Refuerzo acotado de aislamiento (03/12/2026): inventario/mensajes con gymId explícito en updates e idempotencia; Zod en archiveCustomer/cancelMembership; seis casos nuevos y 17 existentes PostgreSQL aprobados, typecheck y lint aprobados. Regla elegida: requestKey conserva unicidad global; colisiones entre gimnasios fallan con rollback, sin retornar registros ajenos. Sin cambio de esquema ni avance de fase.

El proyecto completo quedó implementado y la entrega mantiene fuera de producción los envíos reales, credenciales externas, publicación DNS/TLS y pruebas físicas. Este orden sustituye la prioridad anterior de iniciar por passkeys; las fases se conservan como historial. Marcar cada pendiente solo al completarlo y verificarlo; registrar los resultados reales en [[pruebas]].

- [x] 1. Congelar membresías: migración, auditoría, permisos y concurrencia verificadas; reanudar preserva vencimiento.
- [x] 2. Foto privada del cliente: carga/eliminación PNG/JPEG ≤2 MB por sesión autenticada y aislamiento por gimnasio.
- [x] 3. Transferencias de ventas de productos (`SalePayment`): comprobante privado, revisión ADMIN, reservas y concurrencia verificadas; migración operativa aplicada con respaldo previo (ver [[pruebas]]).
- [x] 4. Anulaciones/devoluciones mediante operaciones compensatorias auditadas; verificadas, migración operativa aplicada con respaldo previo (ver [[pruebas]]).
- [x] 5. Corrección controlada de cierres (alternativa solicitada a la reapertura): ADMIN, motivo, original intacto, auditoría y reportes verificados; turno permanece cerrado. Migración operativa aplicada con respaldo previo.
- [x] 6 Reportes: clientes atendidos, visitas diarias, cobros/ventas por turno y empleado; filtros empleado/método de pago; paginación, búsqueda, exportaciones e impresión; dashboard ADMIN responsive e interactivo con ingresos y asistencia separados (ver [[pruebas]]).
- [x] 7 Contraseña propia (verifica actual, revoca sesiones) y recuperación sin admin.
- [x] 8 Passkeys: registro, login, revocación; desafío de un solo uso, origen/RP ID, aislamiento por gimnasio, acceso alternativo.
- [x] 9 WhatsApp Business oficial: credenciales seguras, consentimiento, plantillas, cola persistente, idempotencia, webhooks autenticados, estados reales. Sin envíos reales.
- [x] 10 Respaldos cifrados, retención, segunda copia, alertas y restauración en base nueva verificadas; la programación Windows y las pruebas físicas requieren activación operativa.
- [x] 11 Multi-gimnasio y licencias (vigencia, renovación, suspensión sin borrar datos), aislamiento y preparación de despliegue sin publicar.
- [x] 12 Fallo de Turbopack: build normal verificó que la compilación actual completa; no se cambiaron dependencias ni se ocultó el error histórico.
- [x] 13 Identificación adicional por tarjeta opaca: emisión inicial, hash en base, permisos, rotación/revocación y validación de membresía; migración operativa aplicada tras respaldo verificado (ver [[pruebas]]).
- [x] 14 Alerta temprana de abandono: 14 días sin visita, membresía vigente, aislamiento por gimnasio y seguimiento desde el perfil; pruebas de servicio y navegador dirigidas aprobadas.
- [x] 15 Portal seguro del socio para rutinas y registro de avances; migración operativa aplicada tras respaldo verificado; aislamiento, cambio de contraseña y pruebas PostgreSQL/navegador aprobados.
- [x] 16 Clases grupales y reservas con cupo, cancelación y asistencia; migración operativa aplicada tras respaldo verificado; capacidad, membresía, tenant y asistencia verificados.
- [x] 17 Recordatorios programados por WhatsApp: cola idempotente, consentimiento y pago confirmados, renovación/fecha revalidadas, worker y tarea Windows con previsualización; activación real externa requiere cuenta/plantilla y autorización.

## Checklist del alcance ya registrado

Paso 6 verificado el 27 de noviembre de 2026; cierre funcional 1–12 actualizado el 1 de diciembre de 2026; evidencia en [[pruebas]]. WhatsApp real, despliegue público y hardware quedan fuera por requerir credenciales, autorización o dispositivos externos.
Reglas elegidas: atendidos = clientes únicos con asistencia; cobros confirmados menos reintegros por empleado original y turno real del reintegro; filtros y totales independientes de páginas de 25, CSV completo en lotes de 500. Conexión UTC y negocio Guatemala; historial previo intacto.

Estas casillas conservan el estado documentado previamente; no representan pruebas ejecutadas en esta actualización documental ni el cierre de todos los pendientes de cada fase. Consultar [[pruebas]] para la evidencia histórica.

- [x] Fase 0: diagnóstico y arquitectura documentados; no existía una aplicación previa.
- [x] Fase 1: Next.js, PostgreSQL/Prisma, autenticación, roles, layout y dashboard inicial; gestión ADMIN de empleados y restablecimiento de acceso añadidos/verificados.
- [x] Fase 2: clientes con edición/archivo, planes y solicitudes pendientes; activación/cobros disponibles en fase 4. Foto y congelación pendientes arriba.
- [x] Fase 3: QR descargable/imprimible, rotación/revocación, cámara/USB/manual, asistencia y excepciones auditadas.
- [ ] Fase 3: verificación de hardware físico.
- [x] Fase 4: efectivo, transferencias de membresías pendientes de aprobación, evidencias privadas, aprobación/rechazo ADMIN, recibos y activación transaccional.
- [x] Fase 5: catálogo, ajustes auditados, alertas de stock bajo, POS efectivo y recibos implementados/verificados. Transferencias de productos y devoluciones pendientes arriba.
- [x] Fase 6: turnos individuales, cierre auditado, métricas reales, filtro de fechas y CSV implementados/verificados; entradas/salidas extra con motivo, responsable y permisos ADMIN, corregidas para concurrencia, retiros y cierres bajo el fondo; migración aplicada. Reaperturas pendientes arriba.
- [x] Fase 7: contactos, borradores con consentimiento y declaración manual; respaldo y restauración en base nueva verificados. Sin automatización de envíos ni de respaldos.

## Cierre documental — 26 de noviembre de 2026

- [x] Actualizar reglas permanentes de `AGENTS.md` y convertir el roadmap en checklist; sin cambios de código ni ejecución de pruebas de aplicación.
- [x] Revisar exclusiones de Git y configurar la identidad local autorizada para el commit inicial; sin avanzar pendientes funcionales ni configurar remoto.

Reglas de negocio elegidas: dinero Decimal/GTQ; fechas America/Guatemala; rol y gymId verificados en servidor; transacciones e idempotencia; Payment=membresías y SalePayment=productos, ingresos confirmados contados una vez; correcciones compensatorias auditadas; recibos ≠ FEL; WhatsApp real solo con autorización.

Reglas de seguimiento elegidas: alertar solo con membresía ACTIVE vigente y al menos una asistencia previa, después de 14 días exactos sin visita; máximo ocho por antigüedad; no enviar mensajes automáticamente.

Pendiente externo antes de usar tarjetas en la base operativa: respaldo verificado y aplicación de la migración `20261202000100_access_card`; lector físico no probado. El DPI no se recopila; QR y tarjeta cubren identificación digital/serial.

## Bloque solicitado: acceso por tarjeta — 2 de diciembre de 2026

Implementación de credencial de tarjeta añadida sin reemplazar QR ni código de cliente: secreto aleatorio de 256 bits, hash SHA-256 persistido, entrega una sola vez, rotación/revocación ADMIN, emisión inicial STAFF/ADMIN, aislamiento por gimnasio y asistencia ligada a la membresía vigente. No se recopila DPI; un lector debe emitir el código de tarjeta como teclado y finalizar con Enter. Migración operativa aplicada tras respaldo verificado; lector físico aún sin probar.

Reglas de negocio elegidas: tarjeta lleva código opaco, nunca DPI ni datos personales; credenciales revocadas dejan de autorizar acceso; las excepciones mantienen las reglas ADMIN existentes. La tarjeta no activa ni extiende membresías.

## Bloque solicitado: portal del socio, rutinas y clases — 2 de diciembre de 2026

Portal separado del acceso ADMIN/STAFF, con cuenta asociada al cliente, contraseña temporal aleatoria de entrega única y cambio obligatorio, scrypt, sesión propia HttpOnly/SameSite Strict de 30 días y revocación al cambiar/restablecer contraseña. El gimnasio y cliente se obtienen de la sesión verificada; el socio solo consulta y registra sus propios avances.

El personal puede asignar rutinas por día y ejercicios, y programar clases con horario de Guatemala. La reserva requiere membresía vigente, un cupo único y una sola reserva activa por socio; la fila de clase serializa las reservas concurrentes. El socio puede cancelar antes del inicio; el personal registra asistencia durante la clase o ausencia después de finalizarla. Se conserva el historial de rutinas, avances, reservas y asistencias.

Reglas de negocio elegidas: asignar otra rutina desactiva la anterior sin borrar ejercicios ni avances; reservar exige socio activo, sesión vigente y membresía ACTIVE en fecha; el cupo incluye reservas y asistencias, no-show sigue ocupando el cupo; cancelar libera el cupo y conserva el registro; horarios se capturan explícitamente en America/Guatemala. Sin lista de espera ni mensajes automáticos.

Migración `20261202000200_member_portal_routines_classes`, pruebas de PostgreSQL aisladas y recorrido E2E dirigido aprobados. Aplicada a `mastergym` después del respaldo verificado registrado en [[pruebas]].

## Bloque solicitado: transferencias de productos — 26 de noviembre de 2026

Implementado el pendiente 3 por solicitud explícita, sin avanzar congelación/foto ni otra fase y sin modificar entradas/salidas de caja. Evidencia de pruebas en [[pruebas]].

Reglas de negocio elegidas: pendiente reserva sin descontar físico; aprobar descuenta y libera una vez; rechazar libera con motivo; sin vencimiento automático ni entrega anticipada; precios históricos fijos, incluso con producto desactivado; ingresos por fecha de aprobación, fuera de turnos de efectivo; comprobante PNG/JPEG privado ≤ 2 MB.

## Bloque solicitado: compensaciones — 27 de noviembre de 2026

Pendiente 4 implementado y verificado; originales y compensaciones inmutables conservados. Migración operativa pendiente. Detalles y comandos en [[pruebas]].

Reglas de negocio elegidas: ADMIN, motivo y reintegro confirmado por método original; anulación total sin parciales previas; devoluciones acumuladas limitadas a importe/unidades cobrados; total cancela membresía y parcial conserva acceso; reposición solo vendible; efectivo en turno ADMIN actual con saldo, cierres previos intactos; ingresos netos por fecha de cada operación.

## Bloque solicitado: corrección controlada de cierres — 27 de noviembre de 2026

Implementada la alternativa de corrección solicitada en el pendiente 5: historial de versiones, auditoría y reporte/CSV de original frente a vigente. Verificado con 6 casos nuevos de servicios y un escenario nuevo de navegador; la suite final completa pasó (ver [[pruebas]]). No se implementó reapertura física ni se avanzó al pendiente 6. Despliegue operativo pendiente de respaldo/migración.

Reglas de negocio elegidas: solo ADMIN del gimnasio corrige contado de un turno cerrado con motivo; esperado y CashShift original intactos; nueva versión inmutable con antes/después, actor y fecha; idempotencia y revisión contra carreras; el turno sigue cerrado; reportes por fecha del cierre original muestran la versión vigente, sin alterar ingresos ni movimientos.

## Bloque solicitado: recordatorios programados por WhatsApp — 2 de diciembre de 2026

Fase 17 implementada con nueva migración, selección de vencimientos próximos, cola única por membresía/fecha, auditoría de sistema, worker existente y programación Windows cada 15 minutos con vista previa. El interruptor de automatización es independiente del envío real; ambos permanecen desactivados y la tarea no se instaló.

Reglas de negocio elegidas: aviso único en la ventana configurable (3 días por defecto), solo por la membresía activa más reciente con cobro confirmado, socio activo, consentimiento y WhatsApp válido. Validar de nuevo al enviar; una renovación, fecha pasada, revocación del consentimiento o cambio de número cancela. Plantilla aprobada de tres parámetros: nombre, fecha DD/MM/AAAA y plan. El despacho desconocido no se reintenta automáticamente.

Prueba PostgreSQL temporal dirigida, `db:validate`, TypeScript, ESLint, pruebas unitarias, build y previsualización programada aprobados. La migración se aplicó a `mastergym` después del respaldo verificado (ver [[pruebas]]); `db:status` confirmó que no quedan migraciones pendientes. No se enviaron mensajes reales. No iniciar otra fase.

- [ ] Pulido de frontend web y teléfono (18/12/2026): plan en fases A–F en `docs/plan-pulido-frontend.md`; Fase A hecha (18/12/2026): aviso de guardado tras cada operación (cookie breve `flash` + toast; texto por operación en `src/lib/operation-messages.ts`), «Socios»/«Productos»/«Ajustes» como nombres únicos, fechas con `formatDate`/`formatDateTime`, búsqueda en vivo en Pagos, Productos y Empleados, y diálogo propio (`ConfirmDialog`) al archivar socio, rotar o revocar QR y tarjeta, y cancelar solicitud; fases B–F pendientes. Regla: el aviso solo se emite tras persistir; las confirmaciones no cambian permisos.
- [ ] Rediseño completo (17/12/2026): fase 1 hecha (tokens y componentes base en `globals.css`: crema, bosque, lima, salvia/arena/terracota; botones, tarjetas, campos, píldoras y tablas). Fase 2 hecha (17/12/2026): menú lateral con ítem activo lima, cabecera limpia, barra inferior móvil con píldora lima y barra superior con marca y rol, Inicio por rol (dueño: tarjeta destacada con ingresos del mes, variación contra el mismo tramo del mes anterior solo si hay base y curva acumulada real, 4 indicadores, pendientes, stock bajo y gestión; recepción: accesos de hoy y entrada directa). Fase 3 hecha (17/12/2026): Ingreso con panel bosque y acento lima, filtros en píldora (activo en bosque; en oscuro, contorno lima) y Control de acceso con tarjeta de espera bosque y resultados en salvia o terracota; Clientes, Cobranza y Pagos heredan los tokens. Inicio en teléfono (17/12/2026): tarjeta destacada primero, guía de primer uso y detalle después, stock al día como fila compacta, cabecera sin rol (queda en el saludo) y píldora «Abrir caja» tocable para recepción. Teléfono (17/12/2026): componente `Fold` que en pantallas angostas convierte el contenido secundario en filas desplegables (Inicio, ficha del cliente, Reportes, Configuración), mosaicos de 2 columnas en Control del negocio y acciones de cliente en una fila; en escritorio no cambia. Ficha del cliente como tablero (17/12/2026): resumen oscuro arriba (membresía vigente, días restantes, Renovar y cobrar, Llamar, visitas 30 días, pagado reciente), columna de membresía/visitas/actividad junto a QR, tarjeta, WhatsApp y pagos, datos en dos columnas y Congelar/Archivar plegados; las listas muestran 8 visitas y 6 pagos. Auditoría de vistas internas (17/12/2026): WhatsApp asistido en dos columnas con burbuja de chat, píldora de estado y acciones con botones del sistema; selects y casillas propios; enlaces sin subrayado nativo; menú lateral sin barra visible; fechas de vigencia («11 dic 2026») y teléfonos («+502 4321 3191») legibles; un color de marca negro ya no tiñe botones. Fase 4 hecha (17/12/2026): se revisaron por captura Vender, Productos, Planes, Caja, Gastos, Reportes, Empleados, Ajustes y WhatsApp en claro y oscuro; las tarjetas de formulario tienen tipografía única, el botón de enviar ya no lleva contorno lima, WhatsApp Business oficial usa encabezado y píldora de estado, y los rangos de fechas de Reportes salen legibles. Los estados vacíos, los avisos y las tablas ya heredaban el sistema. Regla: `--accent` es texto legible; el relleno lima es `--accent-strong`. Además, tablas del teléfono apiladas en Entrada, Membresías, Inicio y Reportes (sin desplazamiento lateral).
