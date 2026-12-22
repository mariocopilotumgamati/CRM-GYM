import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const files = ["src/app/globals.css", "src/app/ui-kit.css", "src/app/tokens.css"];
const SIZES = new Set([0.75, 0.8125, 0.875, 0.9375, 1, 1.125, 1.25, 1.5, 1.75, 2, 2.25, 3]);
const WEIGHTS = new Set([400, 500, 600, 700, 800]);

test("la hoja de estilos solo usa los tamaños y pesos de letra de la escala", () => {
  const offScale: string[] = [];
  for (const file of files) {
    readFileSync(file, "utf8")
      .split(/\r?\n/)
      .forEach((line, index) => {
        const size = line.match(/font-size:\s*([0-9]*\.?[0-9]+)rem\s*[;}]/);
        if (size && !SIZES.has(parseFloat(size[1]))) offScale.push(`${file}:${index + 1} tamaño ${size[1]}rem`);
        const weight = line.match(/font-weight:\s*(\d+)\s*[;}]/);
        if (weight && !WEIGHTS.has(Number(weight[1]))) offScale.push(`${file}:${index + 1} peso ${weight[1]}`);
      });
  }
  assert.deepEqual(offScale, []);
});

test("ningún texto baja de 12 px", () => {
  const small: string[] = [];
  for (const file of files) {
    readFileSync(file, "utf8")
      .split(/\r?\n/)
      .forEach((line, index) => {
        const size = line.match(/font-size:\s*([0-9]*\.?[0-9]+)rem/);
        if (size && parseFloat(size[1]) < 0.75 && parseFloat(size[1]) !== 0) small.push(`${file}:${index + 1}`);
      });
  }
  assert.deepEqual(small, []);
});
