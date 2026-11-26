# Arquitectura

## Diagnóstico — FASE 0

El 23 de noviembre de 2026, `CRM` solo contenía `.obsidian/` y `Bienvenido.md`. No había aplicación, manifiesto de dependencias ni repositorio Git. Se inicializó una única aplicación en esta misma carpeta y se conservaron las notas.

La máquina dispone de Windows, Node.js 26.13.1 y PostgreSQL 19 activo en el puerto 5432. La configuración de acceso pertenece al usuario y se carga mediante variables de entorno.

## Diseño — FASE 1

Monolito modular: Next.js App Router ejecuta React y las entradas HTTP; servicios implementan reglas; Prisma accede a PostgreSQL. No hay Electron, microservicios ni almacenamiento en memoria como fuente persistente.

```mermaid
flowchart LR
    UI[React · componentes] --> HTTP[Acciones y API]
    HTTP --> AUTH[Sesión y autorización]
    AUTH --> SERVICES[Servicios]
    SERVICES --> ORM[Prisma]
    ORM --> DB[(PostgreSQL)]
```

Las páginas protegidas verifican la sesión en el servidor. Los servicios reciben un contexto autenticado y limitan las consultas a su `gymId`. Las consultas de STAFF incluyen además su identificador de usuario cuando corresponda.

La sesión es opaca: el navegador recibe un token aleatorio; PostgreSQL conserva su hash, usuario, gimnasio y vencimiento. No se incluyen privilegios en un token confiado al cliente. El cierre de sesión elimina su acceso persistido.

El dashboard consulta usuarios, sesiones vigentes y auditoría real. Los módulos comerciales futuros tienen estados pendientes, sin cifras simuladas. `America/Guatemala` gobierna la presentación de fechas; GTQ será la moneda de negocio.

## Evolución

La separación por gimnasio y el uso de PostgreSQL facilitan migrar a un servidor con HTTPS y, posteriormente, a Supabase u otro proveedor. Será necesario revisar TLS, URL, pool de conexiones, backups y políticas operativas. No existe todavía una integración con un proveedor externo.

WebAuthn se incorporará junto a la autenticación existente, sin reemplazar la alternativa de contraseña. No se almacenarán plantillas biométricas.

Relacionados: [[modelo-datos]], [[decisiones-tecnicas]], [[permisos]].
