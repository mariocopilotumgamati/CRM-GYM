# Auditoría técnica y funcional — MASTER GYM CRM

Fecha: 14/12/2026 · Alcance: `src/` (app, componentes, servicios, lib), `scripts/`, configuración y pruebas · Fase 1: diagnóstico, **sin cambios de código**.

> Nota de contexto: el encargo menciona *leads*, *Kanban* y *Dashboard vs. Leads*. Este sistema no tiene leads ni embudo de ventas: es un CRM de gimnasio (socios, membresías, cobros, caja, POS, acceso por QR y WhatsApp asistido/oficial). El análisis equivalente se hizo sobre **Clientes (tabla / tarjetas / tablero por estado)**, **Cobranza** e **Inicio**.

## Verificaciones ejecutadas en esta auditoría

| Comando | Resultado |
|---|---|
| `npm.cmd run typecheck` | ✅ Aprobado (0 errores) |
| `npm.cmd run lint` | ✅ Aprobado (0 avisos) |
| `npm.cmd test` | ✅ 44 aprobadas, 1 omitida, 0 fallidas |
| `npm.cmd run build` | ✅ Aprobado (todas las rutas dinámicas salvo `/recuperar`) |
| `test:integration`, `test:e2e` | ⏸ **No ejecutadas** (requieren base aislada/servidor; fuera de una fase de solo diagnóstico) |
| Revisión visual móvil / claro / oscuro | ⏸ **No verificada en navegador** en esta fase; los hallazgos de UI salen de lectura de código |

---

## 1. Resumen ejecutivo

**Salud actual: 7/10.**

El núcleo es sólido y por encima del promedio: multi‑tenant filtrado por `gymId` de la sesión en todas las consultas revisadas, roles verificados en servidor (no solo en navegación), dinero en `Decimal`, idempotencia por `requestKey` en cada mutación financiera, comparación de origen en Server Actions y rutas POST, hashes scrypt, tokens de sesión con hash, errores públicos genéricos, evidencias privadas con validación de tipo/tamaño y webhook de WhatsApp con HMAC en tiempo constante. No se encontraron `any`, credenciales en cliente ni HTML sin sanear (`react-markdown` sin `rehype-raw`).

Lo que baja la nota no son fallos de seguridad graves, sino **límites de escala, búsquedas que no encuentran lo que el usuario escribe, mantenibilidad del código compactado y algunas aristas en WhatsApp**.

**Los 3 mayores riesgos actuales**

1. **Escalabilidad bajo concurrencia:** toda mutación toma `pg_advisory_xact_lock(gymId)` (bloqueo global por gimnasio) y el pool de Prisma tiene `max: 5`. Con varias recepcionistas, POS y el worker de WhatsApp a la vez, las escrituras se serializan y el pool se agota → timeouts y "No fue posible completar la operación".
2. **Directorio y búsqueda que no escalan ni encuentran:** Clientes carga 100 filas; filtros y contadores ("Pendientes de pago", "Nuevos hoy") se calculan solo sobre esas 100, y la búsqueda del servidor no encuentra nombre completo ("Juan Pérez") ni teléfonos escritos con espacios.
3. **Bloqueo de cuentas por terceros (DoS de login):** el límite de intentos es por correo (5 en 15 min) y no por IP; cualquiera que conozca el correo del ADMIN puede impedirle entrar indefinidamente. Además cada intento ejecuta scrypt (~32 MiB), lo que permite saturar CPU con correos distintos.

---

## 2. 🔴 P0 — Críticos (corregir de inmediato)

No se encontraron fugas de datos entre gimnasios, escaladas de rol, credenciales expuestas ni flujos financieros rotos en el código revisado. Lo más cercano a crítico:

### P0‑1. Bloqueo de acceso del administrador por intentos ajenos
- **Dónde:** `src/lib/auth/service.ts:11-29` (`MAX_ATTEMPTS = 5`, clave = hash de `gymSlug + email`), reutilizado en `src/services/account-security.ts:12` para recuperación.
- **Qué falla:** el contador es por cuenta, no por origen. Cinco intentos fallidos de un tercero bloquean al dueño durante 15 minutos, renovables sin límite; la recuperación usa el mismo esquema. No hay límite por IP, así que también se pueden probar muchos correos y cada intento cuesta un scrypt de 32 MiB (consumo de CPU/RAM).
- **Corrección:** doble contador — por IP (más estricto, p. ej. 20/15 min) y por cuenta con *backoff* progresivo en lugar de bloqueo duro; permitir que un login correcto desde una IP sin fallos previos no quede bloqueado por fallos de otra IP. Leer la IP solo de la cabecera del proxy de confianza configurado. Sin migración nueva si se reutiliza `LoginAttempt` con otra clave.

### P0‑2. Plantillas oficiales de WhatsApp aceptan variables vacías
- **Dónde:** `src/services/official-messages.ts:23` (`parameters: z.array(z.string().trim().max(500))`, sin `min(1)`) y `src/app/(workspace)/operations.ts:46` (divide el textarea por saltos de línea, por lo que una línea en blanco produce `""`).
- **Qué falla:** se encola un mensaje cuyo parámetro va vacío; Meta/Zernio lo rechaza y queda `FAILED` sin decirle al ADMIN por qué. Es un envío real fallido (solo cuando los envíos estén habilitados).
- **Corrección:** `z.string().trim().min(1).max(500)` en cada parámetro y mensaje de formulario claro ("La variable 2 está vacía"); vista previa de la plantilla con las variables sustituidas antes de encolar.

---

## 3. 🟠 P1 — Alto impacto (rendimiento, estado y funcionalidad)

### Rendimiento y escalabilidad

| # | Dónde | Problema | Corrección propuesta |
|---|---|---|---|
| P1‑1 | `src/lib/db.ts:18`; todas las mutaciones (`pg_advisory_xact_lock(hashtextextended(gymId,0))`) | Bloqueo global por gimnasio + pool de 5 conexiones. Una exportación o un reporte largo dentro de transacción retiene conexión; el worker de WhatsApp toma el mismo candado por mensaje. | Pool configurable por variable de entorno (10–20). Reducir el candado al recurso real (cliente, producto, turno) donde la idempotencia ya cubre la carrera; mantener el global solo donde se calcula saldo de caja. Medir con prueba de carga antes y después. |
| P1‑2 | `src/services/reports.ts:23-32`, `src/services/home-overview.ts:32-39` | Reportes e Inicio traen **todas** las filas del rango (pagos, ventas, asistencia, gastos) y agregan en JS. Un año con 5 000 socios ≈ decenas de miles de filas por carga. | Agregar en SQL (`groupBy`/`SUM` por día con `AT TIME ZONE 'America/Guatemala'`) y traer solo el detalle paginado. |
| P1‑3 | `src/services/collections.ts:24` | `take: 2000` membresías ordenadas por fecha; con más volumen, Cobranza **omite socios en silencio** (la lista parece completa). | Consulta `DISTINCT ON ("customerId")` en SQL o paginación con aviso explícito de truncado. |
| P1‑4 | `src/app/(workspace)/reportes/page.tsx:10` → `reports-dashboard-chart.tsx` | Recharts entra en un chunk estático de **~416 KB** (el mayor del build). | `next/dynamic` con *skeleton* para la gráfica, como ya se hace con el tablero de clientes. |
| P1‑5 | `src/app/(workspace)/operations.ts:109` | Cada mutación invalida 15 rutas, aunque cambie un solo módulo. Con páginas `force-dynamic` el costo es moderado, pero vacía la caché del router del cliente en toda la app. | Mapa operación → rutas afectadas. |

### Estado, búsqueda y datos

| # | Dónde | Problema | Corrección propuesta |
|---|---|---|---|
| P1‑6 | `src/app/(workspace)/clientes/(lista)/page.tsx:19` | La búsqueda del servidor usa `contains` por columna: **"Juan Pérez" no encuentra a Juan Pérez**, y "5512 3456" no encuentra el teléfono guardado como `55123456`. | Dividir el término en palabras (AND de OR por columna), normalizar dígitos para teléfono y, a mediano plazo, índice `pg_trgm` + `unaccent` (requiere migración revisada). |
| P1‑7 | `src/components/customer-directory.tsx:122,130` | Filtros y contadores de chips se calculan sobre las 100 filas cargadas. Con 5 000 socios, "Pendientes de pago 3" puede ser falso: es una **métrica que parece real y no lo es**. | Filtros por estado en el servidor (parámetro en la URL, así además sobreviven a la recarga) y conteos con `count` real; paginación o "cargar más". |
| P1‑8 | `src/components/customer-directory.tsx` (estado local `filter`, `view`, `picked`) | Vista (tabla/tarjetas/tablero) y filtro se pierden al recargar o volver desde el perfil. | Persistir `view` y `filter` en `searchParams` (y la vista también en `localStorage`). |
| P1‑9 ✅ 14/12/2026 | `src/services/payments.ts:37`, `src/services/inventory.ts:157` | Se pueden cobrar membresías y ventas **en efectivo sin turno abierto**; quedan como "Efectivo sin turno" y no cuadran en ningún cierre. Es una regla elegida (documentada en `docs/pruebas.md`), pero operativamente es la fuente típica de faltantes. | Decisión de negocio: exigir turno abierto para efectivo (al menos para STAFF) o mostrar una advertencia previa con confirmación. **Requiere tu decisión.** |
| P1‑10 | `src/app/(workspace)/operations.ts:55,80,86` | `JSON.parse` de `items` sin captura específica: un `SyntaxError` termina en `publicError` → "Verifica la conexión e inténtalo de nuevo" (503). Mensaje engañoso. | Parsear con Zod (`z.string().transform(JSON.parse)`) o capturar `SyntaxError` → 400 con mensaje de formulario. |

### WhatsApp

| # | Dónde | Problema | Corrección propuesta |
|---|---|---|---|
| P1‑11 | `src/services/official-messages.ts:121-123` | Mensajes MANUAL y recordatorios: un 429 o error de red marca `FAILED`/`UNKNOWN` sin reintento; `attempts` no se incrementa en esta rama (solo en QR), así que el filtro `attempts < 3` no limita nada. | Unificar la política de reintentos con la de `dispatchQrMessage` (backoff para 429/5xx previos al envío). |
| P1‑12 | `src/services/official-messages.ts:83` | El webhook valida `status` con `z.enum(["sent","delivered","read","failed"])`; cualquier estado nuevo del proveedor rechaza **todo el lote** (400) y Meta lo reintenta indefinidamente, perdiendo también los estados válidos del mismo lote. | Ignorar estados desconocidos (`.catch`/filtro) y responder 200. |

---

## 4. 🟡 P2 — Mantenimiento y pulido

**Arquitectura y limpieza**
- **Código compactado:** 175 líneas de más de 300 caracteres (rutas API, `operations.ts`, servicios). Dificulta revisión, diffs y depuración. Formatear con Prettier (sin cambiar lógica) en un bloque propio.
- **`operationAction` monolítico** (`src/app/(workspace)/operations.ts`): ~25 operaciones en un `switch`. Separar en acciones por módulo con su propio mapa de revalidación.
- **Comprobaciones de rol repetidas** en cada servicio con mensajes distintos: helper único `assertAdmin(ctx, mensaje)`.
- Rutas de evidencia de pago y de venta (`api/payments/[id]/evidence`, `api/sales/[id]/evidence`) son casi idénticas: helper compartido.
- `whatsappConfig()` vuelve a parsear y validar `WHATSAPP_CONFIG_JSON` en cada llamada: memorizar por proceso.
- Módulos heredados (rutinas, clases, portal del socio, promociones, passkeys) siguen compilándose aunque estén desactivados por bandera; mantenerlos así es válido, pero conviene listarlos como "congelados" en `docs/`.

**Seguridad (endurecimiento)**
- No hay `Content-Security-Policy` ni `Strict-Transport-Security` globales en `next.config.ts` (solo en respuestas de imágenes). Añadir CSP con nonce para el script de tema y HSTS al publicar.
- `whatsappNumber` (`src/lib/whatsapp.ts`): un número extranjero escrito sin código de país (10 dígitos) se acepta como internacional con un país equivocado. Pedir prefijo explícito cuando no sean 8 dígitos guatemaltecos.

**UX y robustez visual**
- `src/app/error.tsx` siempre culpa a PostgreSQL, aun cuando el fallo sea de código; no hay `error.tsx` dentro de `(workspace)`, así que un error en una página **pierde el menú lateral**; no existe `global-error.tsx`. Añadir límites de error por segmento con mensaje neutro y reintento.
- `src/components/qr-whatsapp-share.tsx:50`: `URL.revokeObjectURL` justo después de `click()` puede producir descargas vacías en Safari/Firefox; revocar con un pequeño retraso.
- `qr-whatsapp-share.tsx:58`: en móvil el mensaje se registra como `PREPARED` antes de abrir la hoja de compartir; si el usuario cancela, queda un registro huérfano en Mensajes. Correcto según la regla (PREPARED ≠ enviado), pero ensucia el historial: permitir cancelarlo automáticamente.
- Menú de ADMIN sin "Entrada" ni "Vender" (solo vía Inicio o Ctrl+K). En gimnasios pequeños el dueño también atiende recepción.
- `src/lib/membership-rules.ts:7`: `todayGuatemala()` usa un desfase fijo de −6 h. Correcto hoy (Guatemala no usa horario de verano), pero frágil; usar `Intl` con `America/Guatemala`.
- `globals.css` de 1 596 líneas / 127 KB en un solo archivo: dividir por módulo cuando se toque.

**Mejoras funcionales de alto impacto para el día a día** (no son fallos; propuestas)
- Paginación real y "cargar más" en Clientes, Pagos y Membresías.
- Filtros guardados en la URL en todas las listas (compartibles y persistentes).
- Vista de "Mi día" para recepción: vencen hoy, pendientes de transferencia, turno abierto.
- Recordatorios de vencimiento asistidos en lote (preparar N mensajes `wa.me` desde Cobranza, cada uno confirmado por el empleado).

---

## 5. Plan de acción por lotes

Cada lote es independiente, verificable y reversible. Al cerrar cada uno: `typecheck`, `lint`, `test`, `build`, más integración/e2e (Playwright) cuando el lote toque flujos con base de datos o UI.

| Lote | Contenido | Riesgo | Verificación específica |
|---|---|---|---|
| **A. Seguridad de acceso** ✅ 14/12/2026 | P0‑1 (límite por IP y por cuenta+IP, techo por cuenta), CSP con nonce/HSTS (P2) | Medio (login) | Pruebas unitarias del contador; e2e de login/recuperación; prueba de que un tercero no bloquea al dueño |
| **B. WhatsApp robusto** ✅ 14/12/2026 | P0‑2, P1‑11, P1‑12, normalización de números | Bajo (envíos desactivados por defecto) | Integración con transporte simulado; nunca contactar Meta/Zernio |
| **C. Búsqueda y directorio** ✅ 14/12/2026 | P1‑6, P1‑7, P1‑8 (filtros en servidor y URL, conteos reales, paginación) | Medio (UI principal) | e2e de Clientes (tabla/tarjetas/tablero), búsqueda por nombre completo y teléfono con espacios |
| **D. Rendimiento de lectura** ✅ 14/12/2026 (P1‑2 completo 16/12/2026) | P1‑2, P1‑3, P1‑4 (agregación SQL, Cobranza sin truncado, Recharts diferido) | Medio (cifras de reportes) | Integración de reportes comparando totales antes/después con los mismos datos |
| **E. Concurrencia** ✅ 14/12/2026 (entrada con candados por socio 16/12/2026; dinero y stock mantienen el global) | P1‑1 (pool configurable, candados más finos) | **Alto** (dinero y stock) | Integración de caja/ventas/compensaciones + prueba de concurrencia en base aislada |
| **F. Errores y UX** ✅ 14/12/2026 | P1‑10, límites de error por segmento, descarga del QR, menú ADMIN, P1‑5 | Bajo | e2e móvil y tema claro/oscuro |
| **G. Mantenibilidad** ✅ 14/12/2026 (completo 16/12/2026: Prettier y división de `operations.ts`) | Formateo, división de `operations.ts`, helpers de rol y evidencias | Bajo (sin cambio de comportamiento) | Suite completa; diff solo de forma |
| **Decisión pendiente** | P1‑9: ¿exigir turno abierto para cobros en efectivo? | — | Requiere tu respuesta antes de tocar código |

Orden recomendado: **A → B → C → D → F → E → G** (E después de tener D medido, porque los candados afectan dinero; G al final para no mezclar formato con cambios de lógica).
