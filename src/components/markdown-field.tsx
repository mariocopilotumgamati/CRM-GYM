"use client";

import { useRef, useState } from "react";
import { Bold, CheckSquare, Eye, Italic, Link2, List, Pencil } from "lucide-react";
import dynamic from "next/dynamic";

// La vista previa (react-markdown + remark-gfm, unos 150 KB) solo se descarga al abrirla, no con cada formulario.
const RichText = dynamic(() => import("@/components/rich-text").then((m) => m.RichText), {
  loading: () => <span className="record-help">Cargando vista previa…</span>,
});

/** Textarea con barra de formato y vista previa. Envía el mismo campo de texto de siempre. */
export function MarkdownField({
  name,
  label,
  defaultValue = "",
  maxLength,
}: {
  name: string;
  label: string;
  defaultValue?: string;
  maxLength?: number;
}) {
  const [value, setValue] = useState(defaultValue);
  const [preview, setPreview] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const wrap = (before: string, after = before, fallback = "texto") => {
    const el = area.current;
    if (!el) return;
    const { selectionStart: start, selectionEnd: end } = el;
    const chosen = value.slice(start, end) || fallback;
    setValue(`${value.slice(0, start)}${before}${chosen}${after}${value.slice(end)}`);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + chosen.length);
    });
  };
  const line = (prefix: string) => {
    const el = area.current;
    if (!el) return;
    const start = value.lastIndexOf("\n", el.selectionStart - 1) + 1;
    setValue(`${value.slice(0, start)}${prefix}${value.slice(start)}`);
    requestAnimationFrame(() => el.focus());
  };
  const run = (key: string) => {
    if (key === "b") wrap("**");
    else if (key === "i") wrap("*");
    else if (key === "l") line("- ");
    else if (key === "t") line("- [ ] ");
    else wrap("[", "](https://)", "texto");
  };
  const tools = [
    ["Negrita", Bold, "b"],
    ["Cursiva", Italic, "i"],
    ["Lista", List, "l"],
    ["Lista de tareas", CheckSquare, "t"],
    ["Enlace", Link2, "k"],
  ] as const;
  return (
    <div className="form-field md-field">
      <span>{label}</span>
      <div className="md-toolbar" role="toolbar" aria-label="Formato">
        {tools.map(([title, Icon, key]) => (
          <button
            type="button"
            key={title}
            onClick={() => run(key)}
            disabled={preview}
            aria-label={title}
            title={title}
          >
            <Icon size={15} strokeWidth={1.75} aria-hidden="true" />
          </button>
        ))}
        <button type="button" className="md-toggle" onClick={() => setPreview(!preview)} aria-pressed={preview}>
          {preview ? (
            <>
              <Pencil size={14} aria-hidden="true" /> Editar
            </>
          ) : (
            <>
              <Eye size={14} aria-hidden="true" /> Vista previa
            </>
          )}
        </button>
      </div>
      <textarea
        ref={area}
        className="input"
        name={name}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        maxLength={maxLength}
        rows={5}
        hidden={preview}
        aria-label={label}
        placeholder="Admite **negritas**, listas y - [ ] tareas"
      />
      {preview && (
        <div className="input md-preview">
          {value.trim() ? <RichText>{value}</RichText> : <span className="record-help">Nada que mostrar.</span>}
        </div>
      )}
    </div>
  );
}
