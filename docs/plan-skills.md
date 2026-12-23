# Plan: las 8 skills de diseño, revisión y buscadores en MASTER GYM

Propuesta del 22/12/2026. Nada de esto está implementado todavía; cada bloque se aprueba por separado y se cierra con pruebas reales en [[pruebas]].

## Punto de partida (medido, no supuesto)

- Las 8 skills ya están instaladas en `~/.claude/skills`: `anti-ui-slop`, `better-typography`, `oklch-skill`, `logo-designer`, `canvas-design`, `web-design-guidelines`, `seo-audit`, `ai-seo`. No hace falta el paso «instalar» del PDF.
- El CRM es **privado**: `/` redirige al panel y `layout.tsx` declara `robots: noindex`. Hoy no hay nada que Google o una IA deban encontrar. SEO y AI SEO solo tienen sentido si se crea una **página pública del gimnasio** (bloque 5).
- No hay carpeta `public/`, favicon, ícono de app ni imagen para compartir; la marca es el ícono genérico `Dumbbell` de lucide.
- Color: `tokens.css` (80 líneas) es la capa nueva, pero `globals.css` tiene ~10 000 líneas con **532 colores hex** heredados y ningún `oklch`. La marca del gimnasio puede reemplazar el acento lima, y ya hubo que parchear un caso (marca negra que teñía botones).
- Tipografía: Inter + Plus Jakarta Sans con `next/font`, cifras tabulares y mínimo de 12 px ya resueltos, pero hay **36 tamaños de letra distintos** en `globals.css`.
- Ya existen controles automáticos que conviene reforzar, no reemplazar: contraste ≥ 3:1 en `theme.spec.ts`, desborde horizontal y objetivos táctiles en `shell-a11y.spec.ts`.
- El nombre comercial sigue pendiente en [[roadmap]] (Fase 6). El logo depende de esa decisión.

## Principio rector

Las skills de diseño **no rediseñan desde cero**: el sistema de [[DESIGN_SYSTEM]] (crema, bosque, lima) es la fuente de verdad. Cada skill se usa primero como **auditoría sin cambios**, luego se corrige por gravedad y, al final, la regla se convierte en **una prueba automática** para que no vuelva a romperse. Ningún dato inventado: precios, horarios, reseñas y cifras salen de la base o del usuario.

## Bloques en orden

### Bloque 0 · Diagnóstico (solo lectura, 1 sesión)

Cuatro informes en `docs/auditorias/` con archivo:línea y gravedad, sin tocar código:

| Skill | Qué revisa en MASTER GYM |
| --- | --- |
| `web-design-guidelines` | Acceso, menú y barra inferior, Socios, Vender (POS), Entrada/QR, Caja, portal del socio: teclado, foco, etiquetas, estados, formularios, celular |
| `anti-ui-slop` | Señales genéricas: tarjetas KPI «número grande + etiqueta + sparkline», degradados, etiquetas sobrantes, tríos de tarjetas iguales, textos de relleno |
| `better-typography` | Escala real usada, jerarquía de títulos, alturas de línea, cortes de texto, pesos cargados de más |
| `oklch-skill` | Contraste real de cada token en claro/oscuro y con colores de marca extremos (negro, blanco, amarillo) |

Entrega: un resumen priorizado con las 15 correcciones de mayor impacto. **Punto de decisión del usuario.**

Hecho (22/12/2026): [[auditorias/2026-12-22-bloque-0]]. Corregidos el mismo día: la minigráfica de Inicio con marca oscura y las pruebas que revisaban el esqueleto de Inicio (el supuesto fallo general de marca en oscuro se rectificó: ya estaba resuelto en `globals.css`).

### Bloque 1 · Identidad (Logo Designer → OKLCH → Better Typography)

Logo hecho (22/12/2026) con el nombre «MASTER GYM»: ícono de mancuerna, favicon, ícono de iPhone, manifiesto y color de tema.

Hecho (22/12/2026): color de marca en OKLCH y tipografía (escala cerrada, fuentes variables, `text-wrap`), con pruebas. Pendiente: logo e íconos (esperan el nombre comercial). La migración de la paleta base a OKLCH no se hizo: los valores no cambiarían de aspecto y los 532 hex se retiran por pantalla en el bloque 2.

1. **Logo** (`logo-designer`), con el nombre comercial ya decidido:
   - Símbolo propio del producto en SVG, legible a 16 px; versiones clara, oscura y monocroma.
   - Se genera todo lo derivado: `src/app/icon.svg`, `apple-icon.png`, `manifest.ts` (instalar el CRM en el teléfono de recepción como app), imagen Open Graph.
   - Se distingue **marca del producto** (MASTER GYM) de **logo del gimnasio cliente** (el que se sube en Ajustes, que sigue funcionando igual).
2. **Color** (`oklch-skill`):
   - `tokens.css` pasa a OKLCH con fallback hex donde haga falta; mismos colores visibles, sin cambio de paleta.
   - **Marca del gimnasio segura por diseño**: a partir del color elegido en Ajustes se derivan con sintaxis relativa (`oklch(from var(--brand) …)`) el relleno, el hover, el borde suave y la **tinta legible encima**, calculada por luminosidad. Así un gimnasio con marca amarilla o negra nunca deja botones ilegibles, sin parches.
   - La prueba de contraste sube de 3:1 a 4,5:1 para texto normal (3:1 se mantiene para texto grande e íconos) y se añade una prueba con tres colores de marca extremos.
   - Los 532 hex heredados **no** se migran de golpe: solo los que pasan por tokens; el resto se retira pantalla por pantalla en el bloque 2.
3. **Tipografía** (`better-typography`):
   - Escala semántica de 7–8 pasos en tokens (`--text-caption`, `--text-body-sm`, `--text-body`, `--text-title-sm` … `--text-display`) con alturas de línea por rol.
   - Revisar qué pesos se descargan de verdad (Plus Jakarta 500–800 son 4 archivos) y quitar los que no se usan.
   - Una prueba cuenta los tamaños distintos calculados en cada pantalla: falla si aparecen tamaños fuera de la escala.

Hecho (22/12/2026): acceso sin tarjetas de relleno, menú sin elementos redundantes, textos en español y Reportes sin cifra repetida. Pendiente de este bloque: migrar los 532 hex heredados a variables, pantalla por pantalla.

### Bloque 2 · Construir sin «cara de IA» (Anti UI Slop)

- Se añade a [[DESIGN_SYSTEM]] una sección **«Patrones prohibidos en MASTER GYM»** con los tokens ya fijados, para que `anti-ui-slop` la use como referencia en cada pantalla futura.
- Se corrigen, por gravedad, las pantallas señaladas en el bloque 0, reutilizando `src/components/ui`. Candidatas probables: Inicio del dueño (tarjetas KPI), pantalla de acceso (frases de eslogan), estados vacíos.
- Cada pantalla tocada retira sus hex heredados y pasa a tokens y escala tipográfica. Así `globals.css` se adelgaza con cada entrega en vez de crecer.

### Bloque 3 · Revisión de calidad (Web Design Guidelines)

Hecho (22/12/2026): formato de dinero único, toque y desplazamiento en celular, aviso de cambios sin guardar y autocompletado. Axe añadido (22/12/2026) en `tests/e2e/axe.spec.ts`; ya cubre nombres accesibles y estructura en todas las pantallas.

- Corrección de los problemas graves de accesibilidad, teclado, formularios y celular del informe del bloque 0, de uno en uno, con captura antes y después.
- Barreras automáticas nuevas en Playwright: foco visible, todo control con nombre accesible, sin `outline: none` sin reemplazo, Enter envía formularios, sin trampas de foco en paneles.
- Opcional, **requiere tu permiso porque añade una dependencia**: `@axe-core/playwright` para revisar WCAG en todas las pantallas en cada ejecución.

### Bloque 4 · Página pública del gimnasio (requisito para SEO)

Hecho (22/12/2026): `/g/[slug]` con panel en Ajustes, migración y pruebas. Queda fuera por decisión de seguridad el logo (sigue privado).

Hoy no existe y es lo que da sentido a los bloques 5 y 6. Propuesta:

- Ruta pública por gimnasio (`/g/[slug]`, o el dominio propio cuando exista), **apagada por defecto** y activada solo por ADMIN en Ajustes.
- Contenido solo con datos reales: nombre, logo y color de marca, **planes activos con precio real** de `MembershipPlan`, botón de WhatsApp del gimnasio (ya existe el campo), y portal del socio.
- Datos que faltan en el esquema y requieren **migración revisada**: descripción corta, dirección, enlace de mapa, horarios y la casilla «página pública activa». Se editan en Ajustes, con Zod y auditoría.
- Seguridad: lectura pública solo de esos campos; nunca socios, pagos ni empleados. El CRM sigue con `noindex`.

### Bloque 5 · Que te encuentren (SEO Audit → AI SEO)

Hecho (22/12/2026): robots, sitemap, canónica, Open Graph, JSON-LD, preguntas frecuentes y llms.txt por gimnasio, con prueba de consistencia de precios. Pendiente del dueño: dominio propio y perfil de Google Business.

- `seo-audit` sobre la página pública: `robots.ts` (permitir solo la página pública), `sitemap.ts`, título y descripción por página, canónicas, Core Web Vitals en celular, SEO local (perfil de Google Business, que crea el dueño).
- `ai-seo`:
  - Datos estructurados JSON-LD `ExerciseGym` con dirección, horarios y ofertas que salen de los mismos registros que la página.
  - `llms.txt` generado desde la base, así precio y horario son idénticos en la página, el JSON-LD, la IA y los mensajes de WhatsApp.
  - Preguntas frecuentes con respuesta directa, escritas **solo** con datos del gimnasio. Sin reseñas inventadas.
- Una prueba compara el precio de cada plan en la página, el JSON-LD y `llms.txt` contra la base.
- Límite honesto: en un subdominio `vercel.app` el posicionamiento será débil; conviene el dominio propio de la Fase 6. Los resultados en Google tardan semanas y ninguna IA garantiza citar.

### Bloque 6 · Promocionar (Canvas Design)

Piezas en PNG/PDF guardadas en `docs/marca/`, siempre con texto exacto y precios reales:

- Carnet imprimible del socio con su QR (respetando la regla: el QR no lleva datos personales).
- Póster de recepción con planes vigentes y código para la página pública.
- Imagen de bienvenida para WhatsApp, imagen para compartir la página y plantillas para promociones.

## Qué necesito de ti

1. **Nombre comercial definitivo** (bloquea el logo del bloque 1).
2. Si quieres la **página pública** (bloque 4): implica migración y datos reales del gimnasio (dirección, horarios, descripción).
3. Permiso para la dependencia opcional `@axe-core/playwright` (bloque 3).
4. Dominio propio, si lo hay, para el bloque 5.

## Cómo se verifica cada bloque

`typecheck`, `lint`, `format:check`, `test`, `build`, `test:integration` y `--simple-ui`, más capturas claro/oscuro/390 px de cada pantalla tocada. Cada bloque termina con su línea en [[pruebas]] y su casilla en [[roadmap]] solo si quedó verificado.
