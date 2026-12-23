# Sistema de diseño

Fuente de verdad visual de MASTER GYM CRM. Estado real al 23/12/2026. Si cambia una decisión, se actualiza este archivo en el mismo cambio.

## Dónde vive

- `src/app/tokens.css`: capa semántica (colores por rol, radios, espaciado, sombras, capas, transiciones). **Los componentes nuevos consumen solo estos nombres.**
- `src/app/ui-kit.css`: estilos de los componentes `ui-*` y de las pantallas rediseñadas. Se importa justo después de `@import "tailwindcss"`.
- `src/app/globals.css`: ~10 000 líneas apiladas por rediseños anteriores (heredado). Sus valores base (`--bg`, `--panel`, `--line`, `--forest`, `--accent*`) alimentan los tokens.
- `src/components/ui/`: componentes base editables (estilo shadcn): `button`, `card`, `input`, `field` (`Field`, `TextareaField`, `SelectField`, `Checkbox`, `Switch`), `badge`, `skeleton`, `empty-state`, `error-state`, `error-boundary`, `responsive-drawer`.
- Compartidos fuera de `ui/`: `data-table`, `edit-panel`, `confirm-dialog`, `status-pill`, `fold`, `metric-card`, `page-skeleton`, `home-tabs`, `chip-rail-enhancer`.

## Paleta (claro / oscuro, con `light-dark()`)

Calibrada en OKLCH el 23/12/2026. Todos los neutros llevan subtono oliva del verde bosque (tono ≈ 158° en tintas y oscuros, ≈ 118° en cremas); no hay grises fríos, `gray-*`/`slate-*` ni negro puro. Contraste WCAG medido par por par.

| Rol | Claro (OKLCH) | Oscuro (OKLCH) | Token |
| --- | --- | --- | --- |
| Lienzo | `#F1F2EC` (0.959 0.008 114) | `#0A100C` (0.165 0.013 156) | `--bg-canvas` |
| Tarjeta | `#FFFFFF` | `#131D17` (0.219 0.019 158) | `--bg-surface` |
| Superficie suave | `#F7F8F4` (0.977 0.005 118) | `#1A271F` (0.258 0.023 157) | `--bg-surface-muted` |
| Hover / campo | `#EBECE5` (0.940 0.009 113) | `#1A271F` | `--bg-surface-hover` |
| Menú lateral | `#132219` (0.235 0.027 157) | `#0E1611` (0.190 0.016 157) | `--bg-sidebar` |
| Tarjeta destacada | `#132219` | `#17261D` (0.252 0.027 158) + borde `rgba(213,249,99,.16)` | `--bg-brand-dark`, `--border-hero` |
| Contorno de tarjeta | `#D9DDD2` | `rgba(226,236,229,.10)` | `--border-subtle` |
| Divisor interno | `#E7EAE1` | `rgba(226,236,229,.07)` | `--border-divider` |
| Borde en hover | `#BFC6B7` | `rgba(226,236,229,.16)` | `--border-strong` |
| Texto primario y KPI | `#101C15`: 17,5 blanco · 15,6 crema | `#F8FAF8`: 16,5 tarjeta | `--text-primary` |
| Texto secundario | `#425148`: 8,4 · 7,5 · 7,1 en hover | `#CCD8D0`: 11,8 · 10,6 en hover | `--text-secondary` |
| Metadatos y placeholders | `#526158`: 6,5 · 5,8 · 5,5 en hover | `#A8B8AD`: 8,3 · 7,5 en hover | `--text-muted` |
| Sobre verde: títulos | `#F8FAF8`: 15,8 sobre `#132219` | 17,5 sobre `#0E1611` | `--text-on-dark` |
| Sobre verde: ítems y subtítulos | `#CCD8D0`: 11,3 | 12,5 | `--text-on-dark-secondary` |
| Sobre verde: íconos | `#A5B8AC`: 7,9 | 8,8 | `--icon-on-dark` |
| Sobre verde: etiquetas de sección y ejes | `#95AA9D`: 6,7 | 7,5 (6,4 en destacada) | `--text-on-dark-caption` |
| Lima (relleno) | `#D5F963` (0.928 0.179 121), hover `#C6EC50` | igual | `--accent-primary` |
| Tinta sobre lima | `#0F1D15`: 14,6 (12,9 en hover) | igual | `--accent-on-primary` |
| Acento como **texto** | `#365432`: 8,5 | `#D5F963`: 14,4 | `--accent-text` |
| Éxito / salvia | fondo `#E6F0E1`, borde `#CBE0C2`, texto `#1D4224`: 9,7 | fondo `rgba(168,224,174,.12)`, texto `#A8E0AE`: 8,7 | `--success-*` |
| Aviso / arena | fondo `#F6EBD6`, borde `#E7D2AC`, texto `#734D12`: 6,4 | fondo `rgba(240,203,133,.12)`, texto `#F0CB85`: 8,5 | `--warning-*` |
| Error, vencido o gasto / terracota | fondo `#F7E7E4`, borde `#E8C7C1`, texto `#852E24`: 7,3 | fondo `rgba(242,167,158,.12)`, texto `#F2A79E`: 7,0 | `--danger-*` |
| Información | fondo `#E8EEF6`, texto `#27527F`: 6,9 | texto `#A9C8EF`: 10,0 | `--info-*` |
| Serie secundaria de gráfica | `#A96B2C`: 4,4 | `#E9B875`: 9,5 | `--chart-3` |
| Sombra | `rgba(19,34,25,.05)` (teñida de bosque) | `rgba(4,8,6,.4)` | `--shadow-*` |
| WhatsApp | `#16A34A` | — | solo botones de WhatsApp |

Reglas: el lima es el **único acento** y se usa para ítem activo, acción principal, tendencia positiva y trazo de gráfica. **Nunca** es color de texto sobre blanco o crema (1,2:1): siempre relleno lima con tinta `#0F1D15` en seminegrita. La marca del gimnasio puede reemplazar el acento mediante `--accent` (color + logo en Ajustes); su hover se mezcla en OKLCH hacia el bosque, no hacia negro. **Derivación en OKLCH** (`src/lib/gym-brand.ts`): solo se mueve la luminosidad y se conservan tono y croma. En claro se oscurece hasta 4,8:1 contra blanco; en oscuro se aclara hasta 4,8:1 contra la superficie más clara (`#1A271F`); el relleno de botones conserva el color original en oscuro. Un amarillo sigue siendo amarillo y un azul marino sigue siendo azul. Negro, gris casi negro y blanco no tiñen la interfaz. `tests/gym-brand.test.ts` recorre 125 colores y exige ≥ 4,5:1 en ambos temas.

## Tipografía

- **Una sola familia: Inter** en pesos **estáticos** 400, 500, 600 y 700 (`next/font/google` con `weight`, un archivo con hinting por peso, servido desde el propio sistema). `--font-heading` apunta a Inter. No hay pesos 300 ni 800; el nombre de marca usa 700. `font-synthesis: none` impide negritas e itálicas falsas; `text-rendering: auto` (nunca `geometricPrecision`); ningún contenedor de texto usa `zoom` ni `scale()` en reposo (solo la respuesta táctil `:active`).
- **Roles** (definidos en `tokens.css` y aplicados al final de `globals.css`):

| Rol | Tamaño | Peso | Tracking | Interlineado |
| --- | --- | --- | --- | --- |
| Display / KPI destacado | 36 px (32 px en teléfono) | 700 | −0,035em | 1,08 |
| H1 / título de vista | 28 px (24 px en teléfono) | 700 | −0,028em | 1,2 · `balance` |
| H2 / título de tarjeta | 18 px (16 px en teléfono) | 600 | −0,018em | 1,3 · `balance` |
| Cuerpo y celdas | 14 px | 400 | 0 | 1,5 · `pretty` |
| Secundario y etiquetas | 13 px | 500 | 0 | 1,4 |
| Eyebrow, menú, ejes, badges | 12 px | 600 | 0,06em (solo en mayúsculas) | 1,2 |
| Campos en teléfono | 16 px | 400 | 0 | evita el zoom de iOS |

- **Escala cerrada** (rem): 0,75 · 0,8125 · 0,875 · 0,9375 · 1 · 1,125 · 1,25 · 1,5 · 1,75 · 2 · 2,25 · 3. Nombres en `tokens.css`: `--text-caption` 12 px, `--text-label` 13, `--text-body-sm` 14, `--text-body` 16, `--text-heading` 18, `--text-title` 24, `--text-display` 36, más `--leading-*`, `--tracking-*` y `--numeric`. `tests/type-scale.test.ts` falla si aparece otro tamaño o peso, o un texto menor de 12 px.
- **Cifras**: `font-variant-numeric: tabular-nums lining-nums` (`--numeric`) en dinero en Q, KPIs, porcentajes, fechas, teléfonos y celdas de tabla.
- **Monoespaciada** solo para IDs, tokens, webhooks y códigos técnicos (`code`, `kbd`, `samp`, `.mono`).
- **Identidad:** nombre comercial «MASTER GYM». Ícono: mancuerna inclinada en verde bosque `#132219` sobre lima `#D5F963` (fuentes en `logos/export/icon.svg` y `icon-maskable.svg`). Se sirve como `src/app/icon.svg`, `src/app/apple-icon.png` (180 px, a sangre completa), `public/icons/` (192, 512 y «maskable» 512) y `src/app/manifest.ts` (`display: standalone`, inicio en `/dashboard`). El menú usa la misma mancuerna en línea (`BrandMark`, color del texto, así que sigue la marca propia del gimnasio). El nombre va como texto en vivo con la tipografía de la interfaz, no dentro de la imagen. `viewport.themeColor` (`#F1F2EC` / `#0A100C`) fija la barra del navegador en celular. Conceptos descartados en `logos/concepts/`.

## Móvil (< 768 px, base 390×844)

Una sola frontera: `@media (max-width: 767px)` en CSS (la app no usa utilidades Tailwind responsivas). El bloque «Móvil (Fase 1)» está al final de `globals.css`; el escritorio no cambia.

- **Barra de acciones** = `.page-actions`: 2 acciones en una fila simétrica, 1 a ancho completo, un tercero impar en su propia fila; botones de 44 px sin partir el texto. Con más de 2 acciones, las secundarias van en `ActionMenu` («Acciones ▾», `<details>` nativo) y las mismas acciones se repiten dentro de `<div className="actions-wide">` para escritorio (ver Socios).
- **Tarjetas de cifra** (`MetricCard`): relleno 14 px, ícono 32 px, etiqueta y nota de 12 px en una línea con puntos suspensivos (el texto completo está en `title`), cifra alineada entre columnas.
- **Toques de 44 px** en `.button`, íconos, ojo de contraseña, enlace de recuperación y aviso de huella; campos del login a 16 px (sin zoom de iOS); hojas inferiores con 24 px de radio.
- **Logo de la barra superior:** lima con mancuerna bosque; con marca propia del gimnasio conserva su color.
- **Tarjeta de socio** (`CardRow`): nombre y código a la izquierda, estado arriba a la derecha, teléfono con `+502 5555 0000` (`formatPhone`, que ahora antepone +502 a números locales de 8 dígitos), «Último ingreso» si hay visitas y 3–4 acciones en una fila (WhatsApp si hay consentimiento, Llamar, Renovar, Perfil); Resumen y QR se ocultan en teléfono porque tocar la tarjeta abre el resumen y el QR vive en la ficha.
- **Hero Card de dinero** (`HeroSummary`, solo en teléfono; en escritorio queda oculto): Cobranza («Por cobrar» con vencidas y próximas), Caja («Efectivo esperado» con fondo y cobros, solo con turno abierto), Pagos (solicitudes por cobrar y transferencias por aprobar) y Reportes («Ingresos con tus filtros»). Solo usan totales que la página ya calcula.
- **Fase 4** (Vender, Productos, Planes, Empleados, Ajustes): Productos usa `ActionMenu` para exportar; el resto ya cumplía (sin desborde, toques de 44 px). El punto de acento en títulos («Productos.», «Ajustes.») es intencional.
- Pendiente por fase: Hero Card en Cobranza, Caja, Pagos y Reportes; barra flotante del carrito en Vender.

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
- Texto menor a 12 px, o gris claro sobre blanco por debajo de 4,5:1 (los metadatos van a ≥ 5,5:1).
- Grises fríos (`gray-*`, `slate-*`, `zinc-*`, `neutral-*`) o negro puro: todo neutro lleva subtono oliva.
- Lima como color de texto sobre fondo claro (usar `--accent-text`).
- Colores sueltos en hex dentro de componentes: usar tokens o `light-dark()` en CSS.
- Datos inventados presentados como métricas reales; botones que simulen guardar; confirmar algo que no se persistió.
- Tablas con desplazamiento horizontal en teléfono (usar `stack`).
- Añadir reglas con el mismo peso que `globals.css` y esperar ganarle: `ui-kit.css` se importa **antes**, por eso sus reglas llevan prefijo `.workspace` o `main.signin`.

## Dudas abiertas

- `globals.css` conserva capas antiguas anuladas por la última. Sus grises fríos ya se convirtieron al tono oliva (misma luminosidad, en OKLCH); quedan literales saturados heredados (esmeralda, azul, rosa) en reglas que la última capa anula, pendientes de retirar con prueba visual.
- Los formularios existentes no migraron a `Field`; no hay fecha.
- El contraste de los tokens se midió par por par (tabla de Paleta); los colores heredados fuera de tokens se verifican con las pruebas de tema y axe.
