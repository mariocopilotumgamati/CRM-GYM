/** Lector CSV mínimo: comillas, saltos de línea dentro de campos, BOM y delimitador coma/punto y coma/tabulador. */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "");
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = [";", "\t", ","]
    .map((d) => [d, firstLine.split(d).length] as const)
    .sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === delimiter) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((value) => value.trim())) rows.push(row);
  return rows.map((r) => r.map((value) => value.trim()));
}

export const IMPORT_FIELDS = ["firstName", "lastName", "phone", "whatsapp", "birthDate", "notes"] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];
const aliases: Record<ImportField, string[]> = {
  firstName: ["nombre", "nombres", "primer nombre", "firstname", "first name"],
  lastName: ["apellido", "apellidos", "primer apellido", "lastname", "last name"],
  phone: ["telefono", "teléfono", "celular", "tel", "phone", "movil", "móvil"],
  whatsapp: ["whatsapp", "wa"],
  birthDate: ["nacimiento", "fecha de nacimiento", "fecha nacimiento", "cumpleaños", "birthdate"],
  notes: ["notas", "observaciones", "nota", "comentarios", "notes"],
};
const norm = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();

/** Convierte filas CSV (la primera es el encabezado) en registros; devuelve los encabezados no reconocidos. */
export function mapImportRows(table: string[][]) {
  const [header = [], ...body] = table;
  const index = new Map<ImportField, number>();
  const unknown: string[] = [];
  header.forEach((name, position) => {
    const field = IMPORT_FIELDS.find((f) => aliases[f].some((alias) => norm(alias) === norm(name)));
    if (field && !index.has(field)) index.set(field, position);
    else if (name) unknown.push(name);
  });
  const records = body.map(
    (cells) =>
      Object.fromEntries(IMPORT_FIELDS.map((f) => [f, index.has(f) ? (cells[index.get(f)!] ?? "") : ""])) as Record<
        ImportField,
        string
      >,
  );
  return { records, missing: (["firstName", "lastName", "phone"] as const).filter((f) => !index.has(f)), unknown };
}

/** Acepta AAAA-MM-DD o DD/MM/AAAA; cualquier otra cosa se deja tal cual para que la validación la rechace. */
export function normalizeBirthDate(value: string) {
  const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(value.trim());
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : value.trim();
}
