import { crc32 } from "node:zlib";

/**
 * Libro de Excel (.xlsx) de una sola hoja, sin dependencias: un zip sin comprimir con SpreadsheetML.
 * Título y subtítulo arriba, encabezado en negrita sobre color de marca, encabezado fijo, filtros, anchos
 * a la medida y números reales con formato. El texto va como cadena (nunca como fórmula).
 */
export type XlsxInput = {
  sheetName: string;
  title: string;
  subtitle: string;
  header: string[];
  rows: string[][];
  /** Columnas (por posición) que se guardan como número con dos decimales. */
  moneyColumns?: number[];
  /** Columnas que se guardan como número entero. */
  integerColumns?: number[];
  accent?: string;
};

const esc = (value: string) =>
  value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const column = (index: number) => {
  let n = index + 1,
    out = "";
  while (n > 0) {
    out = String.fromCharCode(65 + ((n - 1) % 26)) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
};
const text = (ref: string, style: number, value: string) =>
  `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${esc(value)}</t></is></c>`;

const STYLE = {
  title: 1,
  subtitle: 2,
  header: 3,
  money: 4,
  integer: 5,
  text: 6,
  moneyAlt: 7,
  integerAlt: 8,
  textAlt: 9,
};

function styles(accent: string) {
  const color = /^#[0-9a-f]{6}$/i.test(accent) ? accent.slice(1).toUpperCase() : "132219";
  const border = `<border><left/><right/><top/><bottom style="thin"><color rgb="FFE3E6EA"/></bottom><diagonal/></border>`;
  const xf = (numFmt: number, fill: number, align = "") =>
    `<xf numFmtId="${numFmt}" fontId="0" fillId="${fill}" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1"${align ? ` applyAlignment="1">${align}</xf>` : "/>"}`;
  const left = `<alignment vertical="center"/>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;Q&quot; #,##0.00"/></numFmts>
<fonts count="4">
<font><sz val="11"/><name val="Calibri"/></font>
<font><b/><sz val="16"/><color rgb="FF${color}"/><name val="Calibri"/></font>
<font><i/><sz val="10"/><color rgb="FF5B6670"/><name val="Calibri"/></font>
<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
</fonts>
<fills count="4">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF${color}"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFF4F6F8"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>${border}</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="10">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="3" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
${xf(164, 0)}
${xf(3, 0)}
${xf(0, 0, left)}
${xf(164, 3)}
${xf(3, 3)}
${xf(0, 3, left)}
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
}

function sheet(input: XlsxInput) {
  const money = new Set(input.moneyColumns ?? []);
  const integer = new Set(input.integerColumns ?? []);
  const lastCol = column(input.header.length - 1);
  const headerRow = 4;
  const widths = input.header.map((h, i) => {
    const longest = input.rows.reduce((max, row) => Math.max(max, (row[i] ?? "").length), h.length);
    return Math.min(48, Math.max(11, longest + 3));
  });
  const body = input.rows
    .map((row, r) => {
      const n = headerRow + 1 + r;
      const alt = r % 2 === 1;
      const cells = input.header.map((_, c) => {
        const ref = `${column(c)}${n}`;
        const value = row[c] ?? "";
        const numeric = /^-?\d+(\.\d+)?$/.test(value);
        if (numeric && money.has(c))
          return `<c r="${ref}" s="${alt ? STYLE.moneyAlt : STYLE.money}"><v>${value}</v></c>`;
        if (numeric && integer.has(c))
          return `<c r="${ref}" s="${alt ? STYLE.integerAlt : STYLE.integer}"><v>${value}</v></c>`;
        return text(ref, alt ? STYLE.textAlt : STYLE.text, value);
      });
      return `<row r="${n}">${cells.join("")}</row>`;
    })
    .join("");
  const last = headerRow + input.rows.length;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
<sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="${headerRow}" topLeftCell="A${headerRow + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="18"/>
<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>
<sheetData>
<row r="1" ht="26" customHeight="1">${text("A1", STYLE.title, input.title)}</row>
<row r="2">${text("A2", STYLE.subtitle, input.subtitle)}</row>
<row r="${headerRow}" ht="24" customHeight="1">${input.header.map((h, c) => text(`${column(c)}${headerRow}`, STYLE.header, h)).join("")}</row>
${body}
</sheetData>
<autoFilter ref="A${headerRow}:${lastCol}${Math.max(last, headerRow)}"/>
<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>
<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;
}

function zip(files: { name: string; data: Buffer }[]) {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name, "utf8");
    const crc = crc32(file.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // nombres en UTF-8
    local.writeUInt16LE(0, 8); // sin compresión
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0x21, 12); // 1980-01-01
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(file.data.length, 18);
    local.writeUInt32LE(file.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    parts.push(local, name, file.data);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(0x0800, 8);
    entry.writeUInt16LE(0x21, 14);
    entry.writeUInt32LE(crc, 16);
    entry.writeUInt32LE(file.data.length, 20);
    entry.writeUInt32LE(file.data.length, 24);
    entry.writeUInt16LE(name.length, 28);
    entry.writeUInt32LE(offset, 42);
    central.push(entry, name);
    offset += local.length + name.length + file.data.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, directory, end]);
}

export function buildXlsx(input: XlsxInput) {
  const name = esc(input.sheetName.replace(/[\\/?*[\]:]/g, " ").slice(0, 31));
  const file = (path: string, xml: string) => ({ name: path, data: Buffer.from(xml, "utf8") });
  const head = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n`;
  return zip([
    file(
      "[Content_Types].xml",
      `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    ),
    file(
      "_rels/.rels",
      `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ),
    file(
      "xl/workbook.xml",
      `${head}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${name}" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${name}'!$A$4:$${column(input.header.length - 1)}$${Math.max(4, 4 + input.rows.length)}</definedName></definedNames></workbook>`,
    ),
    file(
      "xl/_rels/workbook.xml.rels",
      `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    ),
    file("xl/styles.xml", styles(input.accent ?? "#132219")),
    file("xl/worksheets/sheet1.xml", sheet(input)),
  ]);
}
