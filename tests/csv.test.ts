import assert from "node:assert/strict";
import test from "node:test";
import { mapImportRows, normalizeBirthDate, parseCsv } from "../src/lib/csv";

test("parseCsv admite comillas, BOM, punto y coma y saltos dentro de campos", () => {
  const text = '﻿Nombre;Apellido;Notas\r\nAna;"Pérez; Gómez";"línea 1\nlínea 2"\r\n\r\nLuis;Ruiz;"dice ""hola"""\r\n';
  assert.deepEqual(parseCsv(text), [
    ["Nombre", "Apellido", "Notas"],
    ["Ana", "Pérez; Gómez", "línea 1\nlínea 2"],
    ["Luis", "Ruiz", 'dice "hola"'],
  ]);
});

test("mapImportRows reconoce encabezados en español y reporta faltantes e ignoradas", () => {
  const out = mapImportRows(parseCsv("Teléfono,NOMBRE,Apellidos,Plan\n5555-1234,Ana,Pérez,Mensual"));
  assert.deepEqual(out.records[0], {
    firstName: "Ana",
    lastName: "Pérez",
    phone: "5555-1234",
    whatsapp: "",
    birthDate: "",
    notes: "",
  });
  assert.deepEqual(out.unknown, ["Plan"]);
  assert.deepEqual(mapImportRows(parseCsv("Nombre,Apellido\nA,B")).missing, ["phone"]);
});

test("normalizeBirthDate convierte DD/MM/AAAA y deja pasar lo demás", () => {
  assert.equal(normalizeBirthDate("5/3/1990"), "1990-03-05");
  assert.equal(normalizeBirthDate("1990-03-05"), "1990-03-05");
  assert.equal(normalizeBirthDate("mañana"), "mañana");
});
