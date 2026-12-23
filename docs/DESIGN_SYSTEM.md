# Sistema de diseño

Fuente de verdad visual de MASTER GYM CRM. Estado real al 21/12/2026. Si cambia una decisión, se actualiza este archivo en el mismo cambio.

## Dónde vive

- `src/app/tokens.css`: capa semántica (colores por rol, radios, espaciado, sombras, capas, transiciones). **Los componentes nuevos consumen solo estos nombres.**
- `src/app/ui-kit.css`: estilos de los componentes `ui-*` y de las pantallas rediseñadas. Se importa justo después de `@import "tailwindcss"`.
- `src/app/globals.css`: ~10 000 líneas apiladas por rediseños anteriores (heredado). Sus valores base (`--bg`, `--panel`, `--line`, `--forest`, `--accent*`) alimentan los tokens.
- `src/components/ui/`: componentes base editables (estilo shadcn): `button`, `card`, `input`, `field` (`Field`, `TextareaField`, `SelectField`, `Checkbox`, `Switch`), `badge`, `skeleton`, `empty-state`, `error-state`, `error-boundary`, `responsive-drawer`.
- Compartidos fuera de `ui/`: `data-table`, `edit-panel`, `confirm-dialog`, `status-pill`, `fold`, `metric-card`, `page-skeleton`, `home-tabs`, `chip-rail-enhancer`.

## Paleta (claro / oscuro, con `light-dark()`)

| Rol | Claro | Oscuro | Token |
| --- | --- | --- | --- |
| Lienzo | `#F7F7F2` | `#0B110D` | `--bg-canvas` |
| Tarjeta | `#FFFFFF` | `#121A15` | `--bg-surface` |
| Superficie suave | `#FAFAF6` | `#17211B` | `--bg-surface-muted` |
| Verde bosque (menú, tarjeta destacada) | `#132219` | `#17251C` | `--bg-brand-dark` |
| Borde | `#E7E7E0` | `rgba(255,255,255,.08)` | `--border-subtle` |
| Acento (relleno) lima | `#D5F963` | `#D5F963` | `--accent-primary` (hover `#C8EE52`) |
| Tinta sobre lima | `#132219` | `#0B110D` | `--accent-on-primary` |
| Acento como **texto** | `#365432` | `#D5F963` | `--accent-text` |
| Éxito / salvia | `#EEF3E8` fondo, `#365432` texto | tonos lima translúcidos | `--success-*` |
| Pendiente / arena | `#F6EFE2` fondo | translúcido | `--warning-*` |
| Vencido o error / terracota | `#F6E9E7` fondo | translúcido | `--danger-*` |
| Información | `#E8EEF6` fondo, `#27527F` texto | translúcido | `--info-*` |
| WhatsApp | `#16A34A` | — | solo botones de WhatsApp |

Reglas: el lima es el **único acento** y se usa para ítem activo, acción principal, tendencia positiva y trazo de gráfica. El texto secundario usa `--text-secondary`/`--text-muted` (`--muted` final: `#56635B` / `#A7B3AB`). La marca del gimnasio puede reemplazar el acento mediante `--accent` (color + logo en Ajustes). **Derivación en OKLCH** (`src/lib/gym-brand.ts`): solo se mueve la luminosidad y se conservan tono y croma. En claro se oscurece hasta 4,8:1 contra blanco; en oscuro se aclara hasta 4,8:1 contra la superficie más clara (`#17211B`); el relleno de botones conserva el color original en oscuro. Un amarillo sigue siendo amarillo y un azul marino sigue siendo azul. Negro, gris casi negro y blanco no tiñen la interfaz. `tests/gym-brand.test.ts` recorre 125 colores y exige ≥ 4,5:1 en ambos temas.

## Tipografía

- Cuerpo: **Inter**. Títulos: **Plus Jakarta Sans**. Ambas **variables** (un archivo por familia) con `next/font` en `src/app/layout.tsx`. Pesos permitidos: 400, 500, 600, 700 y 800 (solo el nombre de marca).
- **Escala cerrada** (rem): 0,75 · 0,8125 · 0,875 · 0,9375 · 1 · 1,125 · 1,25 · 1,5 · 1,75 · 2 · 2,25 · 3. Nombres para código nuevo en `tokens.css`: `--text-caption` 12 px, `--text-label` 13, `--text-body-sm` 14, `--text-body` 16, `--text-heading` 18, `--text-title` 24, `--text-display` 36. `tests/type-scale.test.ts` falla si aparece otro tamaño o peso, o un texto menor de 12 px.
- **Identidad:** nombre comercial «MASTER GYM». Ícono: mancuerna inclinada en verde bosque `#132219` sobre lima `#D5F963` (fuentes en `logos/export/icon.svg` y `icon-maskable.svg`). Se sirve como `src/app/icon.svg`, `src/app/apple-icon.png` (180 px, a sangre completa), `public/icons/` (192, 512 y «maskable» 512) y `src/app/manifest.ts` (`display: standalone`, inicio en `/dashboard`). El menú usa la misma mancuerna en línea (`BrandMark`, color del texto, así que sigue la marca propia del gimnasio). El nombre va como texto en vivo con la tipografía de la interfaz, no dentro de la imagen. `viewport.themeColor` fija la barra del navegador en celular. Conceptos descartados en `logos/concepts/`.
- Títulos con `text-wrap: balance` y párrafos con `pretty` (`ui-kit.css`).
- Ningún texto por debajo de **12 px** (0,75 rem). Cifras con `font-variant-numeric: tabular-nums`. Títulos con `tracking-[-0.03em]`.
- Etiquetas pequeñas en mayúsculas, discretas (menú, encabezados de tabla).
- `font-synthesis: none`: solo pesos reales.

## Forma y ritmo

- Radios: control 14 px, tarjeta 20 px, destacada 26 px, píldora completa.
- Espaciado: múltiplos de 4 px (`--space-1…8`). Objetivo táctil mínimo **44 px** (`--touch-target`).
- Sombras suaves `--shadow-sm/md/overlay`. Capas `--z-*`. Movimiento 150–250 ms (`--duration-*`), apagado con `prefers-reduced-motion`.

## Componentes

- `Button`: variantes `default`/`primary` (lima), `dark` (verde bosque), `outline`, `secondary`, `ghost`, `danger`; tamaños `default`, `md`, `sm`, `lg`, `icon`; `isLoading` con spinner y `aria-busy`.
- Formularios: `Field` con etiqueta visible, ayuda y error asociados. Las pantallas antiguas aún usan `RecordForm` (heredado, funciona).
- Tablas: `DataTable` (`stack` en teléfono convierte cada fila en tarjeta). Filtros: `.chips`/`.segmented`.
- Paneles de edición: `EditPanel` sobre `ResponsiveDrawer` (lateral en escritorio, hoja inferior en teléfono). Confirmaciones destructivas: `ConfirmDialog`.

## Estados obligatorios

Toda vista con datos define: **cargando** (esqueleto por tipo: `table`, `cards`, `detail`, `dashboard`; los `loading.tsx` los usan), **vacío** (`EmptyState`, `kind="empty"`), **sin resultados** (`kind="filtered"` con «Limpiar filtros»), **error** (`InlineErrorState`, `ErrorBoundary`, `error.tsx`) y **éxito** (aviso `sonner`; confirma solo lo realmente guardado).

## Responsive

Teléfono ≤ 767 px: barra inferior (Inicio, Socios, Cobranza, Productos, Más), Inicio por pestañas (`HomeTabs`), tablas como tarjetas, filtros en una sola fila con desplazamiento lateral (centra el activo), paneles como hoja inferior, grupos plegables (`Fold`). Escritorio ≥ 768 px: menú lateral, tablas y tableros en columnas. Puntos de corte usados: 767/768, 1024, 1280. No debe existir desplazamiento horizontal de página (lo verifica `shell-a11y.spec.ts`).

## Accesibilidad

- Contraste mínimo **4,5:1** en texto (3:1 en componentes grandes); el foco visible usa `--focus-ring` (bosque en claro, lima en oscuro).
- Un `main` (con `tabIndex=-1`) y un `h1` por pantalla; iconos decorativos con `aria-hidden`; botones solo-icono con `aria-label`; campos con etiqueta; imágenes con `alt`.
- Navegación completa con teclado; menú móvil cierra con Escape. Auditado por `a11y-audit.spec.ts` (18 pantallas × 390/1440 px) y `shell-a11y.spec.ts`.

## Nunca

- Controles HTML sin estilizar (`<input>`, `<select>`, `<button>`, casillas, archivos con apariencia del navegador).
- Negro puro (`#000`) o botones oscuros fuera de la paleta: el oscuro permitido es el verde bosque `#132219` (`variant="dark"`).
- Texto menor a 12 px, o gris claro sobre blanco por debajo de 4,5:1.
- Lima como color de texto sobre fondo claro (usar `--accent-text`).
- Colores sueltos en hex dentro de componentes: usar tokens o `light-dark()` en CSS.
- Datos inventados presentados como métricas reales; botones que simulen guardar; confirmar algo que no se persistió.
- Tablas con desplazamiento horizontal en teléfono (usar `stack`).
- Añadir reglas con el mismo peso que `globals.css` y esperar ganarle: `ui-kit.css` se importa **antes**, por eso sus reglas llevan prefijo `.workspace` o `main.signin`.

## Dudas abiertas

- `globals.css` conserva capas antiguas (azul, esmeralda) anuladas por la última; falta limpiarlas con prueba visual.
- El crema `#F1F2EC` mencionado en el brief no existe en el código; el real es `#F7F7F2`.
- Los formularios existentes no migraron a `Field`; no hay fecha.
- El contraste se verificó por pruebas y revisión visual, no par por par.
