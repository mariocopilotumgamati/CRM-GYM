import "server-only";
import { customerOperations } from "./customers";
import { inventoryOperations } from "./inventory";
import { moneyOperations } from "./money";
import { settingsOperations } from "./settings";
import type { OperationHandler } from "./shared";

const modules = [customerOperations, moneyOperations, inventoryOperations, settingsOperations];

// Map (no objeto) para que nombres como «constructor» o «__proto__» no resuelvan a propiedades heredadas.
const registry = new Map<string, OperationHandler>();
for (const operations of modules) {
  for (const [name, handler] of Object.entries(operations)) {
    if (registry.has(name)) throw new Error(`Operación duplicada: ${name}`);
    registry.set(name, handler);
  }
}

/** Manejador de la operación enviada por el formulario, o undefined si no existe. */
export const findOperation = (name: string) => registry.get(name);
