import { z } from "zod";
import { AppError } from "@/lib/errors";

const schema = z.object({
  employee: z.string().trim().max(100).default(""),
  method: z.enum(["", "CASH", "TRANSFER"]).default(""),
  q: z.string().trim().max(100).default(""),
  page: z.coerce.number().int().min(1).max(100000).default(1),
});
export function reportFilters(input: unknown = {}) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new AppError("FILTERS", "Revisa empleado, método, búsqueda (máximo 100 caracteres) y página.", 400);
  return parsed.data;
}
export type ReportFilters = z.infer<typeof schema>;
export const REPORT_PAGE_SIZE = 25;

export function csvCell(value: string) {
  const safe = /^[\s]*[=+@-]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}
