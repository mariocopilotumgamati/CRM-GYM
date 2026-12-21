# MASTER GYM CRM — instrucciones para agentes

CRM web (Next.js 16 App Router, Prisma 7, PostgreSQL) para gimnasios. Una sola aplicación; no crear otra ni cambiar de arquitectura. En PowerShell usar `npm.cmd`.

## Antes de tocar código, lee en `docs/`

| Si vas a… | Lee |
| --- | --- |
| Cambiar la interfaz | `DESIGN_SYSTEM.md` |
| Crear rutas, servicios o carpetas | `ARCHITECTURE.md`, `CODE_STYLE.md` |
| Tocar esquema, dinero o inventario | `DATABASE.md` (incluye las reglas financieras) |
| Tocar sesiones, permisos, QR, archivos o secretos | `SECURITY.md` |
| Verificar o cerrar un cambio | `TESTING.md` |
| Entender el producto | `PRD.md`; el avance vive en `roadmap.md` y los resultados en `pruebas.md` |

Antes de editar, inspecciona con `rg` y reutiliza código existente. Conserva `.obsidian/` y `Bienvenido.md`.

## Forma de trabajo

1. En tareas no triviales, **propón un plan** antes de implementar. Haz cambios pequeños y verificables.
2. Reutiliza componentes (`src/components/ui`) y servicios; no añadas dependencias sin preguntar ni uses `--force`/`--legacy-peer-deps`.
3. Ejecuta verificaciones dirigidas al cambio; la suite completa al cerrar un bloque (`typecheck`, `lint`, `format:check`, `test`, `build`, `test:integration`). Lo no ejecutado se informa como omitido o bloqueado, nunca como aprobado.
4. Si cambia una decisión (diseño, esquema, permisos, arranque), **actualiza `/docs` en el mismo cambio** y marca `docs/roadmap.md` solo con lo realmente completado.
5. Cierre de cada bloque o fase en máximo 10 líneas: hecho / archivos / pruebas reales / cómo verificar / pendientes. Detente antes de iniciar otra fase.
6. Una solicitud limitada a documentación no autoriza implementar pendientes.
7. No publiques a remoto, no inventes identidad Git y no hagas commit salvo que el usuario lo pida.

## Reglas que nunca se rompen

- Roles exactos: `ADMIN` y `STAFF`. Permisos verificados **en el servidor**; `gymId` solo de la sesión; filtrar toda lectura/escritura por gimnasio.
- Sin credenciales en código, docs, commits, argumentos ni logs. No imprimas `.env`, contraseñas, tokens ni errores completos de conexión. `.env` fuera de Git.
- Dinero con `Decimal` en GTQ, con transacciones e idempotencia; el historial se corrige con compensaciones auditadas, nunca con borrados.
- Esquema solo con migración nueva y revisada, y `DATABASE.md` actualizado. Sin resets destructivos ni cambios a PostgreSQL (`pg_hba.conf`, roles, contraseñas) para facilitar pruebas. Respalda antes de cambios sensibles.
- QR opaco de 256 bits, único y revocable, sin datos personales y fuera de la auditoría. No actives membresías ni simules pagos para demostraciones.
- No mostrar datos inventados como métricas reales; los módulos pendientes quedan identificados; ningún botón simula guardar y cada mutación confirma solo lo persistido.
- WhatsApp: `PREPARED` no es enviado; no abrir enlaces externos ni enviar mensajes reales sin autorización explícita.
- Las pruebas de integración usan solo bases aisladas y retiran lo que crean.
- Interfaz en español; identificadores en inglés; TypeScript estricto y Zod en entradas del servidor.
