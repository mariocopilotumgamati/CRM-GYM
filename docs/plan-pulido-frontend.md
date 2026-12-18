# Plan de pulido del frontend (web y teléfono)

Auditoría del 18/12/2026 sobre el código y las capturas a 1440 px y 390 px, en claro y oscuro. Es un plan: nada de esto está implementado todavía. Cada fase se entrega y verifica por separado (typecheck, lint, build, `test:integration -- --simple-ui` y capturas antes/después). No cambia reglas de negocio, permisos, base de datos ni rutas.

## Hallazgos

| # | Problema | Evidencia | Efecto para quien lo usa |
|---|----------|-----------|--------------------------|
| 1 | Guardar no confirma nada | `operationAction` redirige sin aviso; solo 6 archivos usan `toast` | No sabe si su cambio quedó guardado |
| 2 | Formularios siempre abiertos | 65 usos de `record-card`; Planes y Empleados muestran un formulario completo por cada registro | Pantallas largas, difícil encontrar algo |
| 3 | Dos caminos para renovar | Ficha: «Renovar y cobrar» y «Solicitar membresía o renovación» | Duda sobre cuál usar |
| 4 | Nombres distintos para lo mismo | Clientes / Socios; Productos / Inventario; Ajustes / Configuración; «WhatsApp asistido» en la página oficial | Se pierde al navegar |
| 5 | Búsqueda inconsistente | Clientes busca solo; Pagos, Productos y Empleados piden pulsar «Buscar» | Comportamiento impredecible |
| 6 | Fechas sin formato común | 38 usos de `toLocale*` (por ejemplo «2/12/2026, 12:27:18 p. m.» en Respaldos) | Lectura irregular |
| 7 | Confirmaciones del navegador | `window.confirm` en la tarjeta de acceso; Archivar, Revocar QR y Desactivar sin diálogo propio | Acciones delicadas con aviso feo o sin aviso |
| 8 | Teclado incorrecto en teléfono | `inputMode` en 4 archivos; 20 campos numéricos | Teclado de letras para montos y teléfonos |
| 9 | Mostrador lento en teléfono | Vender: el carrito y «Confirmar venta» quedan debajo de los productos; la barra inferior del dueño no tiene Entrada ni Vender | Más desplazamiento en las tareas más frecuentes |
| 10 | Reportes repetidos | «Ingresos netos» aparece en el resumen financiero y otra vez en la fila de indicadores | Ruido y dudas sobre cuál cifra vale |
| 11 | Carga sin esqueleto | Sin `loading.tsx`: ficha del socio, Entrada, detalle de pago y venta, Mensajes, Cuenta | Pantalla congelada al navegar |
| 12 | Estilos difíciles de mantener | `globals.css` con 9 154 líneas en capas que se sobrescriben | Cada ajuste tiene riesgo de romper otra pantalla |

## Fase A: confianza y coherencia (rápida, alto impacto)

1. **Aviso de guardado global.** Tras cada operación exitosa, un aviso breve con el verbo concreto: «Plan guardado», «Turno abierto», «Socio archivado». Se basa en una marca en la redirección que lee un componente cliente y luego limpia la URL. Solo confirma lo persistido.
2. **Un solo vocabulario.** «Socios» en todo el sistema (menú, barra, títulos y botones). Las rutas siguen igual. «Productos» también en la miga de pan, «Ajustes» como título de Configuración y «WhatsApp Business» en la página oficial. Botones con verbo y objeto: «Guardar plan» en lugar de «Guardar».
3. **Fechas y teléfonos con formato común.** Reemplazar los 38 `toLocale*` por `formatCivilDate`, `formatDateTime` y `formatPhone`.
4. **Búsqueda en vivo en todas las listas.** Pagos, Productos y Empleados usan el mismo filtro automático que Reportes y Clientes, y se quita el botón «Buscar».
5. **Diálogo de confirmación propio** para Archivar socio, Revocar o rotar QR, Revocar tarjeta y Desactivar empleado. Indica qué pasa y si se puede deshacer, y reemplaza a `window.confirm`.

## Fase B: patrón lista + panel (lo que más simplifica)

6. **Planes**: tarjetas compactas (nombre, precio, días, estado) y botón «Editar». El botón abre un panel lateral en escritorio y una hoja inferior en teléfono. «Nuevo plan» usa el mismo panel.
7. **Empleados**: igual que Planes. Restablecer contraseña y desactivar quedan dentro del panel.
8. **Ficha del socio**:
   - Datos en modo lectura con «Editar», en vez del formulario abierto siempre.
   - Un solo botón principal, «Renovar y cobrar». «Dejar solicitud sin cobro» queda como opción secundaria del mismo flujo.
9. **Ajustes**: Marca y Contactos como filas que abren su panel. El selector de color muestra la paleta actual en lugar de un rojo por defecto. Respaldos se muestra como estado con píldora (al día o atrasado).

## Fase C: mostrador rápido

10. **Vender en teléfono**: cuadrícula de 2 productos por fila y barra flotante inferior con artículos, total y «Cobrar». El carrito se abre como hoja inferior.
11. **Entrada en teléfono**: el resultado ocupa la pantalla con el color del estado (permitido o denegado) y vuelve solo al campo de escaneo. Los atajos de teclado quedan visibles en escritorio.
12. **Caja**: tarjeta de estado arriba (abierta o cerrada, efectivo esperado, desde qué hora) con Abrir, Registrar movimiento y Cerrar. El historial queda debajo, compacto.
13. **Acción rápida en la barra inferior**: un botón central «+» con Registrar entrada, Vender, Inscribir socio y Registrar gasto. Los gastos solo aparecen para el dueño.

## Fase D: Reportes y Pagos

14. **Reportes**: una sola fila de 4 indicadores (ingresos netos, reintegros, gastos, utilidad), luego la gráfica y luego el detalle. Las descargas CSV se agrupan en un menú «Descargar».
15. **Pagos**: pestañas «Por cobrar», «Por aprobar» y «Historial», cada una con contador. El detalle de un pago se abre en panel sin salir de la lista.

## Fase E: estados y accesibilidad

16. Esqueletos de carga en las rutas que faltan (hallazgo 11), con la misma forma que la pantalla real.
17. `inputMode` correcto: `decimal` en montos, `tel` en teléfonos y `numeric` en cantidades y días.
18. Estados vacíos con la acción siguiente, por ejemplo en Ventas: «Aún no hay ventas» con el botón «Registrar venta».
19. Revisión de contraste, foco visible, objetivos táctiles de 44 px como mínimo y `prefers-reduced-motion`, en todas las rutas y en los dos temas.

## Fase F: deuda de estilos (sin cambio visual)

20. Consolidar `globals.css` en tokens y bloques por componente y borrar las reglas que ya no aplican. Se valida con capturas de todas las rutas antes y después (1440 y 390 px, claro y oscuro): el resultado debe verse idéntico.

## Orden sugerido

A → B → C dan la mayor mejora percibida. D y E completan el sistema. F se hace al final, cuando el diseño ya no cambie.
