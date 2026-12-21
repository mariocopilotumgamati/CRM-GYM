/* eslint-disable @next/next/no-img-element -- vistas previas locales (blob), no imágenes del servidor */
"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { operationAction } from "@/app/(workspace)/operations";
import { Button } from "@/components/ui/button";
import { Check, ImagePlus, PackagePlus, Plus, Trash2, X } from "lucide-react";
import { BarcodeField } from "@/components/barcode-field";
import { ActionError } from "@/components/action-error";
import { Pill } from "@/components/status-pill";
import { IMAGE_ACCEPT, shrinkImage } from "@/lib/image-shrink";

const MAX_IMAGE = 2 * 1024 * 1024;
const money = (value: number) => value.toLocaleString("es-GT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const number = (value: string) => (value.trim() === "" ? NaN : Number(value));

/** Panel lateral para agregar productos. Envía exactamente los mismos campos que antes. */
export function QuickProductForm({ categories = [] }: { categories?: string[] }) {
  const [state, action, pending] = useActionState(operationAction, {});
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const id = useId();
  const [values, setValues] = useState({
    name: "",
    category: "General",
    cost: "",
    price: "",
    initialStock: "0",
    minimumStock: "5",
  });
  const [available, setAvailable] = useState(true);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [preview, setPreview] = useState<string | null>(null);
  const [imageError, setImageError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [toast, setToast] = useState("");

  const set = (name: keyof typeof values) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setValues((v) => ({ ...v, [name]: event.target.value }));
  const touch = (name: string) => () => setTouched((t) => ({ ...t, [name]: true }));
  const cost = number(values.cost),
    price = number(values.price),
    stock = number(values.initialStock);
  const errors: Record<string, string> = {
    name: values.name.trim() ? "" : "Escribe el nombre del producto.",
    category: values.category.trim() ? "" : "Elige o escribe una categoría.",
    cost: Number.isFinite(cost) && cost >= 0 ? "" : "Indica el costo (0 o más).",
    price: Number.isFinite(price) && price >= 0 ? "" : "Indica el precio de venta (0 o más).",
    initialStock: Number.isInteger(stock) && stock >= 0 ? "" : "Usa un número entero de 0 o más.",
    minimumStock:
      Number.isInteger(number(values.minimumStock)) && number(values.minimumStock) >= 0
        ? ""
        : "Usa un número entero de 0 o más.",
  };
  const invalid = Object.values(errors).some(Boolean) || !!imageError;
  const left = Number.isInteger(stock) && stock > 0 ? stock : 0;
  const profit = Number.isFinite(cost) && Number.isFinite(price) ? price - cost : null;
  const margin = profit !== null && price > 0 ? Math.round((profit / price) * 100) : null;
  const show = (name: string) => touched[name] && errors[name];

  // Guardar redirige y la página se vuelve a montar: el aviso se confirma al montar, solo si el envío
  // se hizo hace pocos segundos y no devolvió error (operationAction redirige únicamente tras guardar).
  useEffect(() => {
    let sent = 0;
    try {
      sent = Number(sessionStorage.getItem("product-submitted"));
      sessionStorage.removeItem("product-submitted");
    } catch {
      /* sin almacenamiento no hay aviso */
    }
    if (!sent || Date.now() - sent > 15000) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lee sessionStorage, solo existe en el navegador
    setToast("Producto guardado");
    const timer = setTimeout(() => setToast(""), 4000);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (state.error) {
      try {
        sessionStorage.removeItem("product-submitted");
      } catch {
        /* nada */
      }
    }
  }, [state.error]);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  async function choose(original?: File) {
    setImageError("");
    if (!original) return;
    let picked: File;
    try {
      picked = await shrinkImage(original, MAX_IMAGE, 1200);
    } catch {
      setImageError("Usa una imagen PNG, JPG o WebP válida.");
      clear();
      return;
    }
    const transfer = new DataTransfer();
    transfer.items.add(picked);
    if (file.current) file.current.files = transfer.files;
    setPreview(URL.createObjectURL(picked));
  }
  function clear() {
    if (file.current) file.current.value = "";
    setPreview(null);
  }

  return (
    <>
      <div className="product-toolbar">
        <Button type="button" onClick={() => dialog.current?.showModal()}>
          <Plus size={16} aria-hidden="true" />
          Nuevo producto
        </Button>
      </div>
      {toast && (
        <div className="toast" role="status">
          <Check size={16} aria-hidden="true" />
          {toast}
        </div>
      )}
      <dialog
        ref={dialog}
        className="drawer"
        aria-labelledby={`${id}-title`}
        onClick={(event) => {
          if (event.target === dialog.current) dialog.current?.close();
        }}
      >
        <form
          ref={form}
          action={action}
          className="quick-entry-form drawer-form"
          noValidate
          onSubmit={() => {
            try {
              sessionStorage.setItem("product-submitted", String(Date.now()));
            } catch {
              /* nada */
            }
          }}
        >
          <input type="hidden" name="operation" value="product" />
          {available && <input type="hidden" name="isActive" value="on" />}
          <header className="drawer-header">
            <span className="quick-entry-icon">
              <PackagePlus size={20} aria-hidden="true" />
            </span>
            <div>
              <h2 id={`${id}-title`}>Agregar producto</h2>
              <p>El código SKU se genera automáticamente.</p>
            </div>
            <button
              type="button"
              className="drawer-close"
              onClick={() => dialog.current?.close()}
              aria-label="Cerrar panel"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </header>
          <div className="drawer-body">
            <div className="drawer-fields">
              <fieldset className="drawer-group">
                <legend>Información</legend>
                <label className="field">
                  <span>Nombre del producto</span>
                  <input
                    className="input"
                    name="name"
                    required
                    maxLength={120}
                    placeholder="Ej. Agua salvavidas"
                    value={values.name}
                    onChange={set("name")}
                    onBlur={touch("name")}
                    aria-invalid={!!show("name")}
                  />
                  {show("name") && (
                    <small className="field-error" role="alert">
                      {errors.name}
                    </small>
                  )}
                </label>
                <label className="field">
                  <span>Categoría</span>
                  <input
                    className="input"
                    name="category"
                    required
                    maxLength={80}
                    value={values.category}
                    onChange={set("category")}
                    onBlur={touch("category")}
                    aria-invalid={!!show("category")}
                  />
                  {show("category") && (
                    <small className="field-error" role="alert">
                      {errors.category}
                    </small>
                  )}
                </label>
                {categories.length > 0 && (
                  <div className="chips" role="group" aria-label="Categorías existentes">
                    {categories.map((c) => (
                      <button
                        type="button"
                        key={c}
                        className="chip"
                        aria-pressed={values.category === c}
                        onClick={() => setValues((v) => ({ ...v, category: c }))}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                )}
                <div className="field">
                  <span>Disponibilidad</span>
                  <div className="chips" role="group" aria-label="Disponibilidad">
                    <button type="button" className="chip" aria-pressed={available} onClick={() => setAvailable(true)}>
                      Disponible para venta
                    </button>
                    <button
                      type="button"
                      className="chip"
                      aria-pressed={!available}
                      onClick={() => setAvailable(false)}
                    >
                      No disponible
                    </button>
                  </div>
                </div>
              </fieldset>
              <fieldset className="drawer-group">
                <legend>Precio e inventario</legend>
                <div className="field-row">
                  <label className="field">
                    <span>Costo</span>
                    <span className="input-group">
                      <i aria-hidden="true">Q</i>
                      <input
                        className="input"
                        name="cost"
                        aria-label="Costo"
                        type="number"
                        required
                        min="0"
                        step="0.01"
                        placeholder="0.00"
                        value={values.cost}
                        onChange={set("cost")}
                        onBlur={touch("cost")}
                        aria-invalid={!!show("cost")}
                      />
                    </span>
                    {show("cost") && (
                      <small className="field-error" role="alert">
                        {errors.cost}
                      </small>
                    )}
                  </label>
                  <label className="field">
                    <span>Precio de venta</span>
                    <span className="input-group">
                      <i aria-hidden="true">Q</i>
                      <input
                        className="input"
                        name="price"
                        aria-label="Precio de venta"
                        type="number"
                        required
                        min="0"
                        step="0.01"
                        placeholder="0.00"
                        value={values.price}
                        onChange={set("price")}
                        onBlur={touch("price")}
                        aria-invalid={!!show("price")}
                      />
                    </span>
                    {show("price") && (
                      <small className="field-error" role="alert">
                        {errors.price}
                      </small>
                    )}
                  </label>
                </div>
                {profit !== null && (
                  <p className={`margin-note${profit < 0 ? " is-loss" : ""}`} aria-live="polite">
                    {profit < 0 ? "Vendes por debajo del costo: " : "Utilidad por unidad: "}
                    <strong>Q {money(profit)}</strong>
                    {margin !== null && (
                      <>
                        {" "}
                        · Margen <strong>{margin}%</strong>
                      </>
                    )}
                  </p>
                )}
                <div className="field-row">
                  <label className="field">
                    <span>Stock inicial</span>
                    <input
                      className="input"
                      name="initialStock"
                      type="number"
                      required
                      min="0"
                      max="1000000"
                      value={values.initialStock}
                      onChange={set("initialStock")}
                      onBlur={touch("initialStock")}
                      aria-invalid={!!show("initialStock")}
                    />
                    {show("initialStock") && (
                      <small className="field-error" role="alert">
                        {errors.initialStock}
                      </small>
                    )}
                  </label>
                  <label className="field">
                    <span>Alerta de stock mínimo</span>
                    <input
                      className="input"
                      name="minimumStock"
                      type="number"
                      required
                      min="0"
                      max="1000000"
                      value={values.minimumStock}
                      onChange={set("minimumStock")}
                      onBlur={touch("minimumStock")}
                      aria-invalid={!!show("minimumStock")}
                    />
                    {show("minimumStock") && (
                      <small className="field-error" role="alert">
                        {errors.minimumStock}
                      </small>
                    )}
                  </label>
                </div>
              </fieldset>
              <fieldset className="drawer-group">
                <legend>Foto y código</legend>
                <div
                  className={`dropzone${dragging ? " is-dragging" : ""}`}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(event) => {
                    event.preventDefault();
                    setDragging(false);
                    choose(event.dataTransfer.files[0]);
                  }}
                >
                  <input
                    ref={file}
                    className="dropzone-input"
                    name="image"
                    type="file"
                    accept={IMAGE_ACCEPT}
                    aria-label="Foto del producto (PNG, JPG o WebP)"
                    onChange={(event) => choose(event.target.files?.[0])}
                  />
                  {preview ? (
                    <div className="dropzone-done">
                      <img src={preview} alt="Vista previa de la foto" />
                      <button type="button" className="button button-outline button-sm" onClick={clear}>
                        <Trash2 size={14} aria-hidden="true" />
                        Quitar
                      </button>
                    </div>
                  ) : (
                    <div className="dropzone-empty">
                      <ImagePlus size={22} aria-hidden="true" />
                      <strong>Arrastra la foto o haz clic</strong>
                      <small>PNG, JPG o WebP</small>
                    </div>
                  )}
                </div>
                {imageError && (
                  <small className="field-error" role="alert">
                    {imageError}
                  </small>
                )}
                <BarcodeField disabled={pending} />
              </fieldset>
            </div>
            <aside className="preview" aria-label="Vista previa del producto">
              <span className="preview-caption">Así se verá al vender</span>
              <div className="preview-tile">
                {preview ? (
                  <img src={preview} alt="" />
                ) : (
                  <span className="pos-placeholder">{(values.name.trim()[0] ?? "?").toUpperCase()}</span>
                )}
                <strong>{values.name.trim() || "Nombre del producto"}</strong>
                <small>{values.category.trim() || "Categoría"}</small>
                <span className="preview-price">Q {Number.isFinite(price) ? money(price) : "0.00"}</span>
                <Pill tone={!available ? "bad" : left === 0 ? "warn" : "ok"}>
                  {!available ? "No disponible" : left === 0 ? "Agotado" : `${left} en existencia`}
                </Pill>
              </div>
            </aside>
          </div>
          <footer className="drawer-footer">
            <ActionError state={state} />
            <Button type="button" variant="outline" onClick={() => dialog.current?.close()}>
              Cancelar
            </Button>
            <Button className="quick-entry-submit" disabled={pending || invalid} type="submit">
              {pending ? "Guardando…" : "Agregar producto"}
            </Button>
          </footer>
        </form>
      </dialog>
    </>
  );
}
