-- Ingreso con passkey sin escribir el gimnasio: al iniciar el desafío todavía no se sabe quién es.
-- Solo afloja una columna; el gimnasio se determina al terminar, desde la credencial registrada.
-- Los desafíos de REGISTER siguen llevando su gimnasio.
ALTER TABLE "PasskeyChallenge" ALTER COLUMN "gymId" DROP NOT NULL;
