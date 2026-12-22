-- Página pública del gimnasio: apagada por defecto, con descripción, dirección, mapa y horarios que edita ADMIN.
-- Solo agrega columnas con valor por defecto; no modifica ni borra datos existentes.
ALTER TABLE "Gym"
  ADD COLUMN "publicPageEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "publicDescription" VARCHAR(500) NOT NULL DEFAULT '',
  ADD COLUMN "publicAddress" VARCHAR(200) NOT NULL DEFAULT '',
  ADD COLUMN "publicMapUrl" VARCHAR(300) NOT NULL DEFAULT '',
  ADD COLUMN "publicHours" VARCHAR(400) NOT NULL DEFAULT '',
  ADD COLUMN "publicVersion" INTEGER NOT NULL DEFAULT 1;
-- El enlace del mapa debe ser https (se enlaza desde una página pública).
ALTER TABLE "Gym" ADD CONSTRAINT "Gym_publicMapUrl_https" CHECK ("publicMapUrl" = '' OR "publicMapUrl" LIKE 'https://%');
