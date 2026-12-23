# Estilo de código

Convenciones que el proyecto ya sigue (verificadas en `tsconfig.json`, `eslint.config.mjs`, `.prettierrc` y el código). Estado al 21/12/2026.

## Herramientas

- **TypeScript estricto** (`"strict": true`). Alias `@/` para `src/`.
- **ESLint**: `eslint-config-next` (core-web-vitals + typescript). Ignora `.next`, `src/generated`, `test-results`. Comando: `npm.cmd run lint`.
- **Prettier**: `printWidth` 120, `endOfLine: auto`. Se formatea `*.ts`, `*.tsx`, `*.mjs` (`format` / `format:check`). El CSS y los `.md` no pasan por Prettier.
- En PowerShell usar `npm.cmd` (no `npm`).

## Nombres

- Archivos y carpetas: `kebab-case` (`customer-directory.tsx`, `membership-rules.ts`). Rutas de la app en español (`/clientes`, `/pagos`), como la interfaz.
- Componentes React: `PascalCase`, un componente principal por archivo. Funciones y variables: `camelCase`. Constantes: `UPPER_SNAKE_CASE`.
- Identificadores de código en inglés; textos de interfaz, mensajes de error y documentación en español.
- Servicios en `src/services/<dominio>.ts` con funciones que reciben el contexto de sesión (`ctx: AuthContext`) como primer parámetro.
- Clases CSS nuevas con prefijo `ui-` o por pantalla (`plan-card`, `cust-payments`) y selectores `.workspace …`; colores solo vía tokens (ver `DESIGN_SYSTEM.md`).

## Estructura y límites

- Funciones pequeñas y componentes reutilizables; reutilizar antes de crear (`rg` en `src/components` y `src/services`).
- Reglas de negocio en `services/` y `lib/` (puras y probables); la UI solo presenta. Componentes cliente (`"use client"`) nunca importan `lib/db.ts`. Desde el 23/12/2026 tampoco lo importan páginas, acciones ni componentes de servidor: leen con funciones de `services/` (`getXBoard`, `getXDetail`, `listX`). Lo vigila `tests/ui-data-boundary.test.ts`; solo quedan fuera las rutas de `api/` y `sitemap.ts`.
- Módulos de servidor llevan `import "server-only"` cuando exponen sesión o base.
- Entradas del servidor validadas con **Zod**; los formularios también validan en cliente.
- No editar `src/generated/prisma/` (generado).

## Manejo de errores

- Errores de negocio: `AppError(code, mensaje, status)` de `src/lib/errors.ts`. Respuestas públicas con `publicError(...)`: mensaje genérico para errores desconocidos; nunca mensajes de base, stack ni cadenas de conexión.
- Permisos: `requireSession`, `requireRole([...])`, `requireApiSession` o `assertAdmin`; siempre en el servidor.
- Mutaciones: confirmar solo lo persistido (aviso tras guardar); operaciones de dinero/inventario con transacción e idempotencia (`requestKey`).
- Estados de carga/vacío/error obligatorios en cada vista (ver `DESIGN_SYSTEM.md`).

## Dependencias y cambios

- **No añadir dependencias sin preguntar.** Instalación reproducible con `npm.cmd ci`; nunca `--force` ni `--legacy-peer-deps`.
- Cambios pequeños y revisables; no rehacer módulos funcionales ni cambiar de arquitectura por comodidad.
- Comentarios solo cuando explican el porqué; `catch` vacíos documentados.
- Commits: un cambio coherente por commit; no publicar a remoto sin que el usuario lo pida.

## Dudas abiertas

- No existe una guía escrita de orden de imports ni de tamaño máximo de archivo (`globals.css` y `auth.spec.ts` son muy grandes).
- No hay `husky`/pre-commit: la verificación depende de ejecutar los comandos a mano.
- Mezcla histórica de comillas/estilo en CSS por capas apiladas.
