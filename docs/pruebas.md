# Pruebas

## Recibos con marca, devoluciones y CSV — 23 de diciembre de 2026

- Recibo de cobro y de venta con logo y nombre del gimnasio, dirección y WhatsApp publicados, número corto (`C-…` cobro, `V-…` venta), cliente, método, quién atendió, detalle, total, compensaciones y neto. Mantiene «Recibo interno · No es factura fiscal FEL».
- «Imprimir o guardar PDF» usa el mismo diseño; al imprimir se ocultan el menú inferior y el bloque de devoluciones (las devoluciones salen dentro del recibo). «Descargar imagen» (`/api/payments/[id]/receipt` y la nueva `/api/sales/[id]/receipt`) genera un PNG con `next/og` y el logo pasado a PNG con `sharp`, sin dependencias nuevas. Reemplaza el `.txt`. Solo hay recibo de lo confirmado; STAFF solo ve el que registró (igual que antes).
- «Anulaciones y devoluciones»: estado visible (sin devoluciones / parcial / total / anulado), tres totales (original, reintegrado, neto), historial con motivo, unidades y quién lo hizo, y botón «Registrar…» en lugar del triángulo.
- CSV: fechas DD/MM/AAAA, teléfonos con formato, filas ordenadas (socios por apellido, productos por categoría, gastos y pagos por fecha), pagos con hora, código, referencia y quién registró, y nombre de archivo `slug-lista-AAAA-MM-DD.csv`.
- Excel (.xlsx): botón «Exportar Excel» en Socios, Productos, Gastos y Pagos (`?format=xlsx`). Título con el gimnasio y la fecha, encabezado de color, fila fija, filtros, anchos a la medida y montos como número con formato «Q». El texto se guarda como cadena, nunca como fórmula. Se generó con `src/lib/xlsx.ts` (zip sin compresión, sin dependencias) y se abrió en Excel real para comprobar hoja, formato y filtros. El CSV sigue para otros sistemas.
- Pruebas: typecheck, lint, format:check, unitarias 67/67 y build en verde; las de interfaz se actualizaron al nuevo recibo (PNG, totales y estado).
- Sin verificar: impresión en una impresora real y cómo se ve el PNG al abrirlo en WhatsApp de un teléfono.

## Calidad: la interfaz ya no consulta la base — 23 de diciembre de 2026

- 27 páginas y acciones y 3 componentes de servidor movieron sus consultas a `src/services/`. Las consultas se copiaron tal cual, con los mismos filtros, y no cambió ningún resultado.
- Las lecturas solo para ADMIN (promociones, inventario, empleados, ajustes, transferencias y WhatsApp oficial) verifican el rol también en el servicio con `assertAdmin`.
- `tests/ui-data-boundary.test.ts` falla si una página o componente vuelve a importar `@/lib/db`.
- Node fijado en `26.x`, que es lo que usa Vercel y el equipo local. Antes era `>=24`, que se actualizaba solo de versión mayor.

## Prioridad alta de la revisión senior — 23 de diciembre de 2026

- Base local: respaldo `backups/mastergym-2026-12-23T15-45-01-127Z-c84b0137.dump` y luego `db:migrate`; quedan 31 de 31 migraciones.
- `/api/health` recorre la misma unión Sesión → Gimnasio que valida cada sesión, en vez de solo contar gimnasios. Ese conteo respondía «ok» durante la caída del 22/12.
- Vigilancia: `.github/workflows/health.yml` consulta `/api/health` de producción cada 30 minutos con 3 intentos. Si falla, la ejecución queda en rojo y GitHub avisa por correo. No usa secretos. No verificado hasta que corra en GitHub.
- Supabase (lectura): plan gratuito, sin respaldos descargables, 15 MB y 0 permisos de tabla para `anon` y `authenticated`. La Data API no expone tablas, aunque falta apagarla en el panel.
- Bloqueado: el respaldo real de la nube y su restauración necesitan `.env.backup` con la conexión y la clave del propietario.

## Incidente: producción sin migrar — 22 y 23 de diciembre de 2026

- Desde el despliegue del bloque 4 (22/12, 18:31 UTC), toda pantalla con sesión fallaba en Vercel: `Gym.publicPageEnabled does not exist` (11 errores registrados). Causa: Vercel publica el código pero no migra Supabase, y la sesión leía el gimnasio con todas sus columnas. A Supabase también le faltaba `20261216000100_passkey_login_without_gym`, que rompía el inicio con rostro o huella sin gimnasio.
- Corrección en la base (con tu autorización): se aplicaron las dos migraciones pendientes en Supabase y se registraron en `_prisma_migrations` con el mismo checksum que calcula Prisma; quedan 31 de 31. `Gym` conserva RLS.
- Corrección en el código: `GYM_ACCESS_SELECT` (`src/lib/license.ts`) y lecturas de `Gym` con columnas explícitas en sesión, inicio de sesión, rostro o huella, portal del socio y WhatsApp oficial. `tests/gym-select.test.ts` falla si alguien vuelve a leer el gimnasio completo.
- Barrera nueva: `scripts/check-migrations.ts` corre dentro de `npm run build` y, solo en producción de Vercel, detiene la publicación si a la base le falta alguna migración del repositorio (no migra nada). Probada en local con `FORCE_MIGRATION_CHECK=1`: sin Vercel no hace nada (salida 0) y contra una base atrasada lista las migraciones que faltan (salida 1). No verificada aún en un build real de Vercel.

## Identidad: ícono, manifiesto y color de tema — 22 de diciembre de 2026

- Con «MASTER GYM» como nombre comercial se eligió el concepto 2 (mancuerna) entre tres. Se engrosaron barra y discos para que se lea a 32 px; a 16 px queda como un bloque lima con una forma oscura reconocible.
- Nuevos: `icon.svg`, `apple-icon.png`, íconos PWA, `manifest.ts`, `themeColor` claro/oscuro y `BrandMark` en el menú y el acceso (reemplaza la mancuerna genérica de lucide). `tests/e2e/identity.spec.ts` comprueba sin sesión: ícono SVG, ícono de iPhone, manifiesto con íconos `any` y `maskable` que responden 200 como PNG, enlaces de ícono y dos `theme-color` en `/login`.
- Sin verificar: instalación real como aplicación en un iPhone o Android; el aspecto de los íconos en la pantalla de inicio de un teléfono.

## Bloque 5 de skills: SEO y SEO para IA — 22 de diciembre de 2026

- `robots.txt` (permite solo `/g/`, el resto del CRM queda cerrado y con `noindex`), `sitemap.xml` (una entrada por página publicada, solo slug y fecha), canónica, título absoluto y Open Graph por página, JSON-LD `ExerciseGym` con dirección, teléfono, mapa y ofertas con precio en GTQ, sección de preguntas frecuentes y `/g/[slug]/llms.txt`. Todo sale de `src/lib/public-page-seo.ts` y de los mismos registros que la página; sin dato no hay línea ni propiedad, sin reseñas ni valoraciones.
- `tests/public-page-seo.test.ts` (4 pruebas: mismos precios en preguntas, JSON-LD y llms.txt; nada inventado sin datos; WhatsApp inválido no rompe; el JSON-LD no puede cerrar `<script>`) y ampliación de `tests/e2e/public-page.spec.ts` (precio de la base = página = JSON-LD = llms.txt, canónica, robots, sitemap con y sin publicar, 404 de llms.txt al apagar).
- `typecheck`, `lint`, `npm test`, `build`, `--simple-ui` (34) y suite completa en verde.
- Límites: no hay imagen para redes (el logo es privado); el horario es texto libre, por eso no se publica como `openingHoursSpecification`. En `vercel.app` el posicionamiento será débil: hace falta dominio propio y `APP_URL` con ese dominio. El perfil de Google Business lo crea el dueño. Ninguna IA garantiza citar la página.

## Bloque 4 de skills: página pública del gimnasio — 22 de diciembre de 2026

- Migración nueva `20261222000100_public_gym_page` (6 columnas en `Gym` con valor por defecto y un `CHECK` de mapa `https`), aplicada por el runner a una base temporal. Ruta `/g/[slug]`, panel «Página pública» en Ajustes (ADMIN), servicio con Zod, auditoría y control de versión.
- `tests/public-page.test.ts` (limpieza de texto y mapas) y `tests/e2e/public-page.spec.ts`: apagada → 404; el mapa `http` se rechaza; ADMIN publica; la página anónima muestra descripción, horario, dirección, plan activo con «Q 1,234.50» y enlace de WhatsApp; no muestra el plan inactivo, el nombre ni el teléfono de un socio; es `index, follow`; deja una auditoría con solo el estado; al apagarla vuelve a 404.
- `typecheck`, `lint`, `format:check`, `npm test`, `build`, `--simple-ui` (34 aprobadas) y suite completa (31 aprobadas, 28 omitidas) en verde. Una corrida intermedia falló en `customers-ui › enviar QR por WhatsApp` mientras otra sesión editaba `qr-whatsapp-share.tsx`; con esos cambios ya asentados pasó. Captura de la página pública revisada (contraste del botón y pesos de títulos corregidos).
- Sin hacer: logo público (el logo sigue privado), sitemap, JSON-LD, `llms.txt` y dominio propio (bloque 5).

## Axe (accesibilidad automática) — 22 de diciembre de 2026

- Con tu permiso se añadió `@axe-core/playwright` como dependencia de desarrollo. `tests/e2e/axe.spec.ts` revisa con axe-core las reglas WCAG 2.0/2.1/2.2 A y AA en el acceso y en 18 pantallas del panel, en claro y oscuro, a 1440 y 390 px, y está incluido en `--simple-ui`.
- Resultado: una sola violación real (WCAG 2.5.3, el botón de la paleta tenía un nombre accesible que no contenía su texto visible). Ahora se llama «Buscar o ejecutar… Ctrl K». `command-palette.spec.ts` lo busca por ese nombre.
- La suite `--simple-ui` queda con 32 aprobadas y 1 fallo ajeno a este cambio: `customers-ui.spec.ts › enviar QR por WhatsApp`, que depende de `qr-whatsapp-share.tsx`, un archivo con ediciones sin terminar de otra sesión de trabajo (no se tocó ni se incluye aquí).

## Bloque 3 de skills: guías de interfaz — 22 de diciembre de 2026

- Dinero en pantalla: nuevo `formatMoney` (`src/lib/format.ts`) que agrupa miles («Q 1,234.50»), redondea a 2 decimales sobre el texto decimal (sin coma flotante) y conserva el signo («Q -12.35»). Sustituye los `toFixed(2)` y los «Q {valor}» sueltos en 25 pantallas y componentes. CSV, comprobantes, auditoría y valores de campos de formulario no cambian. `tests/format-money.test.ts` lo prueba.
- Celular: `touch-action: manipulation` en controles y `overscroll-behavior: contain` en paneles y menú.
- Formularios: aviso del navegador al cerrar o recargar con cambios sin guardar (`useUnsavedChanges`) en Inscribir socio, Producto, Gasto y los formularios de registro. Teléfonos de socios con `autocomplete="off"` (son datos de otra persona).
- Imágenes: las de `next/image` ya llevan ancho y alto; las dos vistas previas locales no se tocaron.
- `typecheck`, `lint`, `npm test`, `build`, suite completa (30 aprobadas, 27 omitidas) y `--simple-ui` en verde.
- Sin hacer: `@axe-core/playwright` (requiere tu permiso por ser dependencia nueva), barreras automáticas de foco y de nombre accesible, y revisión visual de cada pantalla con miles.

## Bloque 2 de skills: menos relleno genérico — 22 de diciembre de 2026

- Acceso: se retiran las tres tarjetas de beneficios y el resplandor del panel; queda marca, titular y una frase. Menú lateral: fuera la tarjeta «Espacio del gimnasio» (repetía el nombre de la ruta de navegación), la etiqueta «MASTER GYM CRM v0.1» y el pie «Tu equipo, conectado / GTQ · America/Guatemala». Se eliminó el CSS de esos elementos (30 reglas).
- Textos: «MANAGEMENT SYSTEM» pasa a «Sistema de gestión»; el título de Inicio y la ruta de migas dicen «Inicio» en lugar de «Dashboard». Se quitan las etiquetas «ADMINISTRACIÓN», «TIENDA Y INVENTARIO» y «ADMINISTRACIÓN · ANÁLISIS» sobre los títulos de Ajustes, Productos y Reportes.
- Reportes: la tarjeta «Ingresos netos» repetía la cifra del resumen financiero; ahora se llama «Ingresos con tus filtros» porque es la que sí cambia con empleado, método y búsqueda. `auth.spec.ts` espera ese nombre.
- `typecheck`, `lint`, `format:check`, `npm test`, `build`, `--simple-ui` (32) y suite completa (30 aprobadas, 27 omitidas) en verde. Primera corrida completa falló por el nombre de la tarjeta; corregido y repetido. Capturas de Reportes, acceso y Inicio en teléfono revisadas.
- Sin verificar: el resto de pantallas una por una con estos cambios.

## Bloque 1 de skills: tipografía y color de marca — 22 de diciembre de 2026

- Fuentes variables (un archivo por familia). 35 tamaños y 11 pesos fuera de escala ajustados al valor más cercano (diferencia máxima de 2 px; los pesos conservan lo que ya se mostraba). Nuevo `tests/type-scale.test.ts`.
- Color de marca en OKLCH: `readableBrand` y `readableBrandOnDark` conservan tono; se retira la mezcla con blanco en oscuro de `globals.css`. `tests/gym-brand.test.ts` amplía a 125 colores. `gym-brand.spec.ts` espera ahora `light-dark(#2255AA, <aclarado>)`.
- `typecheck`, `lint`, `format:check`, `npm test` (59), `build`, suite completa (30 aprobadas, 27 omitidas) y `--simple-ui` (32) en verde. Capturas de Socios (claro) y Ajustes con marca azul marino (oscuro) revisadas.
- Sin verificar: otras pantallas con la nueva escala una por una; solo se revisaron las capturas indicadas y las pruebas de desborde y contraste. Logo (espera el nombre comercial) y migración de los 532 hex heredados quedan para el bloque 2.

## Bloque 0 de skills: dos correcciones — 22 de diciembre de 2026

- Las pruebas de contraste y móvil ya no revisan el esqueleto de Inicio (`DashboardSkeleton`, clase `.ui-skeleton-stack`). La prueba de marca oscura usa azul marino `#1E3A8A` y mide las minigráficas (≥ 3:1). La minigráfica usa `--accent` en vez del color crudo.
- `typecheck`, `lint`, `format:check`, `npm test`, `build` y `--simple-ui` (32 aprobadas) en verde. Con los datos de prueba Inicio no dibuja minigráficas (no hay cobros), así que esa medición no tuvo trazos que revisar; la suite completa no se repitió (no se tocó lógica de servidor).

## Ingreso con rostro o huella (passkeys) — 16 de diciembre de 2026

- Passkeys fuera del grupo de módulos congelados; botón en el ingreso (solo si el navegador admite WebAuthn) y activación en Mi cuenta. El desafío de ingreso nace sin gimnasio (migración que vuelve opcional `PasskeyChallenge.gymId`) y la credencial identifica la cuenta. Límite por IP.
- Pruebas: integración de passkeys (desafío sin gimnasio, un solo uso, límite por IP) y E2E con autenticador virtual (registro, ingreso con el botón, quitar). Se corrigieron tres E2E cuyo botón de ingreso coincidía con el nuevo y el color de marca sin envoltura cuando ya contrasta.
- No verificado: un teléfono real con rostro o huella (el autenticador virtual no lo sustituye) ni la migración en Supabase.

## Respaldo de la base en la nube — 16 de diciembre de 2026

- `backup:cloud` lee `BACKUP_DATABASE_URL` de `.env.backup` con TLS, respalda solo `public`, cifra y copia; restaurar sigue limitado a localhost. `schedule-backup.ps1 -Cloud` prepara la tarea diaria.
- Hallazgo corregido: el volcado de solo `public` fallaba al restaurar en una base nueva (el esquema ya existía).
- Aprobados: `typecheck`, `lint`, `npm test` (54) y `test:integration -- --cash-only` (restauración en modo nube, normal y cifrada, en clúster temporal); vista previa de la tarea; sin configuración el comando falla sin mostrar datos.
- No ejecutado: respaldo real contra Supabase ni instalación de la tarea (faltan la conexión y la clave del propietario).

## Color de marca legible en claro y oscuro — 16 de diciembre de 2026

- Causa: un color de marca blanco o muy claro se usaba tal cual como texto y relleno; nombres, teléfonos y filtros quedaban invisibles sobre fondo blanco (contraste 1.00).
- Regla (`brandVariables`, `src/lib/gym-brand.ts`): en claro, el color se respeta si contrasta; si es claro con tono, se oscurece conservando el tono; si es casi blanco o gris muy claro, se ignora y se usa el verde de la paleta. En oscuro se usa el color original. El valor guardado no cambia.
- `tests/e2e/theme.spec.ts`: marca blanca, amarilla y sin marca, en claro y oscuro, pasando el cursor por filas, filtros, botones y menú en 6 pantallas. Contra el componente anterior falla con los textos invisibles.
- Aprobados: `format:check`, `typecheck`, `lint`, `npm test` (53), `build` y `test:integration -- --simple-ui` (23 E2E). No se ejecutó la suite completa ni se revisó en producción.

## Candados de la entrada (auditoría P1‑1) — 16 de diciembre de 2026

- `lockCheckIn` sustituye al candado del gimnasio solo en `registerAccess`. `tests/concurrency.integration.ts` añade una medición (20 socios simultáneos; en base local aislada, no es la nube) y una prueba de carreras.
- Medición p95: sin contención 232 ms antes y 165–167 ms después; con otra operación reteniendo el candado 2 s, 1 843 ms antes y 45–62 ms después.
- Carreras: una entrada lanzada mientras se cancela la membresía, se rota el QR o se archiva al socio espera la confirmación y se rechaza; no se crea ninguna visita.
- Aprobados: `format:check`, `typecheck`, `lint`, `npm test` (52, 1 omitida), `build` y `test:integration` completo sin fallos (28 E2E, 19 omitidos, respaldo/restauración).

## Reportes e Inicio agregados en SQL (auditoría P1‑2) — 16 de diciembre de 2026

- `src/services/reports.ts`: `reportMovements` arma en SQL los movimientos (cobros confirmados de membresías y productos, compensaciones en negativo) con los mismos filtros que `reportScope`. Totales, efectivo/transferencia, sin turno, reintegros, descuentos, turnos, empleados, días y los 10 productos se suman en PostgreSQL. Solo viaja la página visible (25 filas, orden por fecha y luego por id). `home-overview.ts` suma ingresos (mismos movimientos) y gastos por día y categoría en SQL. CSV, contratos de la pantalla y permisos sin cambios.
- Equivalencia: `tests/reports-legacy.ts` conserva la versión anterior solo como referencia. La prueba compara ambas en un gimnasio propio (membresías con y sin descuento, transferencia aprobada y pendiente, venta en efectivo y por transferencia, devolución parcial con artículos, anulación, dos turnos y dos empleados) con 12 filtros y la vista STAFF, y la paginación sobre 503 filas: idénticas. Inicio suma lo mismo que Reportes.
- Hallazgo: `contains` de Prisma no escapa `%` ni `_`. Se mantiene ese comportamiento para que pantalla y CSV coincidan.
- Aprobados: `format:check`, `typecheck`, `lint`, `npm test` (52, 1 omitida), `build` y `test:integration` completo, sin fallos: 28 E2E aprobados y 19 omitidos, más respaldo/restauración. La prueba intermitente del escáner pasó en ambas ejecuciones completas.

## Formateo con Prettier (auditoría G) — 16 de diciembre de 2026

- `prettier` 3.10.3 (desarrollo, versión exacta); `.prettierrc.json` (ancho 120, fin de línea automático) y `.prettierignore`. Scripts `format` y `format:check` solo para `ts/tsx/mjs`; fuera quedan Markdown, CSS, migraciones y `src/generated`. 283 archivos reformateados; líneas de más de 300 caracteres: de 194 a 5 (textos y plantillas que Prettier no parte). `tests/e2e/auth.spec.ts` necesitó una segunda pasada para estabilizarse.
- Aprobados: `format:check`, `typecheck`, `lint`, `npm test` (52, 1 omitida), `build`. `test:integration` completo: migración, seed, integración de base, caja, persistencia, respaldo/restauración y 27 E2E aprobados, 19 omitidos y 1 fallido.
- Fallido: `product-barcode.spec.ts` (foco del escáner al entrar a `/inventario`). Se reprodujo con `--barcode-browser` tanto con el formateo como con `HEAD` sin formatear (stash, build y misma prueba), así que no lo causa este bloque. Es la intermitencia ya registrada el 11/12; causa raíz pendiente.

## División de `operations.ts` (auditoría G) — 16 de diciembre de 2026

- `operations.ts` solo despacha: sesión, origen, manejador por nombre (`Map`, sin propiedades heredadas), errores públicos, revalidación y redirección. Las 28 operaciones pasan a `src/app/(workspace)/operation-handlers/` (`customers`, `money`, `inventory`, `settings`, ayudas de archivos en `shared`). Sin cambios en servicios, contratos de formularios, destinos ni rutas revalidadas.
- Aprobados: `typecheck`, `lint`, `npm test` (52, 1 omitida), `build` y `test:integration` completo (migración, seed idempotente, integración de base, persistencia tras reiniciar PostgreSQL, E2E de navegador, caja 14/14 y respaldo/restauración).

## Paleta de alto contraste (solo capa visual) — 16 de diciembre de 2026

- Capa final en `globals.css`: menú lateral verde bosque en ambos temas, canvas `#F4F5F7`/`#090B0E`, tarjetas radio 16 px, cabecera blanca, botón primario `#0E9F6E`, iconos de indicadores con tono semántico, tablas y entradas con los mismos tokens. Inicio: mini gráficas solo en Ingresos y Utilidad; «Vencen en 7 días» del panel pasa a tabla (Nombre, Vence, Monto = precio del contrato que vence, WhatsApp, Registrar pago → ficha del cliente). Sin cambios de consultas, rutas ni acciones.
- Aprobados: `typecheck`, `lint`, `npm test` (52, 1 omitida), `build` y `test:integration -- --simple-ui` (22, incluida `theme.spec`: contraste claro/oscuro y marca propia). Capturas revisadas: Inicio claro y oscuro.
- No verificado visualmente: la tabla de vencimientos con filas (la base de prueba no tiene vencimientos cercanos); suite completa sin `--simple-ui` no ejecutada.

## Paleta ejecutiva (solo capa visual) — 14 de diciembre de 2026

- Tokens nuevos al final de `globals.css` (canvas, tarjetas, menú/cabecera, bordes, texto, acento esmeralda); Inicio con 6 indicadores en 1/2/3 columnas y 20 px; iconos de indicadores monocromáticos; badges neutro/positivo; «MG» sólido e invertido en oscuro; barra lateral con desplazamiento fino. Extendido a acceso, recuperación, errores, portal del socio, diálogos, paneles laterales, paleta Ctrl+K, avisos y navegación móvil. Sin cambios de lógica, rutas ni datos.
- Aprobados: `typecheck`, `lint`, `npm test` (49 aprobadas, 1 omitida), `build` y `test:integration -- --simple-ui` (22, incluida `theme.spec`: contraste ≥ 3:1, consola y desborde a 390 px). Capturas revisadas: Inicio claro/oscuro, Inicio 390 px, Ajustes claro, Clientes 390 px y acceso oscuro.
- No verificado visualmente: la captura de marca propia en oscuro muestra el esqueleto de carga (la prueba de contraste de esa pantalla sí aprobó); suite completa sin `--simple-ui` no ejecutada.

## Cobro en efectivo con turno obligatorio (P1‑9) — 14 de diciembre de 2026

- `src/lib/cash-shift.ts`: `CASH_SHIFT_REQUIRED` en cobro de membresía, venta e inscripción (antes de crear el socio); las pantallas avisan y bloquean el botón. Sustituye la regla anterior que permitía «efectivo sin turno» (ver más abajo). Sin migraciones; los registros históricos no cambian.
- Aprobados: `typecheck`, `lint`, `npm test` (52), `build`, `test:integration` completo (28 E2E, 19 omitidas, respaldo/restauración incluidos) y `--simple-ui` (22). Las pruebas que cobraban en efectivo ahora abren turno; la integración verifica el rechazo sin turno sin tocar stock ni membresía.

## Auditoría, lote G: mantenibilidad — 14 de diciembre de 2026

- `assertAdmin` (17 servicios), `evidenceResponse` (comprobantes de pagos y ventas), configuración de WhatsApp memorizada, `todayGuatemala` con `Intl`. Sin cambio de comportamiento ni migraciones.
- Aprobados: `typecheck`, `lint`, `npm test` (52; nueva prueba de fecha en el cambio de día, `assertAdmin` y configuración memorizada que se renueva al cambiar la variable). `build`, `test:integration` completo (28 E2E aprobadas, 19 omitidas) y `--simple-ui` (22, incluido el menú ADMIN con Entrada y Vender y `theme.spec` en claro/oscuro y móvil).
- No hecho: Prettier (sería un diff masivo mientras otra sesión edita la misma carpeta) y división de `operations.ts`.

## Auditoría, lote F: errores y UX — 14 de diciembre de 2026

- `src/lib/form-operations.ts` (`formItems`, `affectedRoutes`); `(workspace)/error.tsx`, `global-error.tsx` y `error-state.tsx` con mensaje neutro y código de soporte; QR: enlace en el documento y `revokeObjectURL` diferido; menú ADMIN con Entrada y Vender.
- Aprobados: `typecheck`, `lint`, `npm test` (51; nueva prueba de `formItems` y del mapa de rutas). `build`, `test:integration` completo (28 E2E aprobadas, 19 omitidas) y `--simple-ui` (22, incluido el menú ADMIN con Entrada y Vender y `theme.spec` en claro/oscuro y móvil).
- No verificado: la descarga del PNG en Safari/Firefox reales (sin esos navegadores en la suite); el límite de error no tiene prueba automatizada que provoque un fallo.

## Auditoría, lote E: concurrencia — 14 de diciembre de 2026

- `lockGym` centraliza las 34 llamadas al candado del gimnasio con `lock_timeout` de 4 s local a la transacción; `DATABASE_POOL_MAX` (2–30). Sin migraciones ni cambios en reglas de dinero o stock.
- Aprobados: `typecheck`, `lint`, `npm test` (50; nueva prueba del pool), `test:integration -- --care-only` (nueva `tests/concurrency.integration.ts`: con el candado retenido 4,8 s, otro gimnasio no espera, la operación se rechaza «BUSY» entre 3,5 y 4,9 s sin escribir ni auditar, el reintento se aplica una vez y `lock_timeout` no queda en la conexión).
- `build` y `test:integration` completo aprobados (todas las suites de dinero, stock y caja; 28 E2E aprobadas, 19 omitidas). No medido: prueba de carga con tráfico real.

## Auditoría, lote D: rendimiento de lectura — 14 de diciembre de 2026

- Cobranza: `DISTINCT ON ("customerId")` en SQL y solo las candidatas (pendientes o fin ≤ 7 días); se elimina `take: 2000`. Reportes: Recharts con `next/dynamic` (`ssr:false`, esqueleto). Inicio: visitas agrupadas por día de Guatemala en SQL.
- Aprobados: `typecheck`, `lint`, `npm test` (49), `test:integration -- --care-only` (nueva prueba con 2 100 socios de relleno: vencido, pendiente y por vencer aparecen; renovado no), `build` (el chunk de Recharts de 416 KB ya no figura en la carga inicial de `/reportes`) y `test:integration` completo (incluye Inicio y Reportes; 28 E2E aprobadas, 19 omitidas).
- No hecho: sumas de cobros de Reportes en SQL (P1‑2 restante); siguen en la app con `Decimal` para no cambiar cifras sin una comparación dedicada.

## Auditoría, lote C: directorio de Clientes en el servidor — 14 de diciembre de 2026

- `src/services/customer-directory.ts`: búsqueda por palabras (nombre completo en varios campos) y por dígitos (teléfono/WhatsApp con espacios), filtros con las mismas reglas del estado de cada fila, conteos sobre todo el directorio y páginas de 50 con orden estable. Búsqueda, filtro, vista y página en la URL (recargar y volver atrás conservan la vista). Sin migraciones.
- Aprobados: `typecheck`, `lint`, `test:integration -- --care-only` (nueva `tests/customer-directory.integration.ts`: búsqueda, conteos por filtro incluida renovación que no queda «Por vencer», páginas disjuntas y parámetros acotados). `build` y `test:integration -- --simple-ui` (22 aprobadas; `customers-ui` amplía: filtro en la URL sobrevive a recargar, conteo real, «Mostrando 1–1 de 1», nombre completo y teléfono con espacio).

## Auditoría, lote B: WhatsApp robusto — 14 de diciembre de 2026

- Variables de plantilla obligatorias al encolar y revalidadas antes de enviar (FAILED sin llamar al proveedor); 429 reintenta con espera hasta 3 intentos en todos los orígenes; webhook ignora estados desconocidos sin rechazar el lote; WhatsApp de socios acepta 8 dígitos, 502 + 8 o «+» con código de país.
- Aprobados: `typecheck`, `lint`, `npm test` (49), `build`, `test:integration -- --whatsapp-only` (casos nuevos: variable vacía, número de variables, trabajo antiguo con variable vacía, 429 con espera y tope, estado «deleted» ignorado) y `test:integration` completo (28 E2E aprobadas, 19 omitidas). Una primera corrida completa tuvo 3 fallos `toBeHidden` mientras otra sesión cambiaba estilos en la misma carpeta; la repetición aprobó sin cambios de código.
- No verificado: envío real a Meta/Zernio (no se contactan proveedores en pruebas).

## Auditoría, lote A: límites de acceso y cabeceras — 14 de diciembre de 2026

- Límite por cuenta+IP (5), por IP (30) y techo por cuenta (100) en acceso y recuperación; IP solo de Vercel o `TRUSTED_IP_HEADER`. CSP con nonce por solicitud (`src/proxy.ts`) y HSTS con HTTPS. Sin migraciones.
- Aprobados: `typecheck`, `lint`, `npm test` (48; nuevas `tests/access-limits.test.ts`), `build`, `test:integration` completo (integración con nuevo caso «otra IP no bloquea al dueño / tope por IP»; 27 E2E aprobadas, 19 omitidas como antes) y `--simple-ui` (22, con nueva E2E de cabeceras: nonce distinto por solicitud, sin HSTS en http y manejador inyectado bloqueado; `theme.spec` sin errores de consola).
- No verificado: HSTS y `upgrade-insecure-requests` en el despliegue HTTPS real de Vercel; revisar las cabeceras tras el próximo despliegue.

## Acceso sin identificador de gimnasio — 14 de diciembre de 2026

- El acceso y la recuperación ya no usan identificador: el gimnasio sale de la cuenta (correo y contraseña, o correo y código). Si la misma clave abre cuentas en dos gimnasios, se rechaza.
- Se retiran `?gym=` y `NEXT_PUBLIC_DEFAULT_GYM_SLUG`. El portal del socio conserva su identificador.

## Rediseño del acceso — 14 de diciembre de 2026

- Pantalla en dos columnas; sin campo de identificador del gimnasio. Se envía oculto: `?gym=identificador`, si no `NEXT_PUBLIC_DEFAULT_GYM_SLUG`, si no `master-gym`. Autenticación, sesiones y redirecciones sin cambios.
- `typecheck`, `lint`, `npm test`, `build`, suite completa (27 aprobadas, 19 omitidas) y `--simple-ui` (21) aprobados. Nueva prueba `signin.spec.ts`: clave incorrecta, Enter, recuperación, claro, oscuro y 390 px.

## Revisión general tras los tres pasos — 14 de diciembre de 2026

- `db:validate`, `typecheck`, `lint`, `npm test` (44), `build`, suite completa (26 aprobadas, 19 omitidas) y `--simple-ui` (20) aprobados. Capturas ADMIN claro, oscuro y móvil revisadas.
- Corregido: las pruebas de contraste y móvil revisaban el esqueleto de carga en Inicio y Reportes; ahora esperan el contenido.
- Corregido: en la tabla de Clientes los botones se partían en varias líneas; quedan en una (solo WhatsApp con texto).
- Añadido: la cifra del periodo anterior del Inicio se comprueba contra la base, incluida la separación entre gimnasios.
- Vercel: el despliegue de producción de `a0344d9` está en estado READY (no se navegó el sitio publicado).

## Rendimiento y limpieza (paso 3) — 14 de diciembre de 2026

- Espera de 250 ms (`useDebounced`) en los filtros de Clientes, Cobranza y Vender (Enter en Vender sigue siendo inmediato); la paleta ya la tenía. Filas y tarjetas del directorio memorizadas.
- Tablero, envío por WhatsApp y actividad del socio se descargan al usarlos. Medido en Clientes: JavaScript inicial 729 → 726 KB; la mejora es mínima porque casi todo es la base de React y Next.
- Auditoría: sin imports ni variables muertas (`tsc --noUnusedLocals`), sin archivos huérfanos; se quitó la única clase CSS sin uso (`.topbar-search`). La pantalla de error ya tenía «Volver a intentar».
- `npm test` (44), `build`, suite completa y `--simple-ui` (20, sin desbordes en 390 y 1440 px) aprobados.
- **No medido**: tiempos de respuesta con miles de socios ni Core Web Vitals. Los skeletons siguen en las rutas sin `notFound()`; no son de dimensiones exactas en cada pantalla.

## Tablero por estado, acciones en lote y actividad (paso 2) — 14 de diciembre de 2026

- Clientes: tercera vista «Tablero» por estado (pendiente, vigente, por vencer, vencido, congelado, sin membresía) con conteo y suma de precios. Sin arrastrar: el estado sale de pagos y fechas; cada tarjeta ofrece cobrar, renovar/inscribir o avisar.
- Filtros nuevos «Nuevos hoy» y «Sin visitas 14 días». Selección (solo ADMIN, tabla y tarjetas): exportar CSV de lo seleccionado (`ids`, mismo control y auditoría) y archivar en lote (todo o nada, hasta 100, con confirmación y auditoría por socio).
- Actividad del socio en el resumen lateral (`GET /api/customers/[id]/timeline`, carga al abrir) y en la ficha: alta, membresías, pagos, WhatsApp preparado/declarado, congelaciones y visitas. STAFF ve solo sus cobros y mensajes. Las notas no tienen fecha y las ventas no se asocian a un socio: no aparecen.
- Corregido: en móvil el selector de vista estaba oculto y no se podía abrir el tablero.
- `npm test`, `build`, suite completa y `--simple-ui` (20, prueba nueva en 1440 y 390 px) aprobados; capturas revisadas.

## Acabado premium, tendencias y paleta Ctrl+K (paso 1) — 14 de diciembre de 2026

- Superficies claro/oscuro con borde fino y sombra suave; cabecera fija con efecto cristal.
- Inicio ADMIN: variación contra el periodo anterior (mismos días del mes anterior; mes completo en meses pasados) y mini gráfica en clientes nuevos, ingresos, gastos y utilidad. Sin base anterior no se muestra porcentaje; socios activos y por vencer no tienen tendencia porque no se guarda su historial.
- Paleta `Ctrl+K`/`⌘K` (también el buscador de la cabecera): socios y productos (`GET /api/search`, solo lectura, sesión y gimnasio), acciones y pantallas según rol; búsqueda con espera de 250 ms. «Enviar WhatsApp» solo abre la ficha; no envía.
- `npm test` (43), `build`, suite completa y `--simple-ui` (19, con prueba nueva de la paleta en 1440 y 390 px) aprobados; capturas claro/oscuro/móvil revisadas.
- **No verificado**: `⌘K` en un Mac real ni el efecto cristal en Safari.

## Pulido visual global — 11 de diciembre de 2026

- Tarjeta de envío del QR simplificada (22/12/2026): queda foto del QR, número, un botón «Enviar por WhatsApp» y «Cambiar mensaje» (tipo y texto, plegado); se quitan las etiquetas y textos de apoyo. El QR siempre viaja con el mensaje: en celular, hoja de compartir con imagen y texto juntos; en computadora, chat del número con el mensaje y el QR copiado (o descargado). Se probó y descartó la hoja de compartir en escritorio (en Windows suele no listar WhatsApp). El envío totalmente automático, sin elegir chat ni pegar, solo existe con la API oficial (plantilla aprobada con imagen), sigue sin configurar y no se activó. En celular, «Credencial y pagos» se abre sola al llegar con `#whatsapp` (enlaces «QR» de Clientes y recibo). Verificado en copia aislada del commit (otras ediciones sin terminar alteraban el árbol principal): typecheck, lint, format:check, build, suite completa 30 aprobadas/0 fallas/28 omitidas por bandera, interfaz 33/33 con axe; prueba temporal de celular, escritorio con y sin hoja de compartir y oscuro, con `share`, `window.open` y `wa.me` simulados, sin envíos reales.
- Envío rápido y acciones de socios (13/12/2026): el pedido citaba `UI_HANDOFF.md` y un backend de leads/órdenes/bandeja/Evolution/demo que no existen; por decisión del usuario solo se pulió lo existente. Botón «WhatsApp» en filas y tarjetas de Clientes, en su resumen y en «Vencen hoy o vencidos» de Inicio (solo con consentimiento, número y socio activo), con panel de 4 plantillas fijas editables; usa la preparación ya existente (PREPARED en Mensajes) y no envía solo. «Llamar» en Inicio; acciones de recepción con Cobranza y cuadrícula 2×2 en celular; guía de primer uso plegable; etiqueta de vencimiento corregida (antes decía «Vence hoy» para cualquier fecha dentro de 7 días); acciones de la tabla en dos filas (se recortaban: 0 px de desborde a 1440 y 1280). La barra inferior móvil ya existía. Único cambio fuera de UI: la consulta de Inicio lee además `communicationConsent` e `isActive`. Sin esquema, migraciones ni proveedores nuevos. Prueba temporal en base aislada con `window.open` simulado: celular, escritorio, oscuro y STAFF, sin errores de página. Lint, typecheck, unitarias 40/40, build, suite completa 24 aprobadas/0 fallas/19 omitidas por bandera, interfaz 18/18.
- Envío del QR por WhatsApp en un solo botón (13/12/2026): «Enviar por WhatsApp» reemplaza los tres pasos (abrir chat, compartir imagen, «Ya lo envié»). Celular: hoja de compartir con el PNG del QR y el mensaje juntos (pie de foto). Computadora: abre `wa.me` del número con el mensaje y copia el QR al portapapeles (si no se puede, lo descarga). Cada intento queda PREPARED; «Sí, anotar envío» aparece después y solo declara (MANUAL_REPORTED). Sin envíos reales ni proveedor nuevo; sin Evolution API ni modo demo; credenciales siguen en variables del servidor. El bloque «QR por WhatsApp» (envío oficial) se oculta si no está configurado y no tiene historial. Prueba temporal en base aislada con `navigator.share`, `window.open` y `wa.me` interceptados: celular (1 archivo image/png + texto), escritorio y oscuro (enlace `wa.me/50255123456?text=…`, portapapeles image/png); PREPARED→MANUAL_REPORTED en los tres. Lint, typecheck, unitarias 40/40, build, suite completa (24 aprobadas, 0 fallas, 19 omitidas por bandera), interfaz 18/18 (incluye la prueba actualizada de envío) y `--qr-whatsapp-browser` 1/1.
- Inicio en celular y auditoría de tonos (13/12/2026): datos en la base temporal aislada (5 socios, 4 cobros, 2 vencen hoy, 1 venta, 1 gasto, turno abierto). Auditoría automática de contraste WCAG (texto sobre su fondo real, Playwright) en Inicio, Clientes, Cobranza, Pagos, Reportes, Ventas y Caja, en celular claro/oscuro y escritorio oscuro: única falla, botón «WhatsApp» de Inicio (3.45:1 claro, 2.0:1 oscuro); corregido a blanco sobre acento fuerte (respeta la marca del gimnasio), 0 fallas tras el cambio. Revisión de diseño 21st (`check`): sin hallazgos. Tonos: enlaces y botones secundarios del tablero («Cobrar», «Abrir tienda», «Venta en 1 clic», iconos de tienda) pasan del verde del tema anterior al acento; los verdes de estado «ok» se conservan. Celular: Caja y «Vencen hoy» suben antes de la gráfica y el calendario; estados vacíos más compactos; la gráfica muestra un número de día de cada cinco. Fechas de las listas de Inicio en formato «13 dic 2026» (antes «2026-12-13»). Sin desbordamiento. Lint, typecheck, unitarias 40/40, build, suite completa (24 aprobadas, 0 fallas, 19 omitidas por bandera), interfaz 18/18 y `--expenses-browser` 1/1.
- Ventas y Gastos revisados con datos en la base temporal aislada (4 productos, uno agotado; 2 ventas confirmadas, carrito con 2 productos; 3 gastos, uno anulado), en celular 390 px claro/oscuro y escritorio; también recibo de venta y Productos. En celular, «Últimas 50 ventas», «Últimos 50 movimientos» de inventario y la tabla de gastos pasan a filas tarjeta (`stack`); antes la fecha se partía letra por letra o la descripción quedaba cortada. Sin desbordamiento horizontal. Lint, typecheck, build, suite completa (24 aprobadas, 0 fallas, 19 omitidas por bandera), interfaz 18/18, `--expenses-browser` 1/1, `--barcode-browser` 1/1 y `--sales-only` sin fallas.
- Reportes y Pagos revisados con datos en la base temporal aislada (2 cobros en efectivo, 1 transferencia pendiente con comprobante, 1 solicitud por cobrar, 1 venta de 3 unidades, 1 gasto y 1 cierre con faltante), en celular 390 px claro/oscuro y escritorio; también recibo, detalle de transferencia y Cobranza. En celular: historial de Pagos y tablas «Detalle de movimientos» y «Cierres del período» de Reportes como filas tarjeta (`stack`) con etiquetas (`data-label`); el importe de «Transferencias» ya no se sale de su tarjeta (renglón de desglose con salto). Escritorio sin cambios visibles. Sin desbordamiento horizontal de página. Lint, typecheck, unitarias 40/40, build, suite completa (24 aprobadas, 0 fallas, 19 omitidas por bandera), interfaz 18/18 y `--expenses-browser` 1/1.
- Caja y Clases revisadas con datos (turno con una entrada y una salida; clase con 3 reservas, una con asistencia), creados en la base temporal y retirados al terminar, en celular 390 px claro/oscuro y escritorio. En celular, «Movimientos extra del turno» y las reservas de la clase pasan a filas como tarjeta (`stack`) en vez de desplazarse de lado; tipo de movimiento y estado de reserva como `Pill`; «Responsable» y «Fecha» llevan etiqueta (`data-label`) en celular; el texto largo se parte en líneas; se oculta el «—» de reservas sin acción en celular. Sin desbordamiento horizontal en las 6 capturas. Lint, typecheck, build, suite completa e interfaz 18/18.
- Tablas unificadas: `DataTable` (`src/components/data-table.tsx`) envuelve las 20 tablas de 13 pantallas (contenedor desplazable con nombre accesible y foco por teclado; variantes `card`, `stack` para celular y `compact`). Caja y Clases dejan su marcado propio (`record-table`, `section.table-scroll`). Membresías vacía ya no muestra encabezados sin filas, como Pagos y Ventas. Comparación píxel a píxel de 11 pantallas en escritorio, celular y oscuro: 31 de 34 idénticas, solo cambia Membresías vacía. Lint, typecheck, unitarias 40/40, build, suite completa (24 aprobadas, 0 fallas, 19 omitidas por bandera), interfaz 18/18, `--expenses-browser` 1/1 y `--sales-only` sin fallas.
- Etiquetas unificadas: `Pill` (`src/components/status-pill.tsx`) es la única etiqueta; reemplaza las clases `pill` sueltas (30 usos en 13 archivos), el componente `Badge` (eliminado, 9 usos en Ajustes e Inicio) y `state-pill` (vista previa de producto). Con punto para estados; sin punto (`dot={false}`) para conteos o si ya lleva icono. Comparación píxel a píxel: solo cambian Ajustes e Inicio (las demás pantallas idénticas). Suite completa e interfaz 18/18.
- `MetricCard` extendido (variante botón con `aria-pressed`, enlace, píldora y tonos cian/violeta) y aplicado en Gastos (3), Cobranza (4; «Transferencias por aprobar» es enlace a Pagos) e Inicio (6 tarjetas que seleccionan el detalle). Gastos: el encabezado accesible pasa de «Total vigente: Q …» a «Gastos vigentes del período: Q …» (prueba de gastos actualizada). Se retiró el CSS de `kpi-mini`, `kpi-strip` y `home-card`. Capturas antes/después en escritorio, celular y oscuro; suite completa, interfaz 18/18 y `--expenses-browser`.
- Tarjetas de cifras unificadas: nuevo `MetricCard`/`MetricRow` (`src/components/metric-card.tsx`) en Reportes (5 del resumen) y en «Ingresos, gastos y utilidad» (4, también en Inicio). Mismas cifras y textos; «Estado de membresías» pasa a «Membresías activas» con vencidas y clientes nuevos en la nota. El encabezado accesible conserva «Ingresos netos: Q …». Se retiró el CSS anterior (`report-metric*`, `fin-profit`…). Capturas antes/después en escritorio, celular y oscuro; suite completa y 18/18 de interfaz.
- Revisión integral en navegador (prueba temporal, 19 rutas ADMIN a 1440 y 390 px): sin errores de JavaScript, sin desbordes horizontales; `/pagos/nuevo` sin membresía responde 404 por diseño. Empleados y la búsqueda de Ventas usan `EmptyState` con indicación de qué hacer. Suite completa: 24 aprobadas, 19 omitidas (requieren bandera propia), 0 fallas; interfaz 18/18.
- Limpieza de código: se eliminaron `activity-chart.tsx` y `commercial-summary.tsx` (sin importaciones), `activityLabel` y el tipo `ReportFilters` sin uso, 106 reglas CSS de 36 clases que ninguna pantalla usa y 211 declaraciones CSS siempre anuladas por una regla posterior con el mismo selector (se conservan los respaldos de `light-dark`, `color-mix` y similares). Verificado con comparación píxel a píxel de 40 capturas (13 pantallas + acceso, escritorio, celular 390 px y tema oscuro): idénticas antes y después.
- Lector de código de barras: en Ventas, si el cursor no está en un campo de texto, lo que «teclea» el lector se redirige al campo de escaneo (cubierto en `--barcode-browser`). Causa raíz corregida: los esqueletos de carga de Clientes, Productos, Pagos y Ventas cubrían también las páginas de detalle, y un registro ajeno respondía 200 en vez de 404 (la prueba de etiquetas ya fallaba por eso). Las listas y sus esqueletos pasaron a un grupo de rutas `(lista)`; las URL no cambian.
- Venta más rápida: en Ventas, Enter en el buscador agrega al carrito el producto con SKU exacto o el único resultado y limpia la búsqueda; el tope de stock y el resto de reglas siguen en el servidor y en `setQuantity`. Cubierto en la prueba «inventory product entry and cash sale» (`E2E_GREP`). La confirmación de efectivo recibido sigue siendo obligatoria.
- Mejoras: acciones de Clientes con texto corto (Llamar, Renovar, QR, Resumen, Perfil; el nombre accesible no cambia); mensajes de WhatsApp del QR más cortos y textos de la tarjeta de envío simplificados (el envío sigue siendo manual y nunca se probó contra WhatsApp real); botones de Reportes con relleno horizontal. Sin cambios de lógica de negocio.
- Dashboard y Clientes revisados en celular con capturas (lista, renovar, inscribir): sin desbordes ni cortes; solo se acortó el texto de ayuda de los buscadores de Clientes, Productos y Cobranza porque se cortaba a 390 px.
- Cierre de pendientes visuales: el selector nativo de archivo (logo, foto de producto) tiene botón con estilo y texto en una línea, y los campos de formularios en cuadrícula ya no suman margen doble (se verificó con captura en Ajustes, 390 px).
- Ventas, Planes y Ajustes revisados en celular con capturas: Ventas y Planes sin cambios; la tabla «Equipo del gimnasio» de Ajustes se muestra como tarjetas (`stack-table`) porque la columna Rol se cortaba. Pendiente menor: la separación entre campos de formularios en celular sigue algo amplia y el selector nativo de archivo se ve cortado.
- Inicio y Productos revisados en celular (390 px) con capturas: indicadores de Inicio en dos columnas compactas, vista previa de «Agregar producto» compacta (antes ocupaba un tercio de la pantalla) y fila Nombre/Precio del producto en cuadrícula. Los datos de producto de la captura eran de prueba, en una base temporal.
- Caja, Empleados y Gastos revisados en escritorio con capturas: el resumen de tarjetas desplegables ocupa todo el ancho (la línea bajo «Nuevo empleado» quedaba corta) y los chips con icono (método de pago del gasto) alinean icono y texto. La tarjeta «Gastos vigentes del período» muestra solo el importe; «Total vigente:» queda como texto para lectores de pantalla (la prueba de gastos lo comprueba por nombre accesible).
- Aviso de conflicto extendido: componente compartido `ActionError` en los 10 formularios que usan `operationAction` (cliente rápido, producto, venta, promoción, solicitud de membresía, gasto, compensación, escáner de inventario, cobranza y formularios genéricos). Los formularios completos no conservan lo escrito tras un error (React restablece los campos sin control), por eso su texto pide recargar y repetir el cambio. Prueba nueva con un plan editado mientras otra persona lo cambió; suite 18/18 en tres corridas. Los formularios que usan otras acciones (portal del socio, clases, rutinas, acceso) no devuelven `code` y conservan su mensaje simple.
- Edición en línea con conflicto de versión: `operationAction` devuelve además `code`; `InlineEdit` muestra «Este dato cambió mientras lo editabas», conserva el texto escrito (con botón de copiar) y ofrece «Recargar la página». Prueba nueva en `customers-ui`; suite 17/17 en tres corridas. Hallazgo: React restablece el campo tras un error, por eso el borrador se guarda aparte.
- Prueba intermitente de notas (`customers-ui`): causa hallada, era una carrera de la prueba (editaba antes de que llegara la página redirigida tras el primer guardado y enviaba la `version` anterior; el bloqueo optimista la rechaza). Reproducida con 2,5 s de retraso (0/6 aprobadas) y resuelta esperando la respuesta del guardado (6/6). No era defecto del componente ni de `loading.tsx`.

- Solo presentación: capa final de diseño en `globals.css` (ritmo de espaciado, tarjetas, avisos), `Toaster` con botón de cierre y 8 esqueletos de carga nuevos (módulos ocultos excluidos: un `loading.tsx` cambiaba su 404).
- Caja, Empleados, Pagos y Gastos revisados en celular con capturas: solo «Solicitudes por cobrar» de Pagos necesitaba ajuste (tarjetas con `stack-table`). Las demás tablas conservan desplazamiento horizontal porque sus celdas no se entienden sin encabezado.
- Celular (390 px): las acciones de fila ya no dependen del hover (invisibles en táctil) y se muestran siempre. Cobranza en celular: cada fila se muestra como tarjeta (clase `stack-table`, solo CSS). Reportes en celular: tarjetas de resumen en una columna (≤520 px) con importes sin partir.
- Reportes, Ajustes y Cobranza revisadas con capturas: bloques de Reportes con separación uniforme (la nota de pendientes ya no se encima), párrafos de Ajustes separados de sus campos, selector de color acotado y acciones de Cobranza alineadas a la derecha.
- Ventas, Planes, Empleados y Caja revisadas con capturas: títulos recuperan el espacio entre palabras, Caja usa estado vacío con icono (sin tarjeta doble) y los formularios en celular reducen su separación. Pendiente: la separación entre campos en celular sigue algo amplia.
- Productos y Clientes: márgenes sueltos neutralizados (la cuadrícula da el espaciado), tarjetas de producto con indicador de apertura, botón «Nuevo producto» a todo el ancho en celular y rótulos de panel con espaciado corregido; paneles revisados con capturas.
- Verificado: typecheck, lint, pruebas unitarias, build y `--simple-ui` (16 aprobadas) con capturas de escritorio y celular revisadas. Un desborde en Reportes (celular) detectado y corregido. La prueba de notas en línea de `customers-ui` falló de forma intermitente en 2 de 6 corridas (pasos distintos) y pasó sin cambios; causa no determinada.

## Restablecer acceso del administrador — 11 de diciembre de 2026

- Nuevo modo `gym:manage -- reset-admin`. Probado en `licensing.integration` (contraseña corta rechazada, correo inexistente rechazado, cambio de contraseña y correo, auditoría). Suite completa: 24 E2E aprobados; typecheck y lint aprobados. No ejecutado contra Supabase por el asistente.

## Publicación en Vercel y Supabase — 11 de diciembre de 2026

- Despliegue de producción `dpl_4yJ4bGueGdqLTkimeS2vogn75eh2` (commit `7d34661`): compilación correcta, estado READY, sin errores ni advertencias en los registros de ejecución.
- Supabase: 29 migraciones, RLS en las 42 tablas, sin avisos de seguridad de nivel WARN. Revisado por el conector, solo lectura.
- Inicio de sesión del administrador en producción: probado por el propietario, entró. Ninguna otra función se probó en producción.
- No verificado: flujos de cobro, venta y entrada en producción, WhatsApp real, respaldos programados y restauración desde Supabase.

## Endurecimiento de funciones para Supabase — 11 de diciembre de 2026

- Migración `20261211000200_harden_functions`: fija `search_path` en dos funciones de protección del historial y retira EXECUTE de `public.rls_auto_enable()` (solo existe en Supabase) a `PUBLIC`, `anon` y `authenticated`.
- `db:validate`, `typecheck` y `lint` aprobados. Suite de integración completa: 24 E2E aprobados y respaldo/restauración aprobados; `rls.integration` comprueba también el `search_path`.
- No verificado: el REVOKE sobre `rls_auto_enable` (no existe en el clúster local). **Aún no aplicada a Supabase.**

## Migración RLS para Supabase — 11 de diciembre de 2026

- Migración aplicada en el clúster temporal; `db:validate` aprobado. Nueva prueba `rls.integration` aprobada: ninguna tabla pública sin RLS y la aplicación sigue leyendo con el rol propietario.
- Suite completa: 4 ejecuciones seguidas fallaron en `product-barcode.spec.ts` (foco del escáner en `/inventario`), con y sin esta migración. Una ejecución posterior, sin cambiar código, pasó: aislada (`--barcode-browser`, el foco llega ~1.5 s después de cargar) y completa (24 E2E aprobados, respaldo/restauración aprobado). Causa raíz no identificada; se trata como intermitente y se vigilará.
- No verificado: Supabase real (roles `anon`/`authenticated` no existen en el clúster local).

## Skeletons de carga y truncado con tooltip — 10 de diciembre de 2026

- `PageSkeleton` (`src/components/page-skeleton.tsx`) como `loading.tsx` en dashboard, reportes, caja, gastos, cobranza y notificaciones; respeta `prefers-reduced-motion`. Truncado con elipsis en celdas de tablas y nombre con tooltip en el directorio.
- Decisión: **no** hay `loading.tsx` global. Con streaming, `notFound()` respondía 200 en los módulos ocultos (falló `simple-ui` en `/rutinas`); se retiró para conservar el 404 probado. Tampoco en rutas con `[id]`.
- `build`, `npm test` (40), suite completa (24) y `--simple-ui` (16) aprobados. No se midió visualmente el skeleton (carga demasiado rápida en local).

## Enviar QR por WhatsApp desde Clientes (envío asistido) — 10 de diciembre de 2026

- Ficha del cliente: sección «Enviar QR por WhatsApp» (también acceso rápido en la fila y en el panel del directorio). Bienvenida o reingreso (por defecto: reingreso si ya tuvo una membresía pagada vencida; editable), mensaje con nombre, gimnasio y vigencia, y tres pasos: abrir el chat del número del cliente (`wa.me`, registra un `AssistedMessage` PREPARED), adjuntar la imagen del QR con la hoja de compartir del teléfono (o descargarla) y «Ya lo envié» (MANUAL_REPORTED: lo declara el empleado, WhatsApp no lo confirma).
- Reglas: requiere cliente activo, consentimiento, número válido y QR emitido; el texto nunca contiene el token del QR; el sistema no envía nada por sí solo. Reutiliza `prepareMessage`/`updateMessage` (idempotencia y auditoría). Sin migración.
- Al terminar una inscripción o un cobro confirmado, el recibo (`/pagos/[id]`) muestra el mismo asistente con la vigencia en el mensaje; no se imprime. Lógica compartida en `src/services/qr-share.ts` (solo lectura, filtrada por gimnasio).
- Prueba E2E con `window.open` simulado (no se abre WhatsApp real). `build`, `npm test`, suite completa y `--simple-ui` (16) aprobados.
- **No verificado**: compartir la imagen con la hoja nativa de un iPhone/Android ni el envío real; el envío automático con la API oficial sigue pendiente de cuenta y plantilla.

## Paleta oscura refinada — 9 de diciembre de 2026

- Tema oscuro: negro neutro por capas (fondo `#08090c`, paneles `#101217`, barras `#0c0e12`, bordes finos `#252932`), texto `#ececf0` y acento más luminoso `#7ea8ff`. El tema claro no cambia (tokens con `light-dark()`).
- Marca propia: en oscuro el color del gimnasio se aclara para texto e iconos (antes quedaba casi invisible con colores de marca oscuros) y se conserva en botones y logo. Nueva prueba con una marca verde oscuro que audita contraste en 3 pantallas.
- `build`, `npm test`, suite completa (24 E2E) y `--simple-ui` (15, contraste en claro/oscuro) aprobados. No revisado en pantallas físicas distintas de la emulación.

## Control de acceso: cámara en teléfono, lector USB en computadora — 9 de diciembre de 2026

- Pantalla táctil (puntero táctil y ≤900 px): botón principal «Escanear QR con la cámara», sin teclado automático, tarjeta/código/búsqueda en una sección plegable y «Escanear siguiente» tras cada resultado (que se desplaza a la vista). Computadora: campo enfocado para el lector USB y cámara como opción secundaria, como antes. Misma acción de servidor y mismas reglas de acceso.
- La cámara exige HTTPS (o `localhost`): en el teléfono usar el túnel `dev:tunnel`. Nueva prueba móvil; `build`, suite completa (24 E2E) y `--simple-ui` (13) aprobados.
- Nueva prueba E2E móvil: el botón «Escanear QR con la cámara» decodifica un QR real (PNG del propio sistema pasado por un track de vídeo sintético, sin simular el decodificador) y registra la visita, con limpieza de sus datos. **No verificado**: la cámara física de un teléfono ni los permisos de cámara en iPhone.

## Mejora para teléfono — 9 de diciembre de 2026

- Ampliación: la prueba móvil recorre 17 pantallas de ADMIN y 8 de STAFF (incluidos detalle de cliente, alta, reportes, gastos, empleados, planes, ajustes y cuenta) sin desbordes; capturas revisadas. Los KPI de Gastos se apilan a una columna en móvil.
- Barra inferior fija (ADMIN: Inicio, Clientes, Cobranza, Pagos, Más; STAFF: Inicio, Entrada, Vender, Socios, Más; «Más» abre el menú completo). Controles de al menos 44 px, campos a 16 px (sin zoom de iOS), chips deslizables, paneles a pantalla completa, botones de formulario a todo el ancho y márgenes seguros del iPhone.
- Clientes muestra tarjetas en el teléfono; Vender añade una barra «Ver carrito · unidades · total»; Pagos oculta columnas secundarias.
- Nueva prueba `tests/e2e/mobile.spec.ts` (390 px, táctil, ADMIN y STAFF): sin desbordes horizontales, barra visible con enlaces ≥44 px y menú «Más». `build`, `npm test` (40), suite completa (24 E2E) y `--simple-ui` (12) aprobados.
- No verificado en un iPhone real (solo emulación Chromium a 390 px).

## Acceso desde el teléfono (pruebas en red local) — 9 de diciembre de 2026

- `npm.cmd run dev:phone` ([scripts/start-phone.ps1](../scripts/start-phone.ps1)): detecta la IP de la red, crea un certificado propio en `.certs/` (ignorado por Git) y arranca `next dev` con HTTPS en `0.0.0.0`. `APP_URL` y `DEV_PHONE_HOST` se definen solo para ese proceso; `.env` no cambia y la regla de HTTPS obligatorio se conserva.
- Verificado: tipos y lint; el script crea el certificado y Next arranca con HTTPS. **No verificado**: carga y login desde un teléfono real (Next se negó a arrancar a la vez que el `npm run dev` normal, que debe detenerse antes). El certificado propio muestra advertencia en el teléfono; es solo para pruebas en red privada.

## Guía de primer uso y CSV de Clientes filtrado — 9 de diciembre de 2026

- Inicio (ADMIN): «Guía de primer uso» de solo lectura con 5 pasos (logo, WhatsApp, plan, cuenta de recepción, socios) que se marcan solos y desaparece al completarse. Sin datos inventados ni escrituras.
- CSV de Clientes respeta búsqueda y Activos/Archivados (sin parámetros sigue exportando todo). Pruebas E2E ampliadas. `build`, `npm test`, suite completa y `--simple-ui` (10) aprobados.

## Filtros en Pagos y Productos; CSV filtrado — 9 de diciembre de 2026

- Pagos: búsqueda por cliente/código y chips de estado y método. Productos: chips Todos/Stock bajo/Disponibles/Inactivos y categoría. Los filtros viajan en la URL; «Exportar CSV» usa los mismos filtros (el de Pagos cubre todo el historial). Solo lectura; sin cambios de permisos.
- Nueva prueba E2E (filtros y CSV filtrado, con productos propios retirados al final). `build`, `npm test`, suite completa y `--simple-ui` (9) aprobados.
- No hecho: panel lateral en Pagos/Productos (se mantiene el detalle existente); el CSV de Clientes aún no respeta filtros en vivo.

## Detalle de pago/venta y acceso pulidos — 9 de diciembre de 2026

- Detalle de pago y de venta: estado en píldora, importes destacados, iconos en descargas y «Volver»; textos de recibo sin cambios (impresión intacta). Acceso: búsqueda con icono, tipo de visita en píldoras y estado vacío.
- `build`, suite completa (24 E2E) y `--simple-ui` (8) aprobados. No se revisó impresión física ni lector/cámara reales.

## Punto de venta pulido — 9 de diciembre de 2026

- Vender: búsqueda con icono, filtro por categoría, aviso de stock bajo, carrito con subtotal por línea, contador y «Vaciar», total destacado, métodos con icono, montos rápidos para el vuelto e historial en tabla con píldoras. Sin cambios en el servidor ni en las reglas de venta/transferencia.
- `build`, suite completa (24 E2E) y `--simple-ui` (8) aprobados; capturas claro/oscuro revisadas sin productos (los fixtures no crean inventario, por lo que tiles y categorías no se vieron renderizados). No probado con lector físico ni celular.

## Resto de pantallas pulidas — 9 de diciembre de 2026

- Ajustes reordenado (título primero, «Control del negocio» con iconos y descripciones, luego gimnasio y equipo, marca, contactos, respaldos y licencia). Caja con tarjetas de fondo, cobros, reintegros y «Efectivo esperado» destacado (el encabezado exacto se conserva). Empleados y Planes con resúmenes en píldoras y avatar; Notificaciones y Pagos con estados vacíos reales; «Mi cuenta» con encabezado y migas; botones de texto (`button.record-link`) con aspecto de botón en todo el sistema.
- Sin cambios de servicios ni permisos. `build`, `npm test` (40), suite completa (24 E2E) y `--simple-ui` (8, contraste claro/oscuro) aprobados.
- No pulido: punto de venta (`/ventas`), detalle de pago/venta, control de acceso y portal del socio (módulos ocultos); no verificado en celular físico.

## Gastos y Reportes más claros — 9 de diciembre de 2026

- Gastos: «Nuevo gasto» abre un panel (categorías sugeridas más las ya usadas como chips, método en chips, validación al instante y aviso «Gasto registrado») con los mismos campos y la misma acción `expense`. Resumen (total vigente, registros, categoría mayor), períodos rápidos (Hoy, Este mes, Mes pasado, 30 días), filtros de método y estado en chips, barras por categoría con datos reales, tabla con iconos y píldoras. Sin cambios de servicio.
- Reportes: navegación fija por secciones, rango «Hoy», movimientos con píldoras de concepto y método, importes alineados (negativos en rojo), turnos en chip, diferencia de cierres en píldora verde/roja/ámbar. «Ingresos, gastos y utilidad» pasa a cuatro tarjetas (utilidad verde o roja). Cifras y textos de las pruebas intactos.
- `expenses.spec.ts` actualizado al panel (valida el mensaje de campos vacíos y el resumen previo al guardar). Aprobados: suite completa (24 E2E), `--expenses-browser`, `--simple-ui` (8, incluye contraste claro/oscuro), `npm test` (40). Se corrigió un texto secundario con contraste 2.56 detectado por la auditoría.
- No verificado: uso en celular físico y reportes con miles de movimientos.

## Contacto de emergencia y exportar listas — 9 de diciembre de 2026

- Migración nueva `20261209000100_customer_emergency_contact` (dos columnas con valor vacío por defecto; no altera datos). **Pendiente en la base operativa:** respaldar y ejecutar `npm.cmd run db:migrate`; hasta entonces las pantallas de clientes de la base operativa fallarán. Se aplicó y verificó solo en el clúster temporal de integración.
- Contacto de emergencia (nombre y teléfono, opcionales) en el formulario del cliente, el resumen lateral y la exportación. Los campos son opcionales en `customerSchema`: las ediciones que no los envían (notas en línea, importación) no los borran.
- `GET /api/export/{customers|products|expenses|payments}` (solo ADMIN; Gastos y Pagos aceptan `from`/`to`): CSV con BOM UTF-8 por lotes, celdas protegidas contra fórmulas, sin evidencias ni tokens; registra `LIST_EXPORTED` con tipo y conteo. Botón «Exportar CSV» en Clientes, Productos, Gastos y Pagos.
- Pruebas: E2E nuevo (contacto se guarda y sobrevive a editar notas; exportaciones 200/400/sin sesión) en `customers-ui.spec.ts`; `--simple-ui` (8), suite completa (24 E2E, con migraciones en clúster temporal) y `npm test` (40) aprobados.
- No hecho: buscador y filtros nuevos en Pagos, Gastos y Productos (ya tienen búsqueda o filtros propios) ni exportar con los filtros activos de Clientes.

## Importación de socios (CSV) — 9 de diciembre de 2026

- `/clientes/importar` (solo ADMIN, botón «Importar» en Clientes): plantilla descargable, vista previa y confirmación. El archivo se lee en el navegador; el servidor valida cada fila con `customerSchema`, omite duplicados por teléfono o nombre (base y archivo) y reporta errores por fila. Máximo 1,000 filas y 1 MB.
- Reglas elegidas: solo crea socios (sin membresías ni cobros; no activa membresías), `communicationConsent` siempre falso, código y QR como en el alta normal, una sola transacción con bloqueo del gimnasio y un registro de auditoría con solo conteos (sin datos personales). Repetir el archivo no crea nada.
- Excel (.xlsx) no se lee: se pide guardar como CSV UTF-8 (acepta coma, punto y coma o tabulador, y fechas DD/MM/AAAA).
- Pruebas: 3 unitarias de `csv.ts` (`npm test` 40) y un E2E en `customers-ui.spec.ts` (vista previa sin guardar, importación, duplicado y error, sin consentimiento ni membresías, repetición idempotente). Suite completa y `--simple-ui` (7) aprobados.
- No verificado: archivos de miles de filas y CSV en codificación ANSI (se avisa si hay caracteres ilegibles).

## Menú por secciones y Cobranza — 9 de diciembre de 2026

- Menú agrupado: ADMIN (Operación: Inicio, Clientes, Cobranza, Productos · Dinero: Pagos, Caja, Gastos, Reportes · Gestión: Empleados, Ajustes); STAFF (Operación + Cobranza y Mi caja). Rutas y permisos sin cambios.
- `/cobranza` (ADMIN y STAFF, solo lectura): usa la membresía más reciente de cada socio activo; clasifica Vencida (últimos 90 días), Vence en 7 días y Por cobrar (solicitud sin pago, con monto real). «Renovar»/«Cobrar» llevan a los flujos existentes; «Avisar» reutiliza la acción `message` y solo PREPARA el mensaje (no se envía). Sin consentimiento o número se muestra «Sin WhatsApp».
- `customers-ui.spec.ts` suma la prueba de Cobranza (clasificación, filtros, enlace de cobro y mensaje PREPARED); `simple-ui.spec.ts` actualiza el menú; la auditoría claro/oscuro incluye `/cobranza`. Aprobados: `--simple-ui` (6), suite completa (24), WhatsApp QR, `npm test` (37).
- No verificado: uso con cientos de socios y en celular físico.

## Iconos y vacíos en Pagos, Membresías y Gastos — 9 de diciembre de 2026

- Acciones «Registrar cobro», «Ver pago» y «Anular gasto» con icono (texto conservado); estados vacíos con icono en Pagos y Membresías. `build`, `npm test`, suite completa (24 E2E), `--simple-ui` y `--expenses-browser` aprobados.
- Siguen abiertos solo los pendientes externos del roadmap: nombre comercial, nube/HTTPS, respaldos programados y envío real por Zernio/Meta (requieren decisión o autorización del propietario) y el hardware físico de la fase 3.

## Edición en línea — 9 de diciembre de 2026

- `InlineEdit`: lápiz al pasar el mouse, Check/X, Escape cancela, aviso «Guardado». Reutiliza `operationAction` con el registro completo (campos ocultos + el campo editado), sin acciones nuevas: conserva `version`, validaciones y la revisión de duplicados (si el teléfono coincide con otro cliente, la edición de notas muestra el aviso y no guarda).
- Aplicado a nombre y precio del producto (dentro de cada producto, solo ADMIN) y a las observaciones del cliente. Se agregó a `customers-ui.spec.ts`: la edición cambia solo el campo (nombre, stock, código de barras y datos del cliente intactos, versión +1).
- Aprobados: suite completa (24 E2E), `--simple-ui`, `--barcode-browser`, `npm test`.
- No hecho: edición en línea de estados (los cambios de estado de membresía, pagos y mensajes llevan motivo/confirmación auditados) ni de precios fuera de Productos.

## Gastos, Productos y Mensajes pulidos — 9 de diciembre de 2026

- Gastos: fechas/responsable/método con iconos, categorías y anulaciones como píldoras, importe destacado y estado vacío. Productos: SKU en chip mono, «Stock bajo»/«Inactivo» como píldoras, movimientos en tabla con entradas/salidas en color y vacíos con icono. Mensajes: estados como píldoras y estado vacío. Sin cambios de lógica; los textos que usan las pruebas se conservaron.
- `build`, `npm test`, `test:integration` completo (24 E2E), `--simple-ui`, `--expenses-browser` y `--barcode-browser` aprobados.
- Sin cambios: Ventas (la pantalla es el punto de venta), Markdown en descripciones (los campos son de una línea) y edición en línea.

## Copiar, Markdown y estados vacíos — 9 de diciembre de 2026

- Dependencias nuevas: `sonner` (avisos), `react-markdown` y `remark-gfm` (Markdown sin HTML crudo). `lucide-react` ya estaba. `<Toaster position="bottom-right" richColors />` en el layout raíz.
- Componentes: `CopyButton` (Copy→Check + aviso «Copiado» solo si el portapapeles lo aceptó), `RichText`, `MarkdownField` (barra Negrita/Cursiva/Lista/Tareas/Enlace y Editar/Vista previa; envía el mismo campo `notes`) y `EmptyState`. Aplicados en Clientes (teléfono/WhatsApp, códigos en chip mono, observaciones del perfil con Markdown, estado vacío).
- `customers-ui.spec.ts` cubre copiar y la vista previa Markdown. Suite completa y `--simple-ui` aprobadas; `npm test` 37.
- No hecho: edición en línea, botones Eliminar/MoreHorizontal (no existe borrado ordinario; el historial financiero no se borra), correos (el cliente no tiene correo), y copiar/Markdown en Productos, Gastos y Ventas.

## Jerarquía tipográfica Modern SaaS — 9 de diciembre de 2026

- Capa final en `globals.css`: escala slate (títulos `#0F172A`, cuerpo `#334155`, secundario `#64748B`, placeholders `#94A3B8`), `antialiased`, `tabular-nums`, encabezados de tabla en 11 px mayúsculas, filas con más aire y hover suave. No existía negro puro en el proyecto. Nuevo `StatusPill` (píldora con punto) en Membresías, Pagos y perfil del cliente.
- `typecheck`, `lint`, `build`, `npm test` y `test:integration` completo aprobados; la auditoría claro/oscuro (contraste, desbordes) sigue en verde.
- No migrado: enlaces de texto «Editar/Anular» a botones con iconos y estados en texto de Gastos, Ventas y Mensajes.

## Clientes interactivos — 9 de diciembre de 2026

- Nueva `tests/e2e/customers-ui.spec.ts` (dentro de `--simple-ui`, 5 E2E aprobados): búsqueda y filtros al instante, vista de tarjetas, resumen lateral, acción de llamar y alta desde el panel. La auditoría de temas ahora abre también tarjetas, resumen y alta, y reporta qué elemento desborda en celular (se corrigió un texto oculto de la tabla que ensanchaba la página).
- `typecheck`, `lint`, `build`, `npm test` (37, 1 omitida), `test:integration` completo (24 E2E, 6 omitidos, respaldo y restauración), WhatsApp QR y código de barras aprobados.
- No verificado: cobro completo desde el panel (solo «Solo registrar»; el cobro usa el mismo formulario probado en la pantalla de inscripción), llamadas reales y uso en celular físico.

## Tipografía y panel de producto — 9 de diciembre de 2026

- `typecheck`, `lint`, `build`, `npm test` (37, 1 omitida), `test:integration` completo (24 E2E, 5 omitidos, respaldo y restauración), `--simple-ui` (4, incluye el panel en ambos temas con validación), `--barcode-browser` y QR por WhatsApp aprobados.
- Los E2E de producto ahora abren «Nuevo producto» y comprueban el aviso «Producto guardado». No verificado: arrastrar y soltar un archivo real con el mouse ni pantallas en celular reales (solo emulación).

## Rediseño completo con tema claro/oscuro — 9 de diciembre de 2026

- Nueva `tests/e2e/theme.spec.ts` (dentro de `--simple-ui`): ADMIN y STAFF recorren todas sus pantallas en ambos temas y fallan con texto de contraste menor a 3:1, errores de consola o JS, o desborde horizontal en celular. Aprobada: `--simple-ui` 4 E2E.
- `typecheck`, `lint`, `npm test` (37, 1 omitida), `test:integration` completo (24 E2E, 5 omitidos, respaldo y restauración aprobados) y QR por WhatsApp (11 casos, 1 E2E) aprobados.
- Fallo intermitente de `product-barcode` (producto rápido tardaba más de 5 s en guardarse): no se reprodujo en 3 ejecuciones; se amplió la espera a 20 s.
- No revisado: portal del socio y rutinas (módulos ocultos), impresión de etiquetas en oscuro.

## Rediseño claro, primera parte — 8 de diciembre de 2026

- `typecheck`, `lint` y `build` aprobados; `--simple-ui`: 2 E2E aprobados; capturas de escritorio y móvil revisadas.
- `test:integration` completo: la primera ejecución falló 1 caso (`product-barcode`, el producto rápido no apareció a tiempo); al repetir, 24 aprobados y 3 omitidos. Posible intermitencia sin diagnosticar.

## WhatsApp mediante Zernio (fase 6, parcial) — 8 de diciembre de 2026

- `typecheck`, `lint` y `build` aprobados. `npm test`: 37 aprobadas, 1 omitida.
- `test:integration -- --qr-whatsapp-browser`: 11 casos y 1 E2E aprobados con transporte simulado (incluye firma, vencimiento y consentimiento del enlace).
- `test:integration` completo: 24 E2E aprobados, 3 omitidos; respaldo/restauración aprobado.
- No verificado: cuenta y API real de Zernio, plantillas, descarga del enlace desde internet. Sin migración; `.env` sin cambios.

## Fase 6, parte local (nombre y licencias) — 8 de diciembre de 2026

- `typecheck`, `lint` y `build` aprobados. `npm test`: 37 aprobadas, 1 omitida.
- `test:integration` completo: licencias incluida, 24 E2E aprobados, 3 omitidos; respaldo/restauración aprobado.
- No verificado: aviso de licencia en navegador, nombre alternativo compilado, publicación y respaldo programado (no instalado).

## Interfaz v2, fase 5 (bienvenida y reingreso por WhatsApp) — 8 de diciembre de 2026

- `typecheck`, `lint` y `build` aprobados. `npm test`: 36 aprobadas, 1 omitida (sin `TEST_DATABASE_URL`).
- `test:integration -- --qr-whatsapp-browser`: 10 casos y 1 E2E aprobados con transporte simulado.
- `test:integration` completo: 24 E2E aprobados, 3 omitidos; respaldo/restauración aprobado.
- No verificado: envío real, plantillas en Meta ni webhook público. Sin migración nueva; `.env` sin cambios.

## Interfaz v2, fase 4 (recepción en un flujo) — 8 de diciembre de 2026

- `typecheck`, `lint` y `build` aprobados. `npm test`: 36 aprobadas, 1 omitida (sin `TEST_DATABASE_URL`).
- `test:integration` completo en clúster temporal: 24 E2E aprobados, 3 omitidos; respaldo/restauración aprobado. La prueba QR por WhatsApp se omite aquí y se ejecuta aparte.
- `test:integration -- --qr-whatsapp-browser`: 1 E2E aprobado, sin envíos externos. `--simple-ui`: aprobado.
- Capturas revisadas: inscripción con plan y cobro, y entrada autorizada.
- No verificado: cámara y lector físicos, uso en celular. Sin migración nueva.

## Interfaz v2, fase 3 (productos y venta) — 8 de diciembre de 2026

- `typecheck`, `lint`, `build`, `db:validate`: aprobados. `npm.cmd test`: 36 aprobadas, 1 omitida por falta de `TEST_DATABASE_URL`.
- `test:integration -- --barcode-browser`: 20 casos PostgreSQL y 1 E2E aprobados. `--simple-ui`: 2 E2E aprobados. `--cash-only`: respaldo/restauración de 26 tablas aprobado (`ProductImage` sin filas en ese modo).
- `test:integration` completa: **no aprobada**; 22 E2E aprobados, 2 omitidos y 2 fallidos conocidos (formulario rápido de cliente, pendiente de fase 4; QR, que requiere su ejecución dedicada).
- Después se aplicó `20261208000100_product_image` a `mastergym`, tras el respaldo `backups/mastergym-2026-12-08T18-33-27-751Z-bddd36fa.dump` (SHA-256 coincide, catálogo `pg_restore` legible; local y sin cifrar; este archivo no se restauró como ensayo). `db:status` al día y mismos conteos por tabla (excluidas sesiones, intentos de acceso y retos passkey). Falta verificar las pantallas en la sesión del usuario.

## Interfaz v2, fase 2 (inicio interactivo) — 8 de diciembre de 2026

- `typecheck`, `lint`, `build`: aprobados. `npm.cmd test`: 35 aprobadas, 1 omitida por falta de `TEST_DATABASE_URL`.
- `test:integration -- --simple-ui`: servicio del resumen (permisos, aislamiento, importes, socios únicos) y 2 E2E aprobados (tarjetas, cambio de mes, ancho móvil). `--expenses-browser`: 23 casos y 1 E2E aprobados.
- `test:integration` completa: **no aprobada**, mismos 3 fallos de la fase 1 (21 aprobados, 2 omitidos).
- Capturas revisadas con base temporal sin movimientos: gráfica y puntos del calendario con datos no se verificaron visualmente. Después se corrigieron solo estilos (título del mes y color de enlaces), con `build` posterior. Base operativa sin cambios.

## Interfaz v2, fase 1 — 8 de diciembre de 2026

- `typecheck`, `lint`, `build`: aprobados. `npm.cmd test`: 34 aprobadas, 1 omitida por falta de `TEST_DATABASE_URL`.
- `test:integration -- --simple-ui`: 2 E2E aprobados (menús por rol, 404 de módulos ocultos y de passkeys). Las acciones de servidor bloqueadas no se probaron una por una.
- `test:integration -- --qr-whatsapp-browser`: 9 casos PostgreSQL y 1 E2E aprobados.
- `test:integration` completa (módulos ocultos activados): **no aprobada**; 21 E2E aprobados, 3 fallidos, 2 omitidos. Dos fallos buscan botones anteriores a los formularios rápidos ("Agregar cliente"/"Agregar producto"); el de QR requiere su ejecución dedicada, aprobada arriba. Al detenerse ahí no se ejecutó la verificación final de respaldo/restauración.
- Capturas revisadas en base temporal. No se modificó la base operativa ni se enviaron mensajes.

## Despliegue de la migración QR WhatsApp — 8 de diciembre de 2026

- Previo: `db:status` mostraba pendiente solo `20261204000300_whatsapp_qr`; `OfficialMessage` vacía; envíos deshabilitados y sin configuración de WhatsApp en `.env`.
- Respaldo `backups/mastergym-2026-12-08T17-00-30-847Z-431d566e.dump` (local, sin cifrar): SHA-256 coincide, catálogo `pg_restore` legible y restauración completada en la base nueva `mastergym_restore_qr_20261208`. La migración se ensayó primero en esa copia, eliminada después con autorización del usuario; el archivo de respaldo se conserva.
- Aplicada a `mastergym` con `db:migrate`: 25 migraciones al día, columnas y restricciones nuevas presentes, mismos conteos por tabla antes y después (excluidas sesiones, intentos de acceso, retos passkey e historial de migraciones). Sin seed, reset ni datos de prueba.
- `db:validate`, `typecheck` (regenera Prisma) y `lint` aprobados; `npm.cmd test`: 34 aprobadas y 1 omitida por falta de `TEST_DATABASE_URL`. `test:integration -- --qr-whatsapp-browser`: 9 casos PostgreSQL y 1 E2E aprobados en clúster temporal, proveedor simulado. `build` no ejecutado (sin cambios de código).
- Pendiente: plantilla aprobada por Meta, credenciales y `qrWelcome`, revisión de la cola, autorización de envíos y programación del worker. No se enviaron mensajes ni se cambió `.env`. No se verificó la ficha en la sesión de navegador operativa.

## QR automático por WhatsApp — 4 de diciembre de 2026

- `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run build`: aprobados. `npm.cmd test`: 34 aprobadas, una integración genérica omitida por ausencia de TEST_DATABASE_URL en ese comando. Cuatro pruebas dirigidas de QR/WhatsApp aprobadas.
- `npm.cmd run test:integration -- --qr-whatsapp-browser`: nueve casos PostgreSQL aprobados (siete subcasos nuevos, su grupo y la prueba existente de WhatsApp oficial/recordatorios), más un E2E Edge aprobado. `--qr-whatsapp-only` ejecuta solo los servicios. Las 25 migraciones se aplicaron en clúster temporal, detenido y retirado; no se migró `mastergym`.
- Proveedor totalmente simulado: se bloqueó fetch global y se verificaron cero llamadas a red real/cero errores enviados a consola. PNG decodificado con jsQR coincide con el QR del cliente; payload usa encabezado `image.id`, no link ni token. Se verificaron alta automática, consentimiento/configuración faltantes, interruptor desactivado, idempotencia, dos workers concurrentes, media reutilizada tras 429, espera y límite de tres intentos, timeout/5xx como UNKNOWN sin reintento, webhook firmado anticipado, aislamiento y auditoría sin secretos.
- Se probaron bajas de consentimiento, cambio de número, archivo y revocación/rotación del QR; también revocación durante la subida para impedir el envío posterior. E2E crea cliente STAFF, comprueba cola/estado, conserva descarga privada del PNG y preparación manual, rechaza reenvío con Origin ajeno y encola una sola solicitud válida sin contactar al proveedor.
- Reglas: bienvenida con encabezado IMAGE y un parámetro de cuerpo (primer nombre); sin configuración válida se conserva alta y se audita `QR_MESSAGE_MANUAL_REQUIRED`. Con configuración válida y envío deshabilitado se conserva QUEUED, sin subir ni enviar. Alta/cola/auditoría comparten transacción; ningún envío ocurre dentro de ella. Los fallos de subida transitorios y 429 se reintentan con espera de 1 y 2 minutos, hasta tres intentos por trabajo; 4xx permanentes terminan FAILED. Timeout/5xx/respuesta no interpretable después de enviar y SENDING abandonado terminan UNKNOWN; no permiten otro reenvío desde la ficha. SUBMITTED tampoco autoriza duplicar mientras falta confirmación.
- Pendiente operativo: respaldo verificado, migración nueva, plantilla aprobada/configuración privada y ejecución programada del worker existente. No se cambiaron `.env`, interruptores, tareas programadas ni credenciales; no se enviaron mensajes reales. Ver instrucciones en [[operacion-final]].

## Gastos ADMIN — 4 de diciembre de 2026

- `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run build`: aprobados. `npm.cmd test`: 34 aprobadas, una integración genérica omitida por ausencia de TEST_DATABASE_URL en ese comando; no equivale a suite global de integración aprobada.
- `npm.cmd run test:integration -- --expenses-browser`: 23 pruebas PostgreSQL aprobadas (20 subcasos y tres grupos de gastos/reportes/caja), más un E2E aprobado en Edge. Nueva migración aplicada en base aislada; clúster detenido y retirado. Sin cambios en la base operativa. Primeras ejecuciones fallaron por fixtures de transferencia sin referencia, membresía con dos pagos vivos y parámetros SQL reutilizados con tipos incompatibles; fixtures corregidos, sin relajar restricciones.
- Cobertura: ADMIN/STAFF, aislamiento, Zod, importes Decimal, altas y anulaciones concurrentes/idempotentes, cambios de payload rechazados, historial/auditoría, filtros/paginación/totales, límites de fecha Guatemala, ingresos de ambas fuentes y reintegros, exclusión de pendientes, ausencia de doble conteo con CashMovement, CSV y flujo real de formularios. E2E verifica dashboard/reportes y denegación de CSV a STAFF.
- Reglas: registro de gastos pagados, sin pagos futuros; categoría libre de hasta 80 caracteres; métodos CASH/TRANSFER. No genera retiros ni reintegros: la salida física se registra en Caja una sola vez. Utilidad por cobros excluye CashMovement y costo de inventario no registrado como gasto; la anulación conserva original/autor/motivo y excluye el gasto de su fecha de pago original. Resumen/CSV financieros aplican solo fechas a todo el gimnasio, independientemente de los filtros comerciales por empleado/método/búsqueda.
- Verificación operativa posterior (04/12/2026): el dashboard fallaba con `P2021` por falta de la tabla `Expense`, aunque PostgreSQL estaba conectado. Se creó y verificó `backups/mastergym-2026-12-04T18-55-30-691Z-99b066e7.dump` (SHA-256 coincide; catálogo `pg_restore` legible, 342 entradas); se aplicó solo `20261204000200_expenses` en una transacción y se registró con `prisma migrate resolve`. La migración independiente `20261204000300_whatsapp_qr` quedó sin aplicar. Health endpoint, lecturas de marca/dashboard/resumen financiero y `npm.cmd run typecheck` aprobaron; no se añadieron transacciones de demostración. La sesión de navegador del usuario no estuvo compartida para verificar visualmente el recargo.
- `npm.cmd run test:integration -- --expenses-only`: 23 casos PostgreSQL aprobados en clúster temporal, incluyendo gastos, reportes y caja; el clúster fue detenido y retirado. `db:status` deja como pendiente únicamente `20261204000300_whatsapp_qr`, que no se desplegó porque no es necesaria para corregir el dashboard.

## Ofertas y combos — 4 de diciembre de 2026

- `npm.cmd run db:validate`, `npm.cmd run typecheck`, `npm.cmd run lint` y `npm.cmd run build`: aprobados. `npm.cmd test`: 34 aprobadas, una omitida por falta de `TEST_DATABASE_URL`.
- Pruebas unitarias de promociones: cinco aprobadas; cubren vigencia inclusiva, selección del mejor descuento sin acumulación, importe exacto, combo a precio fijo, cantidades objetivo y distribución de centavos.
- `npm.cmd run test:integration -- --promotions-only`: aprobado en PostgreSQL temporal; permisos/aislamiento, recálculo servidor frente a cotizaciones alteradas u obsoletas, persistencia de precio/promoción, pago confirmado y descuento de reportes. Luego, `20261204000100_promotions` se aplicó a `mastergym` tras crear y verificar `backups/mastergym-2026-12-04T16-33-18-246Z-afae1109.dump` (SHA-256 del manifiesto coincidente; catálogo `pg_restore` legible, 320 entradas). `npm.cmd run db:status` confirmó 23 migraciones al día; `db:generate` y `db:validate` aprobaron. No se generaron ventas ni pagos de prueba en la base operativa.
- Reglas: ADMIN crea promociones y recepción puede aplicarlas; precios cliente no son fuente de persistencia. Vigencia incluye `startsAt` y `endsAt`; se aplica únicamente el mayor descuento. Porcentaje redondeado a centavos, monto fijo limitado al subtotal elegible; combo cobra un precio fijo por las cantidades requeridas, unidades extra a precio normal. Descuentos de membresías se reportan tras pago confirmado; importes cero no activan membresías.
- Para verificar: ADMIN administra `/promociones`; crear una venta o solicitud de membresía con oferta vigente y confirmar el total recalculado; revisar `/reportes` después de confirmar el pago. No se ejecutó E2E de navegador ni se añadieron transacciones de demostración en producción.

## Productos con código de barras — 4 de diciembre de 2026

- `npm.cmd run db:validate`, `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run build`: aprobados. `node --conditions=react-server --import tsx --test tests/product-barcode.test.ts`: dos pruebas aprobadas (validación, generación y SVG Code128).
- `npm.cmd run test:integration -- --barcode-only`: cinco casos nuevos y cinco de transferencias aprobados (12 contando contenedores), cero omitidos. Base temporal con TEST_DATABASE_URL: unicidad por gimnasio, múltiples NULL, SKU conservado, barcode omitido preservado/vacío eliminado, ceros iniciales, búsquedas exactas y sensibles a mayúsculas, aislamiento/permisos, ambigüedad, productos fuera de 500, stock reservado/inactivo, importes exactos y retries sin duplicar descuentos/ajustes.
- `npm.cmd run test:integration -- --barcode-browser`: mismos diez casos y un E2E Edge aprobados. Lector USB simulado como texto + Enter: tres lecturas consecutivas suman tres unidades, SKU exacto suma otra, errores claros, foco conservado, sin venta automática. Alta con generación, edición sin cambiar SKU, impresión ADMIN, 401/403/404 y aislamiento, ajuste por dos lecturas que solo persiste al confirmar. El primer intento del E2E falló por selector ambiguo entre el error y el anunciador de Next; selector acotado y repetición aprobada.
- Etiqueta revisada visualmente en medio print: `test-results/browser/product-barcode-label.png`, barras negras/fondo blanco, márgenes libres, texto legible y SKU; controles de navegación ocultos. Biblioteca nueva `bwip-js` 4.11.4 para codificación Code128, sin servicios externos. Pruebas físicas con lector USB e impresora no ejecutadas; no se declara hardware certificado.
- Migración aditiva `20261203000200_product_barcode` probada en clústeres desechables y aplicada a mastergym después del respaldo `backups/mastergym-2026-12-04T15-23-11-084Z-775d0e9a.dump`; SHA-256 cotejado con manifiesto y catálogo pg_restore legible. `db:status` confirmó 22 migraciones al día; no se reescribieron migraciones ni se alteraron SKU existentes. Respaldo fuera de Git.
- Contrato: barcode de 1–60 caracteres ASCII imprimibles, vacío = NULL, único por (gymId, barcode). Generar prepara un código interno MG + aleatorio; se persiste al guardar y se audita por el flujo PRODUCT_SAVED existente. Etiqueta solo de barcode guardado y del gimnasio de sesión. Lookup GET autenticado, no-store, por coincidencia exacta barcode OR sku, sin costos ni límite de catálogo; rechaza ambigüedades. Ajustes requieren ADMIN y preparan un producto a la vez; terminar/descartar antes de cambiar de producto, motivo y confirmación obligatorios. Se conservan assertSameOrigin de actions, Decimal, requestKey y auditoría de ventas/ajustes.
- Para verificar: reiniciar Next.js si estaba abierto; en Inventario generar/guardar barcode y abrir Imprimir etiqueta (escala 100 %); en Ventas enfocar el lector e introducir código + Enter. En Ajustar existencias con lector, escanear, elegir entrada/salida, explicar motivo y confirmar. Suite global completa y hardware no repetidos; toda actividad financiera de prueba quedó en bases aisladas retiradas, sin mensajes reales.

## Marca configurable por gimnasio — 3 de diciembre de 2026

- `npm.cmd run db:validate`, `npm.cmd run typecheck`, `npm.cmd run lint` y `npm.cmd run build`: aprobados.
- `node --conditions=react-server --import tsx --test tests/gym-brand.test.ts`: dos pruebas aprobadas; nombres/colores/versiones/claves inválidas, PNG/JPG/WebP reales, MIME falso, corrupción, SVG, archivo vacío/sobredimensionado y límite de píxeles.
- `npm.cmd run test:integration -- --brand-only`: cinco casos PostgreSQL aprobados (seis contando contenedor) en base nueva con TEST_DATABASE_URL; concurrencia, idempotencia, permisos, dos gimnasios, gymId inyectado ignorado, rollback, eliminación y restricciones SQL. Ninguna prueba omitida.
- `npm.cmd run test:integration -- --brand-browser`: mismos casos de servicio y un E2E Edge aprobado; edición/carga, color aplicado, logo por sesión con no-store/nosniff, 401 sin sesión, aislamiento incluso con gymId en query, STAFF sin editor, origen externo rechazado, eliminación y móvil a 390 px. Se corrigieron dos errores del test inicial (parámetros SQL compartidos entre text/varchar y sustitución del Origin que Chromium no enviaba); la repetición aprobó usando solicitud HTTP de Playwright para el origen externo. Sin relajar controles de aplicación.
- Migración aditiva `20261203000100_gym_brand`: probada en clúster nuevo y aplicada a mastergym solo tras respaldo `backups/mastergym-2026-12-03T16-53-03-727Z-92de6105.dump`; SHA-256 comparado con manifiesto y catálogo pg_restore legible. `db:status` confirmó 21 migraciones al día. Sin resets ni datos de demostración operativos; los clústeres temporales se detienen y retiran.
- Contrato: logo privado en GymLogo (bytes + MIME), nombre/color/version en Gym; colores #RRGGBB, logo estático hasta 512 KB y 16 megapíxeles, validación por decodificación con sharp 0.35.5 (ya transitivo de Next, ahora dependencia directa). Auditoría no guarda imagen; requestKey se consulta con gymId y fingerprint, repetición idéntica no duplica escritura/auditoría. No cambia el identificador de acceso. Respaldos completos incluyen GymLogo automáticamente.
- Para verificar: entrar como ADMIN en Configuración, editar la marca, comprobarla en navegación y volver para quitar el logo; STAFF puede ver su marca pero no editarla. Reiniciar el proceso Next.js que estuviera abierto para cargar el cliente Prisma regenerado. No se repitió toda la suite global/E2E ni se enviaron mensajes reales.
- Captura móvil revisada: `test-results/browser/gym-brand-mobile.png`, formulario y logo visibles sin desbordamiento horizontal; la captura espera el fin de la transición del menú lateral.

## Refuerzo acotado de aislamiento — 3 de diciembre de 2026

- `npm.cmd run typecheck` y `npm.cmd run lint`: aprobados.
- `node --conditions=react-server --import tsx --test tests/membership.test.ts tests/whatsapp.test.ts`: tres pruebas unitarias del área aprobadas.
- `npm.cmd run test:integration -- --tenant-only`: aprobado en clúster PostgreSQL nuevo y desechable con `TEST_DATABASE_URL`; 20 migraciones existentes aplicadas solo allí. Seis casos nuevos + 12 generales + cinco de transferencias aprobados (26 pruebas contando tres contenedores), cero omitidas.
- La suite nueva crea dos gimnasios y rechaza edición/ajuste/venta de productos ajenos, decisiones de ventas ajenas, preparación/lectura/cambio de mensajes ajenos, archivo/cancelación ajenos, ids vacíos y versiones inválidas. Compara registros, stock, pagos y auditoría antes/después; verifica idempotencia local, colisiones globales con rollback y mutaciones válidas auditadas una sola vez. Limpieza limitada a sus fixtures.
- Regla conservada: requestKey es globalmente único; consultar siempre con gymId impide recuperar la fila ajena y la restricción existente rechaza su reutilización entre gimnasios. Sin esquema nuevo, base operativa, seed operativo ni mensajes enviados/enlaces abiertos. Clúster temporal detenido y retirado; esto no certifica configuración de producción. Build/E2E y suite global no ejecutados en este bloque acotado.

## Dashboard visual de Reportes ADMIN — 2 de diciembre de 2026

- Dashboard responsive con métricas comerciales existentes, filtros de período rápido, gráfico interactivo de ingresos o asistencia y ventanas de 7/30/90 días o todo el intervalo. El rango del gráfico no modifica el período ni los totales del reporte.
- Se conserva la separación de filtros: fecha y empleado aplican a asistencia; método y búsqueda filtran cobros. Ingresos usan cobros confirmados menos reintegros; pendientes quedan excluidos. Se preservan detalle, paginación, CSV completo, cierres y correcciones originales/vigentes.
- Verificado: `npm.cmd run typecheck`, ESLint dirigido a los archivos del dashboard, 6 pruebas dirigidas de gráficos/filtros, `npm.cmd test` (25 aprobadas; 1 prueba PostgreSQL omitida por falta de `TEST_DATABASE_URL`) y `npm.cmd run build`.
- Runner integrado aislado: `E2E_GREP='reports filters pagination mobile and print'; npm.cmd run test:integration`. Migraciones y suites PostgreSQL temporales aprobadas; la prueba de navegador pasó con filtros combinados, paginación, CSV, móvil a 390 px sin desbordamiento y vista de impresión. Se revisaron las capturas móvil e impresión. El clúster/servidor temporal se retiró; no se modificó la base operativa ni se enviaron mensajes.
- Verificación manual: Reportes → cambiar rango/empleado/método/búsqueda → alternar Ingresos y Asistencia → ajustar ventana → revisar detalles diarios → CSV o Imprimir. El gráfico de asistencia solo responde a fecha/empleado; el de ingresos usa los filtros comerciales.

## Fase 17: recordatorios programados por WhatsApp — 2 de diciembre de 2026

- Agregado un generador de cola idempotente y aislado por gimnasio, activación independiente, auditoría de sistema, validación en generación y despacho, y tarea Windows con previsualización sin instalar.
- Elegibilidad: pago confirmado, membresía activa vigente más próxima, cliente activo con consentimiento y teléfono válido; una plantilla aprobada con tres parámetros (nombre, fecha DD/MM/AAAA, plan). Renovación posterior, baja de consentimiento, cambio de teléfono o fecha vencida bloquean el despacho.
- PostgreSQL temporal: migraciones 1–20 aplicadas y prueba de integración dirigida aprobada; dos workers concurrentes generan una sola fila por socio/membresía, se excluyen bajas, pendientes, vencimientos lejanos y membresías renovadas; el consentimiento revocado antes del despacho cancela sin llamar al transporte. El transporte usado fue local simulado; no se contactó Meta.
- `npm.cmd run db:validate`, `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd test` y `npm.cmd run build`: aprobados; pruebas unitarias 22 aprobadas y una integración omitida por falta de `TEST_DATABASE_URL`. Vista previa del Programador de tareas aprobada; no se instaló tarea.
- Operativa: respaldo manual `backups/mastergym-2026-12-02T18-28-41-409Z-b6ee1dcc.dump` creado antes de migrar; manifiesto SHA-256 coincide y `pg_restore --list` reconoce el archivo. Es local y sin cifrar; clave/segunda copia de `backup:secure` no configuradas. Aplicadas a `mastergym` las migraciones 20261202000100, 20261202000200 y 20261202000300; `db:status` confirma esquema al día y Prisma fue regenerado. Sin seed ni reset.
- No se habilitaron `WHATSAPP_SEND_ENABLED` ni `WHATSAPP_AUTOMATIC_REMINDERS_ENABLED`; no hubo mensajes reales. Reiniciar Next.js para cargar el cliente Prisma regenerado.

## Portal del socio, rutinas y clases — 2 de diciembre de 2026

- Implementados login separado por gimnasio/código de socio, limitación persistente de intentos, cuenta gestionada desde el perfil, contraseña temporal de un solo despliegue, cambio obligatorio y sesión revocable; el socio ve su rutina, registra avances y consulta/reserva clases desde móvil.
- Rutinas y progreso están vinculados por claves compuestas al gimnasio y al cliente. La nueva asignación conserva el historial y desactiva la rutina anterior; la base garantiza una sola rutina activa por socio. El personal puede buscar entre socios y la lista de clases/asistencias está paginada. Reservas exigen membresía vigente, bloquean por clase al comprobar cupo y conservan cancelaciones/asistencias; el personal registra asistencia durante la clase y ausencia después.
- `npm.cmd run db:validate`, `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd test` y `npm.cmd run build` aprobados. Unitarias: 22 aprobadas; una prueba PostgreSQL se omitió en `npm test` porque no usa `TEST_DATABASE_URL`.
- `npm.cmd run test:integration -- --portal-only`: migraciones 1–19 aplicadas a clúster temporal; prueba PostgreSQL aprobó credenciales, cambio y revocación de sesión, aislamiento de rutinas, idempotencia, carrera de cupo, cancelación y asistencia.
- `$env:E2E_GREP='member portal creates an account'; npm.cmd run test:integration`: suites de integración PostgreSQL del runner aprobadas y 1 E2E dirigida aprobada, cubriendo alta de cuenta desde el perfil, cambio de contraseña, registro de avance, reserva y cancelación. No se afirma que toda la suite de navegador se haya ejecutado en esta pasada.
- La migración `20261202000200_member_portal_routines_classes` se probó en clústeres temporales y luego se aplicó a `mastergym` tras crear y verificar el respaldo local registrado en la fase 17. No se enviaron mensajes ni se cambiaron pagos reales.
- Verificación manual tras respaldo y despliegue: desde el perfil del cliente generar la contraseña temporal y entregarla en privado; entrar a `/socio/login`, cambiarla, revisar rutina, registrar avance, reservar y cancelar una clase. La hora se ingresa en America/Guatemala.

## Bloque de alerta de abandono — 2 de diciembre de 2026

- Implementada tarjeta en dashboard para clientes activos con membresía ACTIVE vigente y última visita de hace al menos 14 días; omite quienes no tienen asistencias previas. Muestra hasta ocho ordenados por fecha de última visita y enlaza al perfil.
- Añadidas pruebas de servicio para umbral, visita reciente, membresía pendiente, cliente sin visitas, consentimiento y aislamiento de gimnasio; añadida prueba de navegador para seguimiento desde dashboard al perfil.
- `npm.cmd run typecheck`, `npm.cmd run db:validate`, `npm.cmd run build`, `npm.cmd run lint` y `npm.cmd test` aprobados; pruebas unitarias: 22 aprobadas y una integración omitida por falta de `TEST_DATABASE_URL`.
- Runner aislado: las migraciones y pruebas PostgreSQL de servicios aprobaron, incluida la elegibilidad/umbral del dashboard. E2E dirigida del dashboard aprobada tras corregir el selector de la prueba.
- En la primera suite E2E completa, 5 de 19 escenarios fallaron: el selector nuevo (corregido y repetido con éxito), dos expectativas antiguas de textos del dashboard y dos timeouts en los flujos de cliente e inventario. No se declara aprobada la suite completa.
- Sin cambios de esquema ni envíos a WhatsApp. Regla: 14 días exactos, membresía vigente, cliente activo, asistencia registrada, hasta ocho resultados; perfil para motivación manual y consentimiento requerido para WhatsApp asistido.

## Bloque de acceso por tarjeta — 2 de diciembre de 2026

- Implementados código opaco aleatorio, persistencia solo de SHA-256, emisión/rotación/revocación auditada, lectura por teclado/lector USB, aislamiento por gimnasio y validación de membresía existente. No se almacena DPI.
- La migración `20261202000100_access_card` se aplicó al clúster PostgreSQL desechable y las pruebas de integración de acceso aprobaron: emisión, hash, membresía vigente, aislamiento, rotación, revocación y auditoría sin token.
- E2E de QR/tarjeta aprobado dentro de la suite del navegador; permite emitir con STAFF, usar la tarjeta, revocar con ADMIN y rechazar la credencial revocada.
- La migración `20261202000100_access_card` se aplicó a `mastergym` tras crear y verificar el respaldo local registrado en la fase 17. Lector físico no probado; debe emitir el código completo como teclado seguido de Enter.
- Reglas: solo tarjeta con credencial aleatoria de 256 bits; guardar SHA-256, mostrar una vez, auditar sin incluir el token, no recopilar DPI; membresía vigente sigue siendo requisito.

## Cierre funcional completo — 1 de diciembre de 2026

- Inicio rápido: `npm.cmd run start:app` y `INICIAR-MASTER-GYM.cmd` añadidos; verificados con respuesta HTTP 200 y base conectada, y servidor detenido al finalizar la comprobación.
- Diseño verde: dashboard con acciones rápidas reales, tarjetas operativas, navegación verde y login renovado; typecheck, ESLint y build Turbopack aprobados.
- Dashboard exacto: estructura principal del diseño verde con acciones rápidas, caja y turno, vencimientos, últimos accesos y tienda; datos obtenidos de PostgreSQL, sin métricas simuladas.
- Altas rápidas: formulario simple de cliente y formulario simple de producto con SKU automático y stock inicial; typecheck, ESLint, build y integración de ventas aprobados.

Se completaron los bloques 1, 2, 7, 8, 9, 10, 11 y 12. Congelación/foto, seguridad propia y recuperación, passkeys, WhatsApp oficial preparatorio, respaldos cifrados, licencias multi-gimnasio y Turbopack tienen implementación integrada y verificaciones dirigidas.

- Validaciones: `npm.cmd run db:validate`, `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd test` y build Turbopack aprobados.
- Integración PostgreSQL completa aprobada en clúster temporal aislado: migraciones 1–17 aplicadas; congelación/foto, recuperación, passkeys, WhatsApp, licencias, reportes, transferencias, compensaciones, cierres, caja y restauración aprobados. Las pruebas no enviaron mensajes ni activaron pagos reales.
- Navegador: 17 escenarios aprobados en ejecución completa y, posteriormente, el escenario de passkey virtual aprobó tras corregir el entorno integrado de `127.0.0.1` a `localhost`. Revocación, login alternativo y fallback quedaron cubiertos por la prueba.
- Build: Next.js 16.4.6/Turbopack completó compilación y TypeScript.
- Operativa: respaldo previo `backups/mastergym-2026-12-01T17-47-10-902Z-f80a6213.dump`; las cinco migraciones de customer care, recuperación, passkeys, WhatsApp oficial y licencias aplicadas a `mastergym`. `npm.cmd run db:status` confirma “Database schema is up to date”. Reiniciar Next.js para cargar el cliente regenerado.

Pendientes externos reales: configurar credenciales/plantillas/HTTPS de WhatsApp y autorizar envíos; instalar la programación Windows y segunda copia operativa; ejecutar pruebas físicas de cámara, lector, impresora, passkey real, disco/red y restauración; configurar dominio, certificado y publicar. Estos elementos no se marcan como probados por no disponer de dispositivos, credenciales ni autorización externa.
## Corrección operativa de esquema — 27 de noviembre de 2026

El error de columna ausente en `SalePayment.findMany` se debía a las tres migraciones pendientes: mastergym tenía 9 migraciones y ninguna de las 6 columnas de transferencias. Se creó respaldo previo `backups/mastergym-2026-11-27T17-07-10-543Z-e9e7a552.dump` con manifiesto y se aplicaron las migraciones 20261126000100_sale_transfers, 20261126000200_compensations y 20261127000100_cash_closing_corrections mediante migrate deploy. Verificado: 12 migraciones aplicadas, 6/6 columnas presentes, Prisma regenerado y lecturas reales de reportes comerciales/cierres correctas. No se registraron pagos ni datos de prueba, no se ejecutó seed ni reset. Reiniciar el servidor de desarrollo del usuario para renovar su cliente Prisma. Esta actualización sustituye las menciones históricas de migración operativa pendiente; no avanza al paso 7.

## Paso 6: reportes y usabilidad — 27 de noviembre de 2026

Completados clientes únicos atendidos, visitas diarias, cobros/ventas por turno y empleado, filtros empleado/método, búsqueda por ID/empleado, detalle y cierres de 25 filas, CSV completo por lotes de 500, formulario validado, móvil e impresión. Se reutilizan reportes y cierres existentes. El CSV no carga evidencias privadas y protege fórmulas; conserva permisos ADMIN/tenant. Totales del período no dependen de la página; el resumen comercial todavía agrega registros del intervalo en memoria (máximo 366 días); las exportaciones usan memoria acotada por lote.

- TypeScript, ESLint, `git diff --check` y build Webpack aprobados. `npm.cmd test`: 19 unitarias aprobadas; integración omitida en ese comando por ausencia de TEST_DATABASE_URL y ejecutada aparte.
- Runner aislado final: 53 casos de servicios aprobados (sin contenedores), incluidos 5 nuevos de reportes: medianoche Guatemala, clientes distintos/visitas, fechas persistidas UTC, filtros y aislamiento STAFF/tenant, Decimal, páginas estables, CSV de 503 cobros sin duplicados, protección de fórmulas, reintegro atribuido al empleado original/turno ADMIN, transferencia excluida hasta aprobar, cierres paginados y corrección posterior al período.
- Navegador dirigido: 3 regresiones aprobadas (compensaciones, correcciones de cierre y exportación protegida); escenario nuevo aprobado en repetición con `E2E_GREP='reports filters'`. Comprueba filtros combinados, 26 filas en dos páginas, CSV completo, validación, móvil a 390 px e impresión. Capturas revisadas. No se afirma una ejecución única de los cuatro escenarios juntos; los demás escenarios de navegador no se repitieron.
- Runner final aprobó migraciones temporales, seed aislado idempotente, persistencia tras reinicio y respaldo/restauración de 19 tablas en base nueva, sin sesiones ni sobrescritura. Clústeres detenidos y retirados. Sin datos de prueba en mastergym ni mensajes reales.

La prueba de medianoche detectó que Prisma interpretaba parámetros sin offset según la zona del servidor: conexión fijada a UTC y límites SQL explícitos; las fechas comerciales siguen en America/Guatemala. No se reescriben timestamps históricos: revisar registros anteriores antes de cualquier corrección. Se corrigieron datos/argumentos de fixtures y selectores accesibles detectados en ejecuciones iniciales fallidas.

Repetir servicios: `npm.cmd run test:integration -- --reports-only`. Navegador: build Webpack y runner con `E2E_GREP='reports filters'`. Verificación manual: Reportes → aplicar fechas/empleado/método/búsqueda → Siguiente/Anterior → CSV → Imprimir. Impresora física no probada; Turbopack reservado al paso 12. Pendientes operativos previos: respaldo, migraciones 3–5, regenerar Prisma y reiniciar; base operativa no modificada. Commit único con cambios previos 3–5 autorizado expresamente; no se avanzó al paso 7.

## Corrección controlada de cierres — 27 de noviembre de 2026

Se eligió la alternativa de corrección de contado solicitada: solo ADMIN, motivo de 10–500 caracteres, turno cerrado del mismo gimnasio, versión vigente e idempotencia. CashShift conserva todos los valores y fecha originales. CashClosingCorrection conserva esperado original, contado/diferencia antes y después, responsable y motivo; SQL impide editar/borrar correcciones. La UI permite revisar la cadena; el turno permanece cerrado y no admite movimientos tardíos. Reportes/CSV de cierres muestran original y vigente por fecha original del cierre, incluso si la corrección es posterior al período. No genera ingreso/egreso ni altera reportes comerciales.

- `npm.cmd run db:validate`, `npm.cmd run typecheck`, `npm.cmd run lint`, `git diff --check` y `npm.cmd run build -- --webpack`: correctos.
- `npm.cmd test`: 16 unitarias aprobadas; integración omitida solo en ese comando por ausencia de TEST_DATABASE_URL y ejecutada realmente con el runner aislado.
- `npm.cmd run test:integration -- --closings-only`: 6 casos nuevos de cierres aprobados (7 resultados contando contenedor), además de las regresiones dirigidas de transferencias/compensaciones. Cubre ADMIN/STAFF y gimnasio ajeno, turno abierto, importes/motivo inválidos, duplicados simultáneos, contenido cambiado con misma clave, versiones obsoletas concurrentes, cadena antes/después, auditoría única completa, original intacto, turnos nuevos independientes, movimientos tardíos rechazados, fecha Guatemala de cierre histórico, reporte comercial sin cambios y restricciones SQL/inmutabilidad.
- `npm.cmd run test:integration` final: **48 casos de servicios aprobados**, sin contar contenedores (6 cierres, 9 compensaciones, 5 transferencias, 12 generales, 4 empleados, 12 caja/migración); **15 escenarios Edge aprobados juntos**. El caso nuevo verifica STAFF sin formulario/exportación, ADMIN corrigiendo un turno de STAFF, original intacto, una auditoría, persistencia al recargar y ambos valores en Reportes/CSV; la corrección no aparece como ingreso.
- Migraciones en clúster aislado, seed de prueba repetido, persistencia tras reinicio y respaldo/restauración con comparación de contenido de **19 tablas**, incluida CashClosingCorrection, aprobados. Destino nuevo sin sesiones; sobrescritura rechazada. Clústeres detenidos y retirados. Las pruebas no enviaron mensajes reales.

Migración `20261127000100_cash_closing_corrections` aplicada **solo en bases de prueba**. Pendiente operativo: respaldo, aplicar migraciones pendientes, regenerar Prisma/reiniciar. La base mastergym no fue modificada. No se probó Turbopack en este bloque; el build usado y aprobado es Webpack.

Verificación manual tras desplegar: Caja → turno cerrado → «Corregir contado del cierre», ingresar contado distinto y motivo; comprobar original, versión vigente y auditoría. Reportes → «Cierres del periodo: original y vigente» → CSV. STAFF solo ve sus turnos e historial. Reapertura física no implementada; no iniciar otro pendiente en este bloque.

## Compensaciones de Payment y SalePayment — 27 de noviembre de 2026

ADMIN registra anulación total sin compensaciones previas, o devoluciones parciales/totales con motivo, confirmación y método original. Compensation/CompensationItem conservan originales e historial inmutable; idempotencia y revisión bloquean duplicados concurrentes y formularios obsoletos. Límite acumulado de importe/unidades. Membresía parcial conserva acceso; total cancela. Productos usan precio histórico y reposición solo de unidades recuperadas vendibles. Efectivo sale del turno ADMIN abierto sin duplicar CashMovement ni alterar cierres previos; transferencia exige referencia. Reportes/CSV y recibos muestran original, reintegros y neto, por fecha de cada operación.

Prisma, TypeScript, ESLint, build Webpack y 16 pruebas unitarias aprobados; integración omitida solo en npm test y ejecutada aparte. Runner aislado: 42 casos de servicios aprobados (9 nuevos, 5 transferencias, 12 generales, 4 empleados, 12 caja/migración), sin contar contenedores. Nuevos casos: duplicados con misma/distinta clave, parciales y tope acumulado, permisos/tenant, importes inválidos, comprobación de originales intactos, stock sin doble reposición y reservas preservadas, cancelación de acceso, turno cerrado/sin saldo, carrera devolución/cierre, referencia bancaria, fecha de reporte, inmutabilidad y rollback ante stock máximo.

Navegador: 12 de 14 escenarios aprobaron en la primera suite completa. Se corrigió una carrera de la prueba de clientes (esperar persistencia antes de recargar) y un selector de alerta ambiguo en la prueba nueva; ambos aprobaron en repetición con E2E_GREP. El caso nuevo comprueba límite excedido, devolución parcial/total, cancelación de membresía, recibo neto, anulación de venta, stock, caja y CSV. No se afirma una única ejecución de 14 casos aprobados juntos. Respaldo/restauración comparó 18 tablas, incluidas Compensation y CompensationItem, sin sesiones y rechazando sobrescribir destino. Migraciones, seed aislado repetido y reinicio PostgreSQL correctos; clústeres retirados.

Repetir dirigido: `npm.cmd run test:integration -- --refunds-only`. Migración `20261126000200_compensations` aplicada solo en bases temporales. Pendiente operativo: respaldo y migraciones, regeneración Prisma/reinicio; mastergym no se modificó. Para verificar, abrir un cobro confirmado como ADMIN y usar «Registrar anulación o devolución», comprobando neto, historial y efectos. El siguiente bloque de cierres fue solicitado expresamente mientras se terminaban estas pruebas.

## Transferencias de productos — 26 de noviembre de 2026

Implementado POS por transferencia con referencia y comprobante privado PNG/JPEG ≤ 2 MB, bandeja ADMIN, aprobación/rechazo auditados, permisos por gimnasio/autor y recibo solo confirmado. `reservedStock` distingue stock físico y disponible. Pendiente reserva sin descuento; aprobar descuenta y libera una sola vez; rechazar libera sin movimiento físico. Reservas sin vencimiento automático; no entregar antes de aprobar. Ventas y ajustes respetan las reservas. Precios/costos históricos se conservan, aunque se desactive el producto. Reportes cuentan pendientes de ambas fuentes y reconocen ingresos por transferencia en la fecha de aprobación. No se modificaron entradas/salidas de caja.

- Prisma válido; TypeScript, ESLint y build de producción `npm.cmd run build -- --webpack` correctos. Se corrigió un problema transitorio de codificación UTF-8 durante la edición antes del build final. No se repitió Turbopack en este bloque.
- `npm.cmd test`: 16 pruebas aprobadas; integración omitida en ese comando por falta de TEST_DATABASE_URL y ejecutada realmente con el runner aislado.
- `npm.cmd run test:integration -- --sales-only`: 5 casos nuevos aprobados (6 resultados incluyendo contenedor). Cubre evidencia obligatoria/tipo/tamaño, importe exacto, solicitud duplicada concurrente, reserva, bloqueo de sobreventa/ajustes, ADMIN/tenant, doble aprobación con un movimiento y una auditoría, doble rechazo sin descuento, decisiones opuestas, competencia entre reservas y reportes por fecha de aprobación/contador pendiente.
- Runner integrado: 33 casos de servicios aprobados, sin contar contenedores (5 nuevos, 12 generales, 4 de empleados, 12 de migración/caja). Migraciones, seed repetido y persistencia tras reinicio PostgreSQL correctos.
- Navegador Edge: las 12 regresiones aprobaron en la ejecución completa inicial. El caso nuevo falló primero por inferencia de tipos en un dato SQL de prueba y luego por nombre accesible ambiguo del selector; corregidos ambos. Repetición con `E2E_GREP='product transfer evidence'` aprobada: STAFF presenta comprobante, reserva sin descuento, descarga privada (401 sin sesión), ADMIN encuentra la notificación, aprueba con descuento y rechaza otra solicitud liberando la reserva. No se afirma una ejecución única con los 13 casos aprobados juntos.
- La repetición final también verificó respaldo/restauración de contenido de 16 tablas, incluido `SalePayment` con evidencias, en una base nueva `mastergym_restore_test`; sin sesiones y sin permitir sobrescribir el destino. Todos los clústeres temporales fueron detenidos y retirados. `git diff --check` correcto.

La migración nueva `20261126000100_sale_transfers` se aplicó solo en bases aisladas. **Pendiente operativo:** crear respaldo, aplicar migración y regenerar Prisma/reiniciar antes de usar el nuevo POS en mastergym. No se modificaron datos operativos, no se ejecutó seed operativo y no se enviaron mensajes reales.

Verificación manual tras desplegar: registrar una transferencia en Ventas con comprobante; comprobar stock físico/reservado/disponible en Inventario; revisar desde Notificaciones como ADMIN, aprobar o rechazar con motivo y verificar que recargar/reintentar no descuente dos veces. El rechazo no genera recibo confirmado ni ingreso. No iniciar otra fase como parte de este bloque.

## Preparación del commit inicial (26 de noviembre de 2026)

Identidad de autor configurada solo en este repositorio con el nombre y correo indicados por el usuario; `git var GIT_AUTHOR_IDENT` aprobado. `git check-ignore` confirma las exclusiones de `.env`, respaldos, uploads y generados; revisión del índice sin esas rutas y `git diff --check` sin errores. Sin remotos configurados. No se ejecutaron pruebas de aplicación ni se accedió a bases: este bloque solo revisa Git. La falta de identidad indicada más abajo corresponde al estado histórico anterior.

## Gestión de empleados y despliegue de caja (26 de noviembre de 2026)

Implementados alta, edición, activación/desactivación y restablecimiento de contraseña por ADMIN. Conserva último ADMIN activo, rechaza formularios obsoletos y desactivación con turno abierto, revoca sesiones al editar/restablecer y mantiene historial. El login verifica también el correo tras bloquear la fila. No se modificaron cuentas operativas ni contraseñas durante las pruebas.

Verificación: build de producción con Webpack correcto; TypeScript y ESLint correctos; 16 pruebas unitarias aprobadas (integración omitida en npm test y ejecutada aparte). Runner aislado con E2E_GREP: 12 casos generales PostgreSQL, 4 de empleados y 12 de migración/movimientos de caja aprobados, sin contar contenedores. Prueba Edge de crear, restablecer, desactivar y denegar acceso STAFF aprobada; captura revisada. Los otros escenarios de navegador no se repitieron en este bloque. Se ajustaron la espera del login en arranque frío y el selector del formulario plegado; no se relajaron verificaciones de negocio. Desactivada la captura automática ARIA de formularios de acceso en fallos.

El runner verificó persistencia tras reinicio, respaldo y restauración de contenido de 16 tablas, incluyendo movimientos de caja y las nuevas cuentas aisladas. Clúster detenido y retirado. En mastergym se creó respaldo previo y se aplicó la migración pendiente 20261125000100_cash_balance: db:status confirma las 9 migraciones al día. No se creó una migración para empleados porque reutiliza User.

Prueba manual: reiniciar Next.js, entrar como ADMIN a Empleados y gestionar una cuenta autorizada. STAFF no debe acceder. El último ADMIN no puede desactivarse ni perder el rol. La recuperación es mediante otro ADMIN; aún no hay recuperación por correo ni cambio autónomo de contraseña STAFF. Git continúa sin commit inicial por falta de identidad de autor; no se inventó ni configuró una identidad.


## Corrección de caja y respaldo (25 de noviembre de 2026)

`20261125000100_cash_balance` sustituye `expected >= opening` por `expected >= 0` sin reescribir migraciones aplicadas. Conserva las demás invariantes del cierre y agrega `cash_movement_positive` como `NOT VALID`: preserva movimientos históricos y exige montos positivos en escrituras nuevas. La prueba de migración reproduce primero el fallo original y aplica el archivo nuevo sobre tablas temporales con un movimiento histórico cero.

`addCashMovement` comparte el bloqueo transaccional por gimnasio de cobros y cierres. La idempotencia verifica gimnasio, turno, responsable, tipo, monto Decimal y motivo normalizado. Los retiros no pueden exceder el efectivo disponible; página, validación y cierre reutilizan `expectedCash`.

Verificación dirigida:

- `npm.cmd run db:validate`: correcto.
- `npm.cmd run typecheck` y `npm.cmd run lint`: correctos.
- `npm.cmd run build -- --webpack`: compilación de producción y TypeScript correctos. `npm.cmd run build` con Turbopack falló al conectar su subproceso de CSS, tanto dentro como fuera del sandbox; se conserva como limitación pendiente del entorno de compilación. No se cambiaron configuración ni dependencias.
- `node --conditions=react-server --import tsx --test tests/cash.test.ts`: 3 pruebas aprobadas.
- `npm.cmd run test:integration -- --cash-only`: 12 casos aprobados (14 resultados incluyendo los dos contenedores), sin omisiones. Cubre permisos ADMIN/STAFF y gimnasio, cierres ajenos, idempotencia completa, reintentos, retiros exactos/excesivos, importes inválidos, restricciones SQL y cierres bajo el fondo inicial o en cero. Las carreras encolan las operaciones observando `pg_locks`: retiro antes/después del cierre, doble retiro y misma clave con contenido diferente.
- El saldo incluye `Payment` y `SalePayment` confirmados en efectivo, entradas y salidas; excluye transferencias y cobros fuera del turno. La restauración compara cantidad y hash de contenido de 16 tablas, incluida `CashMovement` con filas. Rechaza restaurar otra vez al mismo destino y verifica que el destino no tenga sesiones. El modo dirigido no crea sesiones: esa comprobación no demuestra por sí sola su exclusión del respaldo.

Las nueve migraciones se aplicaron exclusivamente a un clúster PostgreSQL nuevo; respaldo y restauración se realizaron en `mastergym_test` y `mastergym_restore_test`. El primer intento de conexión fue bloqueado por el sandbox; la ejecución con acceso local permitido aprobó. La repetición final del runner también aprobó; los clústeres temporales se detuvieron y retiraron. No se ejecutaron seed, navegador ni la suite global en este bloque. La base operativa no fue modificada.

Para repetir: ejecutar los comandos dirigidos anteriores. En un entorno de prueba, abrir con Q 10.00, retirar Q 1.00 como ADMIN y cerrar con Q 9.00; un retiro mayor al disponible o posterior al cierre debe rechazarse. Pendiente de despliegue: respaldar la base operativa y aplicar la nueva migración antes de usar estos cambios allí.

## Fase 7: WhatsApp asistido y recuperación (24 de noviembre de 2026)

Build, TypeScript y ESLint correctos; 13 pruebas unitarias aprobadas. Integración PostgreSQL: 12 casos (13 contando contenedor), con consentimiento, aislamiento, propiedad STAFF, idempotencia, número cambiado y estados manuales auditados. Los 11 escenarios Edge aprobaron en ejecución completa; se corrigió una espera de cierre de sesión en la prueba QR que causaba una carrera. El escenario nuevo preparó el borrador, inspeccionó el redirect sin seguirlo y registró una declaración manual. No se enviaron mensajes ni se contactó a WhatsApp durante las pruebas. Captura revisada.

Después del navegador, el runner creó un dump custom y lo restauró en una base NUEVA del clúster temporal. Comparó cantidad y hash de contenido de 16 tablas operativas, incluidas evidencias, pagos, ventas, stock, caja y mensajes. Session quedó vacía y un segundo intento de restaurar al mismo destino fue rechazado. Migraciones, seed repetido y persistencia tras reinicio correctos; clúster detenido y retirado.

En la base operativa: respaldo previo creado, migración 20261124000700_assisted_messages aplicada, db:status actualizado y segundo respaldo posterior creado en backups/. Ambos cuentan con manifiesto SHA-256. No se restauró sobre mastergym ni se modificaron credenciales. Los respaldos no están cifrados; consulta respaldos.md para protección y recuperación.

Pendiente: envío/entrega real mediante WhatsApp oficial, passkeys, programación/cifrado de respaldos y pruebas físicas de cámara/USB/impresora. La configuración de contactos no conecta cuentas externas. Reinicia Next.js para cargar el cliente Prisma actualizado.


## Fase 6: caja y reportes (24 de noviembre de 2026)

Build con TypeScript, ESLint y 12 pruebas unitarias aprobados. Integración PostgreSQL: 11 casos aprobados (12 con contenedor). Caso nuevo verifica apertura idempotente, rechazo de segundo turno, cobros de membresías y productos asociados automáticamente, cierre exclusivo del dueño, motivo obligatorio ante diferencia, cierre repetido con una sola auditoría, saldo cerrado inmutable y efectivo posterior sin turno. El reporte suma Q 21.45 exactamente, excluye pendientes/rechazados, distingue Q 0.30 sin turno y respeta gimnasio/empleado. Fechas inválidas rechazadas y límite Guatemala UTC−06 comprobado.

Navegador: 9 escenarios previos aprobaron en ejecución completa. El nuevo escenario de apertura/cierre con diferencia, permisos de exportación y CSV aprobó en repetición dirigida después de corregir un selector ambiguo de alerta. Captura de Reportes sin ingresos revisada; no se inventan cifras. Persistencia tras reinicio PostgreSQL y seed repetido correctos. Clúster temporal detenido y retirado.

Migración 20261124000600_cash aplicada a mastergym; db:status confirma esquema actualizado. No se crearon turnos ni cobros ficticios operativos. Reiniciar Next.js tras regenerar Prisma. Prueba manual: abrir Caja, cobrar, comparar esperado y contado, cerrar; ADMIN filtra Reportes y descarga CSV.

Alcance: turnos individuales; cobrar sin turno permitido y señalado, sin asociación retroactiva. No hay egresos/retiros, reapertura, conciliación bancaria ni filtros de reporte por empleado/método (sí desglose). Exportaciones de hasta 366 días se procesan en memoria; evaluar paginación/streaming antes de escalar a grandes volúmenes.


## Fase 5: inventario y ventas en efectivo (24 de noviembre de 2026)

Prisma válido; compilación con TypeScript, ESLint y 12 pruebas unitarias correctos. Integración aislada: 10 casos aprobados (11 contando el contenedor), con ajustes idempotentes, stock no negativo, permisos ADMIN, aislamiento, cobro exacto (3 × Q 0.30 = Q 0.90), venta concurrente con un solo descuento y rechazo de versión obsoleta. Se corrigió una relación anidada de Prisma detectada por estas pruebas antes de migrar la base operativa.

Los 9 escenarios Edge aprobaron, incluyendo las regresiones de auth/clientes/QR/pagos y el nuevo recorrido: ADMIN crea producto y entrada de 10 unidades, STAFF vende 2 por Q 10.50, obtiene recibo y quedan 8 incluso tras recargar; STAFF no accede a Inventario. Captura del recibo revisada. Migración/seed repetido y persistencia después de reiniciar PostgreSQL correctos. Clúster temporal detenido y retirado.

Migración 20261124000500_inventory aplicada a mastergym; db:status actualizado. No se crearon productos ni ventas ficticias en la base operativa. Reiniciar Next.js tras regenerar Prisma.

Límites: POS de productos solo en efectivo; transferencias de productos y devoluciones/anulaciones pendientes. Catálogo ADMIN busca hasta 100 resultados, POS carga hasta 500 productos disponibles; historial muestra últimos 50 registros. Costos de compra visibles solo a ADMIN. Caja y reportes aún no incorporados: deberán agregar Payment y SalePayment confirmados.


## Fase 4: pagos y aprobaciones (24 de noviembre de 2026)

Implementados: efectivo confirmado, transferencias pendientes con comprobante privado PNG/JPEG de hasta 2 MB, aprobación/rechazo ADMIN, activación transaccional y recibos internos imprimibles/descargables. Ningún recibo se presenta como factura FEL.

Verificación: build con TypeScript y ESLint correctos; 12 pruebas unitarias aprobadas. Integración en PostgreSQL temporal: 9 casos aprobados (10 contando el contenedor), incluyendo cobros concurrentes sin duplicados, aislamiento por gimnasio, permisos, importes exactos, rechazo, evidencia inválida y aprobación idempotente con una sola auditoría. Transferencias pendientes excluidas del agregado de ingresos confirmados. Migración/seed idempotente y persistencia tras reiniciar PostgreSQL correctos.

Navegador: los 7 escenarios anteriores aprobaron durante la primera ejecución de esta fase. El escenario nuevo de cobro efectivo y transferencia se repitió de forma dirigida y aprobó completo: descarga de recibo, evidencia privada, rechazo sin sesión (401), notificación y aprobación ADMIN, membresía ACTIVE. Se corrigieron el nombre accesible del selector de método y la espera de cierre de sesión en la prueba. Capturas de recibo impreso y pago confirmado revisadas. El runner detuvo y retiró su clúster temporal.

Migración `20261124000400_payments` aplicada a la base operativa `mastergym`; `db:status` confirma esquema actualizado. No se introdujeron pagos de prueba en la base operativa. Reiniciar Next.js si estaba abierto antes de regenerar Prisma.

Prueba manual: crear una solicitud de membresía, abrir Pagos y registrar efectivo recibido o transferencia con evidencia; ADMIN revisa esta última en Notificaciones. Confirmar que solo el pago confirmado activa la membresía y permite descargar el recibo. La aprobación bancaria es manual; no existe conexión automática al banco. Anulaciones/reembolsos, caja e inventario quedan pendientes.


## Fase 3: QR y acceso

12 pruebas unitarias aprobadas; 8 casos de integración PostgreSQL aprobados (9 contando el contenedor); 7 escenarios de navegador Edge aprobados. TypeScript, ESLint y build correctos. Validado: QR decodificable, descarga PNG privada, aislamiento del endpoint, impresión sin controles de UI, cámara con video sintético, error de permiso de cámara, entrada USB simulada como teclado+Enter, liberación de cámara, revocación, concurrencia sin doble asistencia y excepciones ADMIN auditadas.

La integración rechaza membresías pendientes/futuras/vencidas/congeladas y clientes archivados. Prueba el vencimiento inclusivo y los tokens QR únicos, rotados/revocados. Las membresías ACTIVE de prueba existen exclusivamente en el clúster temporal; no se activaron membresías operativas. Capturas de impresión y pantalla móvil revisadas.

Migración `20261123000300_access_qr` aplicada a `mastergym`; esquema actualizado. Pendiente de verificación física: cámara real, lector USB e impresora del gimnasio. No se afirma haber probado esos dispositivos.

## Avance de fase 2

Implementados y verificados: alta/edición/archivo de clientes, advertencia de duplicados, cambios concurrentes, restricción ADMIN de planes/archivo/cancelación, solicitudes pendientes con Decimal exacto, conservación de precio histórico, idempotencia, rechazo de superposiciones y referencias a otro gimnasio. Fechas inclusivas y año bisiesto cubiertos por pruebas unitarias.

Resultados: TypeScript, ESLint y build correctos; 10 pruebas unitarias aprobadas. Integración PostgreSQL: 7 casos aprobados (8 incluyendo el contenedor de suite). Navegador Edge: 6 escenarios aprobados, incluido ADMIN creando un plan y STAFF creando/editando cliente y solicitando membresía. Migración `20261123000200_customers_memberships` aplicada también a `mastergym`; `db:status` confirma esquema actualizado. Los datos de prueba se crearon únicamente en el clúster desechable.

La fase 2 no implementa todavía fotografía opcional de cliente ni congelación. Activación e historial de pagos quedan vinculados a fase 4; QR y asistencia a fase 3.

## Estado de verificación

Verificado el 23 de noviembre de 2026 en Windows, Node.js 26.13.1, PostgreSQL 19 y Microsoft Edge. Inicialmente se verificó con un clúster temporal. Posteriormente se conectó la instalación operativa con el usuario PostgreSQL `postgres` indicado por el usuario: creación de `mastergym`, migración y seed correctos. Se verificaron los hashes de las cuentas ADMIN/STAFF contra sus contraseñas configuradas, sin imprimir secretos.

| Verificación | Comando / método | Resultado |
| --- | --- | --- |
| Esquema Prisma | `npm.cmd run db:validate` | Correcto. |
| TypeScript | `npm.cmd run typecheck` | Correcto, sin errores. |
| Lint | `npm.cmd run lint` | Correcto, sin errores ni advertencias. |
| Pruebas unitarias | `npm.cmd test` | 8 aprobadas; integración omitida en este comando por falta de TEST_DATABASE_URL, ejecutada aparte abajo. |
| Compilación de producción | `npm.cmd run build` | Correcta, sin conexión a base requerida durante el build. |
| Navegación y autenticación | Playwright dentro de `test:integration` | 5 pruebas aprobadas en Edge: permisos, sesiones, CSRF, tenant y navegación móvil. |
| Integración aislada y persistencia | `npm.cmd run test:integration` | 6 casos PostgreSQL aprobados; migración, seed repetido sin cambiar contraseñas y persistencia tras reinicio correctos. Clúster detenido y eliminado. |
| Dependencias | `npm.cmd audit` | 0 vulnerabilidades. |
| Revisión visual | Capturas de login/dashboard en escritorio y móvil | Revisadas; menú móvil oculto/cerrable y tablas desplazables. |
| Sin conexión configurada | Navegador en localhost:3000 sin DATABASE_URL | Login visible; acceso rechazado con mensaje de configuración; health 503. |
| Conexión operativa | `db:setup`, `db:migrate`, `db:seed` y verificación de credenciales | Correcta en localhost:5432/mastergym; ambas cuentas verificadas. |
| Scripts Windows | Analizador sintáctico de PowerShell | Correcto: `configure-local.ps1` y `start-dev.ps1`. |
| Límites de preparación de base | Ejecutar helper sin URL, con host remoto y con otro nombre de base | Correcto: los tres casos se rechazan con código 1 y mensajes sin credenciales. |

## Casos de FASE 1

- Contraseña correcta/incorrecta y validación de longitud; no devolver hashes ni errores de base al cliente.
- Cookies protegidas, vencimiento y revocación de sesión.
- STAFF no obtiene `/api/admin/users` ni la pantalla administrativa.
- ADMIN solo consulta cuentas de su gimnasio. El tenant no se acepta desde parámetros manipulables.
- El dashboard de STAFF solo muestra su actividad y sesiones autorizadas.
- Límite de intentos de acceso y verificación de origen en operaciones de sesión.
- Base no disponible: informar error real; nunca simular un acceso exitoso o un dashboard válido.
- Vista de escritorio y móvil sin botones que simulen módulos pendientes.

Las pruebas de integración deben aislar sus datos y evitar tocar cuentas operativas. La suite aislada usa los binarios PostgreSQL instalados, puertos temporales y credenciales aleatorias en el entorno del proceso; aplica migraciones/seed y verifica el comportamiento contra una aplicación de prueba. `TEST_DATABASE_URL` se reserva para una base desechable cuando una prueba individual la requiera; nunca debe apuntar a una base de producción. Consultar la configuración efectiva de las pruebas antes de ejecutarlas.

Para repetir toda la integración: `npm.cmd run build` y después `npm.cmd run test:integration`. El runner usa `C:\Program Files\PostgreSQL\19\bin`; define `PG_BIN` si tus binarios están en otra carpeta. Edge debe estar instalado; `PLAYWRIGHT_CHANNEL` permite seleccionar otro canal ya instalado. `test:e2e` solo ejecuta el navegador contra un servidor de pruebas previamente configurado; sin sus variables se omite, por lo que se recomienda el runner completo. Capturas y resumen quedan en `test-results/`, ignorado por Git. Los servidores temporales se detienen al terminar.

## Casos reservados para fases posteriores

Clientes editables, QR únicos/revocados, membresías vencidas, transferencias pendientes fuera de ingresos, confirmación idempotente, inventario sin doble descuento y cálculos monetarios exactos se verificarán al implementar sus entidades. No están aprobados ni implementados en FASE 1.

## Revisión manual

Seguir el apartado de verificación en `README.md` con ambas cuentas. Después de cerrar sesión, comprobar que una petición con la cookie antigua ya no obtiene información. Reiniciar el proceso de aplicación para comprobar que PostgreSQL conserva datos; el navegador por sí solo no demuestra persistencia.

## Bloque 1A: Entradas/salidas extra en caja (24 de noviembre de 2026)

Modelo `CashMovement` (INCOME/EXPENSE) con motivo obligatorio ≥ 10 caracteres, responsable y aislamiento por gimnasio. Solo ADMIN puede registrar. Movimientos incluidos en el cálculo de efectivo esperado al cierre (`cashTotals`). UI con formulario select tipo/monto/motivo y tabla de movimientos del turno. Migración `20261124210456_cash_movements`. TypeScript, ESLint y build correctos.


## Entrada en vivo y Reportes comparativos (17 de diciembre de 2026)

`typecheck`, `lint` y `format:check` correctos. `test:integration -- --reports-only`: 7 aprobadas, incluida la comparación del período anterior contra pedir ese tramo por separado (filtros vacío, efectivo y empleado). `test:integration -- --simple-ui`: 25 aprobadas, con el nuevo `access-live.spec.ts` (búsqueda en vivo, Enter registra, contador y filtros automáticos de Reportes). No ejecutada la suite completa con módulos heredados; el lector de huella no existe aún y no se probó hardware.


## Tablas en teléfono y fase 1 del rediseño (17 de diciembre de 2026)

`format:check`, `typecheck` y `lint` correctos. `test:integration -- --simple-ui`: 26 aprobadas, con `mobile-tables.spec.ts` (390 px, claro y oscuro, 11 pantallas: ninguna tabla ni la página se desplaza de lado) y `theme.spec.ts` (legibilidad en ambos temas) sobre los nuevos tokens. Contrastes WCAG medidos por cálculo (tinta sobre lima 13,8; muted 5,2; arena 4,6). No verificado: revisión visual fina pantalla por pantalla (fases 2 a 4) ni dispositivo físico.


## Rediseño, fase 2 (17 de diciembre de 2026)

`typecheck`, `lint`, `format:check` y `build` correctos. `test:integration -- --simple-ui`: 26 aprobadas (menú, barra inferior móvil, Inicio por rol, desbordes a 390 px y legibilidad en claro y oscuro con marcas blanca, amarilla y propia). Revisión visual por capturas de Inicio (dueño y recepción, escritorio y móvil, claro y oscuro). Las pruebas de móvil que abrían el menú con «Abrir menú» ahora usan «Más» de la barra inferior. No verificado: teléfono físico ni el resto de pantallas (fases 3 y 4).


## Rediseño, fase 3 (17 de diciembre de 2026)

`typecheck`, `lint` y `build` correctos; `test:integration -- --simple-ui`: 27 aprobadas con la fase 3 aplicada (incluye temas claro y oscuro, desbordes a 390 px y tablas del teléfono). Revisión visual por capturas de Ingreso, Clientes, Cobranza, Pagos, Nuevo cliente y Entrada en escritorio y teléfono, claro y oscuro. No revisado a ojo: perfil del cliente ni paneles laterales; sin teléfono físico.


## Auditoría de vistas internas (17 de diciembre de 2026)

Causa raíz: `Gym.primaryColor` era `#000000` y la marca personalizada pintaba de negro botones y enlaces; además `mensajes/*` y los formularios usaban marcado sin estilos del sistema. `typecheck`, `lint`, `format:check`, `build` y `npm test` (54) correctos; `test:integration -- --simple-ui`: 26 aprobadas (incluye contraste claro/oscuro de todas las rutas). Captura revisada de WhatsApp asistido en escritorio claro; la de teléfono oscuro cayó con el menú abierto y no es concluyente. No se revisó a ojo el resto de rutas tras esta auditoría.


## Rediseño, fase 4 (17 de diciembre de 2026)

`typecheck`, `lint` y `format:check` correctos; `build` y `test:integration -- --simple-ui`: 26 aprobadas (contraste claro/oscuro de todas las rutas, desbordes a 390 px). Capturas revisadas en escritorio: Vender, Productos, Planes, Caja, Gastos, Empleados, Ajustes, WhatsApp Business oficial y Reportes. No revisado a ojo en teléfono ni con datos (caja abierta, ventas, reportes con movimientos); sin teléfono físico.


## Ficha del cliente como tablero (17 de diciembre de 2026)

`typecheck`, `lint`, `format:check` y `build` correctos; `test:integration -- --simple-ui`: 26 aprobadas (contraste claro/oscuro, desbordes a 390 px, flujos de QR, tarjeta, foto y WhatsApp en la ficha). Captura revisada en escritorio claro y oscuro con un cliente sin membresía; no se vio con membresía vigente, ni en teléfono real.


## Teléfono: grupos plegables (17 de diciembre de 2026)

`typecheck`, `lint`, `format:check` y `build` correctos; `test:integration -- --simple-ui`: 27 aprobadas (sin desbordes a 390 px ni tablas cortadas, claro y oscuro). Capturas a 390 px revisadas de Inicio, ficha del cliente, Configuración y lista de Clientes (Inicio pasó de unos 7500 px a unos 2300 px). No revisadas a ojo tras el cambio: Reportes, Vender, Productos ni modo oscuro; sin teléfono físico.


## Inicio en teléfono, dos iteraciones (17 de diciembre de 2026)

`typecheck`, `lint`, `format:check` y `build` correctos; `test:integration -- --simple-ui`: 28 aprobadas con la versión final. Capturas a 390 px de Inicio de dueño y de recepción, claro y oscuro, revisadas tras cada iteración. No probado en teléfono físico; la píldora «Abrir caja» solo navega a Caja.


## Pulido de frontend, fase A (18 de diciembre de 2026)

`typecheck`, `lint` y `build` correctos; `npm test`: 54 de 55 aprobadas (1 omitida); `test:integration -- --simple-ui`: 27 aprobadas, incluida la nueva prueba de archivar con diálogo y aviso «Socio archivado». `format:check` solo falla en 3 archivos ajenos al cambio (`AUDIT_REPORT.md`, `components.json`, `PROJECT_STATUS.md`). No se revisaron capturas ni teléfono físico; el aviso de otras operaciones (plan, gasto, caja) no tiene prueba propia.


## Ingreso con rostro o huella, mejoras (18 de diciembre de 2026)

`typecheck`, `lint` y `build` correctos; `test:integration -- --simple-ui`: 28 aprobadas, incluida la prueba del orden en el ingreso y del aviso en Inicio. No se probó una activación real con rostro o huella (requiere un dispositivo con biometría), ni la migración `20261216000100_passkey_login_without_gym` en Supabase, que sigue pendiente.


## Pulido de frontend, fase B (18 de diciembre de 2026)

`typecheck`, `lint` y `build` correctos; `test:integration -- --simple-ui`: 29 aprobadas, incluida la prueba nueva de planes (crear en panel, aviso «Plan guardado», panel que se cierra) y de la ficha (datos en lectura, panel de edición, Escape, «Solicitud sin cobro»). Se actualizaron las pruebas que usaban los formularios abiertos (plan en conflicto, emergencia y notas, marca). No se revisaron capturas del panel en escritorio ni teléfono; las suites históricas de `auth.spec` y `gym-brand.spec` se ajustaron pero no se ejecutaron (fuera de `--simple-ui`).


## Producción, fase 1: estabilidad (18 de diciembre de 2026)

Diagnóstico de solo lectura y cambios mínimos. Los 4 `catch {}` vacíos quedaron documentados (y el de `WHATSAPP_CONFIG_JSON` avisa en el registro sin imprimir su contenido). Revisión de consultas sin `take`: las restantes están acotadas por `in:` de identificadores, por rango de fechas o por diseño (no omitir socios en silencio); no se cambió ninguna. Vercel ya usa la región `iad1` (misma zona que Supabase us-east-2) y el pooler de transacciones (6543). `format:check` (ts/tsx/mjs), `typecheck`, `lint` y `build` limpios; `npm test`: 54 aprobadas, 1 omitida; `test:integration -- --simple-ui`: 29 aprobadas. Sin errores de runtime en Vercel en las últimas 24 h.


## Producción, fase 2: velocidad (18 de diciembre de 2026)

Cambios: la sesión (`getSession`) y la marca (`getGymBrand`) se resuelven una vez por solicitud con `cache` de React; el layout pide marca y licencia a la vez; la ficha del socio pasó de 9 consultas en fila a una sola tanda en paralelo; Pagos e inventario lanzan sus lecturas juntas; la vista previa de Markdown (react-markdown y remark-gfm, unos 150 KB) se carga solo al abrirla. Medición sobre `.next` (JS del cliente por ruta, sin comprimir): planes 415 → 271 KB, empleados 415 → 271 KB, configuración 415 → 271 KB, caja 414 → 270 KB, gastos 420 → 276 KB, ficha del socio 433 → 289 KB, inventario 434 → 290 KB (unos 35 % menos); las rutas que ya estaban en ~260–295 KB no cambian. No se midió el tiempo de respuesta real en Vercel ni en dispositivos; el caché por solicitud y el paralelismo reducen consultas pero su ganancia en milisegundos no está medida. `typecheck`, `lint`, `format:check`, `build` limpios; `npm test`: 54 aprobadas, 1 omitida; `test:integration -- --simple-ui`: 29 aprobadas.


## Mi cuenta rediseñada (19 de diciembre de 2026)

Dos tarjetas (contraseña/códigos con control segmentado y rostro o huella con lista de dispositivos), botones principales, ojo en las contraseñas, confirmación al quitar un dispositivo y códigos con «Copiar todos». `typecheck`, `lint`, `format:check` y `build` limpios; `npm test`: 54 aprobadas, 1 omitida; `test:integration -- --simple-ui` con una captura temporal: 30 aprobadas. Capturas revisadas en escritorio claro y a 390 px (se corrigió un desborde de la segunda tarjeta en teléfono); el último ajuste de tamaño de una etiqueta no se volvió a capturar. No se activó una huella real; la prueba de passkey de `auth.spec` se actualizó pero no se ejecutó.

## Acabado visual de textos y enlaces (19 de diciembre de 2026)

Recorrido temporal de las pantallas principales de ADMIN y STAFF a 1280 px y 390 px. Enlaces de acción, desplegables, avisos, respaldos, licencia y WhatsApp oficial pasan a botones, avisos y estados vacíos; se corrigió un recorte en Pagos en teléfono. La repetición del recorrido no encontró elementos cortados ni desbordes. `typecheck`, `lint`, `format:check` y `build` limpios; `npm test`: 54 aprobadas, 1 omitida; `test:integration -- --simple-ui`: 29 aprobadas. Capturas revisadas solo en una parte de las pantallas y en tema claro. No se recorrieron el portal del socio, `/recuperar`, ni pantallas de detalle de pago o venta.

## Producción fase 3: acabado visual (19 de diciembre de 2026)

Esqueletos de carga en Entrada, Mi cuenta, Inscribir, Importar y WhatsApp oficial (no en rutas con `[id]` ni en módulos desactivados, para no convertir un 404 en 200); singular y plural correctos; estados vacíos en el portal del socio; `/recuperar` rediseñada. `lint`, `format:check` y `build` limpios; `npm test`: 54 aprobadas, 1 omitida; `test:integration -- --simple-ui`: 29 aprobadas. Capturas temporales revisadas en parte, en claro y oscuro. No se capturaron los esqueletos. El portal del socio, clases, rutinas y promociones están desactivados en modo simple y no se revisaron en pantalla. El último cambio de peso del título de `/recuperar` no se volvió a capturar. No se usó 21st.

## Inicio en teléfono, WhatsApp «pago y acceso» y fotos en varios formatos (21 de diciembre de 2026)

Inicio en teléfono ahora usa pestañas fijas (Resumen, Mes, Seguimiento con contador, Actividad, Finanzas para ADMIN) en lugar de filas desplegables; en escritorio todo sigue visible como antes. Accesos rápidos de 4 mosaicos (Entrada, Vender, Inscribir, Caja) y «Gestión del negocio» en mosaicos de 2 columnas. WhatsApp: nuevo tipo «Pago y acceso» (plan, vigencia y cómo entrar con el QR) que es el predeterminado si hubo un pago confirmado en los últimos 3 días; el envío sigue siendo asistido (PREPARED / MANUAL_REPORTED) y la tarjeta ahora aparece arriba del recibo en `/pagos/[id]`. Fotos: producto, comprobantes y foto del socio aceptan PNG, JPG y WebP (el WebP de comprobantes/foto se guarda como JPEG; el producto se re-codifica a PNG; límite de producto sube a 2 MB; en el teléfono las fotos pesadas o HEIC se reducen a JPEG antes de enviarse).

`typecheck`, `lint`, `format:check` y `build` limpios; `npm test`: 55 aprobadas (incluye JPEG/WebP de producto y conversión de WebP), 1 omitida. Capturas a 390 px de Inicio ADMIN y STAFF revisadas (Resumen, Seguimiento, Actividad). No se probó el envío real de WhatsApp ni la subida desde un celular real; HEIC depende de que el navegador lo decodifique.

Nitidez tipográfica (21/12/2026): Inter con pesos estáticos 400–700, `font-synthesis: none`, `text-rendering: auto`, sin tamaños menores a 12 px, textos secundarios desde 13 px y `--text-soft`/`--muted` oscurecidos para contraste AA; tabla compacta de Reportes con ajuste de texto en teléfono. `build` limpio y `test:integration -- --simple-ui`: 29 aprobadas (tras detener clústeres temporales huérfanos que provocaban un cierre del navegador). No se revisó con la captura del usuario (no llegó adjunta) ni en Windows con otro DPI.

## Sistema de diseño, Fase 1: base (21 de diciembre de 2026)

Auditoría: ya existían tokens en `globals.css` (apilados en capas), `Button`, `Input`, `Card`, `Pill`, `EmptyState`, `ErrorState` de pantalla completa, `PageSkeleton`, `ConfirmDialog` y `EditPanel`. Faltaban capa semántica única, escalas de radios/capas/transiciones, `Select`/`Textarea`/`Checkbox`/`Switch`/`Field`, variantes `dark`/`danger`, tamaño `lg`, `isLoading`, esqueletos por vista, vacío «sin resultados», error en línea con «Reintentar», `ErrorBoundary` y un drawer controlado.

Archivos nuevos: `src/app/tokens.css`, `src/app/ui-kit.css` (importados desde `globals.css`) y en `src/components/ui/`: `field.tsx`, `badge.tsx`, `skeleton.tsx`, `empty-state.tsx`, `error-state.tsx`, `error-boundary.tsx`, `responsive-drawer.tsx`; `button.tsx` ampliado; `edit-panel.tsx` ahora usa el drawer; `components/empty-state.tsx` reexporta el nuevo. Los componentes nuevos aún no se usan en las vistas (Fases 2 y 3). `typecheck`, `lint`, `format:check`, `build` limpios; `npm test`: 55 aprobadas. Sin capturas ni recorrido de teclado todavía.

## Sistema de diseño, Fases 2 y 3, y Productos (21 de diciembre de 2026)

Fase 2 (shell e Inicio): objetivos táctiles de 44 px, foco visible, `active`/`disabled`, iconos decorativos con `aria-hidden`, `main` enfocable desde «Saltar al contenido», esqueleto propio de Inicio y `ErrorBoundary` por pestaña. Fase 3 (módulos): esqueletos por tipo (tabla, tarjetas, ficha), «Limpiar filtros» en Socios, Cobranza, Pagos, Productos y Gastos, cifras tabulares y controles clicables coherentes. Productos: cada producto es una tarjeta (foto, nombre, SKU, precio, disponibles) con secciones separadas y un ajuste de existencias con botones −/+, atajos de cantidad, motivos frecuentes y vista previa del stock resultante (`StockAdjustForm`); se retiró el aviso duplicado «Producto guardado».

`typecheck`, `lint`, `format:check`, `build` limpios; `npm test`: 55 aprobadas; `test:integration -- --simple-ui`: 31 aprobadas (nueva `shell-a11y.spec.ts`: sin desplazamiento lateral en 390/768/1440 px en claro y oscuro en 13 rutas, objetivos táctiles, Tab y Escape); `--barcode-browser`: aprobada. La prueba de tema ahora tolera transiciones canceladas. No se probó lectura de contraste automática nueva ni lectores de pantalla; los formularios existentes aún usan `RecordForm` y no `Field`. Ficha de cliente, Login y WhatsApp no se rediseñaron en esta pasada.

## Sistema de diseño, Fase 4: QA integral (21 de diciembre de 2026)

Nueva `tests/e2e/a11y-audit.spec.ts`: en 18 pantallas del panel (ADMIN) a 390 y 1440 px verifica botones y enlaces con nombre accesible, campos con etiqueta, imágenes con `alt`, un solo `<main>` y un solo `<h1>`, sin `id` duplicados ni `onclick` en elementos no interactivos. Resultado: sin hallazgos. Además, `shell-a11y.spec.ts` (Tab con foco visible, menú móvil con Escape, 44 px táctiles, sin desplazamiento lateral en 13 módulos a 390/768/1440 en claro y oscuro) y `theme.spec.ts` (contraste en claro y oscuro). Capturas temporales de 8 pantallas × 3 tamaños × 2 temas revisadas en parte (Pagos tablet oscuro, Reportes móvil oscuro, Caja escritorio claro); se compactaron los estados vacíos dentro de tarjetas.

`typecheck`, `lint`, `format:check`, `build` limpios; `npm test`: 55 aprobadas; `test:integration -- --simple-ui`: 32 aprobadas. Despliegue `0792a17` en producción, `/api/health` correcto. No cubierto: contraste calculado por herramienta para cada par de colores fuera de las pantallas del recorrido, lectores de pantalla reales, perfil STAFF en la auditoría de nombres, ni formularios migrados a `Field`.

## Ajustes depurado, menú con Planes y Membresías, Producto abierto (21 de diciembre de 2026)

Ajustes ya no repite el menú: se retiró «Control del negocio» (9 accesos que ya están en el menú lateral), «Acceso protegido» (texto informativo), «Tu gimnasio» (se fundió en Marca: identificador, moneda y zona horaria) y la tabla «Equipo» (duplicaba Empleados; queda un acceso con el conteo de usuarios activos y otro a Mi cuenta). Quedan Marca, Contactos WhatsApp, Licencia, Respaldos y Equipo y cuenta, en dos columnas. «Planes» y «Membresías» pasan al menú lateral del ADMIN, en Operación; el rol STAFF no cambia. Producto abierto: «Imprimir etiqueta» como botón con icono separado de «Guardar».

`typecheck`, `lint`, `build` limpios; capturas de Ajustes (escritorio) y producto revisadas; se quitó de `gym-brand.spec` el clic en el desplegable «Marca y contactos», que ya no existe. La suite completa se corre al cierre. No se verificó Ajustes en teléfono ni en oscuro por captura.

## Face ID / rostro nativo y tablas en teléfono (21 de diciembre de 2026)

Ingreso biométrico: el registro de passkey exige ahora `authenticatorAttachment: "platform"`, es decir, el propio dispositivo (Face ID, huella, rostro de Android o Windows Hello) y no llaves externas ni código QR. El botón dice «Entrar con Face ID» en iPhone/iPad y «rostro o huella» en el resto. El aviso de Inicio abre en el mismo lugar un campo para confirmar la contraseña y activa el dispositivo sin pasar por Mi cuenta. Sigue siendo WebAuthn en el navegador: no existe una app nativa instalada. La contraseña de confirmación se mantiene al activar.

Tablas en teléfono: cada fila apilada es una tarjeta con borde y pie de acciones; los filtros (chips) se ajustan en varias líneas en vez de desplazarse de lado (antes quedaban ocultos); textos técnicos de Gastos y Empleados reescritos; plural de «transferencia pendiente».

Verificado con capturas a 390 px: Pagos, Cobranza, Empleados, Gastos. No se probó Face ID en un iPhone real (el navegador de pruebas no tiene autenticador biométrico).

## Login y ficha del cliente rediseñados (21 de diciembre de 2026)

Login: tarjeta de acceso sobre panel verde con tres capacidades reales (entrada con QR, cobros y caja, ventas e inventario; sin cifras inventadas); en teléfono, banda de marca superior con la tarjeta montada encima. Ficha del cliente: columna izquierda con historial, datos, observaciones y foto; columna derecha con envío por WhatsApp, credencial, tarjeta, mensaje personalizado (plegado) y pagos recientes en lista con estado. `auth.spec` y `whatsapp-qr.spec` abren «Mensaje personalizado» antes de usarlo.

Verificado con capturas del login (390 y 1440 px) y de la ficha en escritorio; la ficha en teléfono no se volvió a capturar tras el reordenamiento. Face ID no se probó en dispositivo real.

## Filtros en una fila, Planes y Membresías (21 de diciembre de 2026)

Teléfono: todos los grupos de filtros (`.chips` y `.segmented`) van en una sola fila que se desplaza de lado, con borde difuminado y ajuste por snap; `ChipRailEnhancer` centra el filtro activo. Sustituye al ajuste en varias líneas probado antes en Pagos. Planes: resumen (planes, disponibles, precio mínimo) y tarjetas con duración, precio grande y estado. Membresías: filtros por estado con conteo (`?estado=`, calculado sobre las últimas 100) y estado vacío «sin resultados».

Verificado con capturas a 390 y 1440 px de Socios, Planes, Membresías y Pagos (Pagos solo generada). La centración del filtro activo no se probó con un dedo real.
