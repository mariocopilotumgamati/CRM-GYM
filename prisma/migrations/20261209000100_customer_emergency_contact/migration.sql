-- Contacto de emergencia opcional del socio. Columnas nuevas con valor vacío por defecto; no altera datos existentes.
ALTER TABLE "Customer"
  ADD COLUMN "emergencyContactName" VARCHAR(120) NOT NULL DEFAULT '',
  ADD COLUMN "emergencyContactPhone" VARCHAR(20) NOT NULL DEFAULT '';
