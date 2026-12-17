# Instrucciones persistentes — MASTER GYM

## Alcance actual

El usuario autorizó continuar el roadmap completo, con explicaciones breves y verificaciones dirigidas. Seguir el orden de pendientes de `docs/roadmap.md`, comenzando por congelar membresías; conservar las fases previas como historial. Mantener entregas verificables por bloque y fase; no simular pagos ni activar membresías sin pago confirmado. Consultar `docs/roadmap.md` y las secciones relevantes de `docs/pruebas.md` al retomar trabajo. Una solicitud limitada a documentación no autoriza implementar los pendientes.

Antes de modificar archivos, inspeccionar la estructura y los archivos relevantes con `rg`; reutilizar código. Conservar `.obsidian/` y `Bienvenido.md`. No crear otra aplicación dentro del repositorio ni cambiar de arquitectura por comodidad.

## Estructura

- `src/app/`: rutas de Next.js App Router; páginas, layouts, acciones y API.
- `src/components/`: UI compartida; `ui/` contiene componentes editables de shadcn/ui.
- `src/services/`: consultas y reglas de negocio separadas de la presentación.
- `src/lib/auth/`, `src/lib/security/`: sesiones, autenticación y controles compartidos.
- `src/lib/db.ts`: acceso al cliente Prisma; no importar desde componentes cliente.
- `prisma/`: esquema, migraciones versionadas y seed.
- `src/generated/prisma/`: salida generada, ignorada por Git; no editar.
- `scripts/`: instalación y arranque Windows.
- `tests/`: verificaciones automatizadas. `docs/`: documentación compatible con Obsidian.

## Convenciones

TypeScript estricto, Zod en entradas del servidor y validación útil en formularios. Priorizar funciones pequeñas y componentes reutilizables. Usar español en interfaz y documentación; identificadores de código coherentes en inglés. UI (rediseño desde 17/12/2026, claro / oscuro): canvas crema `#F7F7F2` / `#0B110D`, tarjetas `#FFFFFF` / `#121A15` con radio ~22 px y borde `#E7E7E0` / `rgba(255,255,255,.08)`, superficie protagonista verde bosque `#132219` (menú lateral y tarjeta destacada; `#0E1712` y `#17251C` en oscuro), acento único lima `#D5F963` (hover `#C8EE52`) con tinta `#132219` solo para ítem activo, acción principal, tendencia positiva y trazo de gráfica; `--accent` es el color de TEXTO legible (salvia `#365432` / lima en oscuro), no un relleno. Tonos suaves: salvia (activo), arena (por vencer o pendiente), terracota (vencido o error). Títulos con `tracking-[-0.03em]`, cifras tabulares, etiquetas en mayúsculas discretas. La marca del gimnasio puede reemplazar el acento; WhatsApp `#16A34A`. Hay tema claro y oscuro con botón en la cabecera (se guarda en el navegador); los colores nuevos van como tokens o con `light-dark()` en `globals.css`.

No mostrar datos inventados como métricas reales. Los módulos pendientes deben permanecer identificados como tales; no crear botones que simulen guardar. Cada mutación debe confirmar únicamente lo que fue persistido.

## Seguridad y persistencia

- Exactamente dos roles iniciales: `ADMIN` y `STAFF`. Verificar permisos en el servidor, además de filtrar navegación.
- Obtener `gymId` de la sesión verificada, nunca confiar en el enviado por el navegador. Filtrar cada lectura/escritura por gimnasio; usar claves compuestas para relaciones internas del tenant.
- No exponer hashes de contraseña o sesión en consultas de UI/API. Contraseñas con scrypt; tokens de sesión aleatorios con hash en base; cookie HttpOnly y SameSite. HTTPS obligatorio al publicar.
- QR: identificador opaco aleatorio de 256 bits, único y revocable. Nunca incluir datos personales en su contenido ni registrar el token en auditoría. Acceso requiere sesión del empleado, gimnasio y membresía vigentes. Excepciones solo ADMIN con motivo. No activar membresías para facilitar demostraciones.
- No escribir credenciales en código, documentación, commits, argumentos visibles ni logs. `.env` queda fuera de Git; `.env.example` solo contiene marcadores y valores públicos.
- Nunca imprimir errores completos de conexión que puedan contener secretos. Mantener respuestas públicas genéricas y el manejo centralizado de errores.
- No debilitar PostgreSQL ni cambiar `pg_hba.conf`, roles o contraseñas para facilitar pruebas.
- Toda alteración del esquema requiere una migración revisada. No usar resets destructivos sobre datos de usuario.
- Dinero siempre con `Decimal` exacto, GTQ, transacciones financieras e idempotencia; nunca `float`. Fechas de negocio en `America/Guatemala`, instantes persistidos con zona horaria.
- Historial financiero con anulaciones auditables, no borrados ordinarios. Evidencias de pago privadas con límites de tipo/tamaño. Recibos internos no equivalen a facturas FEL.
- Las pruebas de integración deben usar un gimnasio/base de pruebas y retirar únicamente los datos creados por ellas. Nunca registrar datos financieros de demostración como actividad real.

SalePayment contiene cobros de productos; Payment contiene cobros de membresías. Caja/reportes suman únicamente los confirmados de ambas fuentes, sin duplicar Sale.total, y restan Compensation por fecha de reintegro. El POS admite efectivo y transferencias con comprobante privado y revisión ADMIN. Las pendientes reservan stock sin descuento físico; aprobar descuenta y libera reserva una sola vez, rechazar libera sin descuento. No vencen automáticamente ni permiten entrega anticipada. Anulaciones/devoluciones: solo ADMIN, ledger inmutable, motivo y confirmación del reintegro por método original; idempotencia y revisión contra duplicados, importes/unidades acumulados limitados al cobro. Anulación total sin compensaciones previas; devolución parcial de membresía conserva acceso, total lo cancela. Productos: precio histórico y reposición solo de unidades vendibles recuperadas. Efectivo sale del turno ADMIN abierto con saldo suficiente; no reescribir el cierre original ni duplicar la salida como CashMovement.

Mensajería asistida: PREPARED no significa enviado; MANUAL_REPORTED solo declara un envío manual. No abrir enlaces externos ni enviar mensajes durante pruebas. Restauraciones locales solo en bases nuevas mastergym_restore_*, nunca sobrescribir mastergym. Respaldos incluyen evidencias pero excluyen sesiones; no son cifrados y quedan fuera de Git.

Cierres: corregir solo el contado mediante CashClosingCorrection (ADMIN, motivo, revisión e idempotencia). Conservar CashShift y todas las correcciones anteriores; el turno permanece cerrado, esperado y movimientos no cambian. Reportes de cierres filtran por fecha del cierre original y muestran original y corrección vigente, incluso posterior al período; no sumar correcciones como ingresos/egresos. Reapertura física no implementada.

## Comandos

En PowerShell usar `npm.cmd`. Instalación reproducible: `npm.cmd ci`. Configuración: `npm.cmd run setup:local`; base: `db:setup`, `db:migrate`, `db:generate`, `db:seed`. No ejecutar seed con valores inventados para las contraseñas del usuario.

Ejecutar verificaciones dirigidas al cambio durante el trabajo; reservar la suite completa para el cierre del bloque o fase de implementación. Elegir los comandos pertinentes de esta lista; un cambio solo documental requiere revisión documental, no ejecutar la aplicación ni acceder a bases:

```powershell
npm.cmd run db:validate
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run format:check
npm.cmd test
npm.cmd run build
npm.cmd run test:e2e
npm.cmd run test:integration
```

La prueba sin base disponible debe indicarse como omitida o bloqueada, nunca aprobada. El clúster temporal de integración no demuestra que la base operativa del usuario esté configurada. Documentar el resultado real en `docs/pruebas.md`. No instalar dependencias de más ni ignorar conflictos con `--force` o `--legacy-peer-deps`.

Actualizar documentación cuando cambien arquitectura, contratos, permisos o instrucciones de arranque. Detenerse antes de iniciar otra fase.

## Precisiones de protección y entrega

- No imprimir el contenido de `.env`, contraseñas ni tokens, tampoco durante diagnósticos.
- No borrar ni resetear datos operativos. Respaldar antes de cambios sensibles; incorporar cambios de esquema mediante migraciones nuevas, sin reescribir las aplicadas.
- Corregir operaciones financieras mediante operaciones compensatorias auditadas que conserven los originales.
- Las pruebas se ejecutan solo en bases aisladas; no declarar terminado código no verificado.
- No rehacer módulos funcionales. El formato breve de cierre indicado abajo aplica a cada bloque, además de cada fase.
- No añadir dependencias sin necesidad.
- No publicar a remoto ni inventar identidad Git.
- No enviar mensajes reales de WhatsApp sin autorización explícita.

## Ahorro de tokens y cierre

- Leer solo archivos y secciones relevantes; reutilizar el código existente.
- Progreso en una línea por actualización.
- Cierre de cada bloque y fase en un máximo de 10 líneas: hecho / archivos / pruebas reales / cómo verificar / pendientes.
- No declarar aprobado lo no ejecutado; indicar pruebas omitidas o bloqueadas y el motivo.
- Al terminar, actualizar las casillas de `docs/roadmap.md` según lo realmente completado y anotar en una línea las reglas de negocio elegidas. No marcar pendientes implementados sin verificación.
