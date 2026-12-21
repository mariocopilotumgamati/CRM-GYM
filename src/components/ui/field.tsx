import * as React from "react";
import { cn } from "@/lib/utils";

type FieldProps = {
  label: string;
  /** Texto de ayuda bajo el control. */
  hint?: string;
  /** Mensaje de error en línea; marca el control como inválido. */
  error?: string;
  className?: string;
};

type ControlProps<T extends React.ElementType> = Omit<React.ComponentProps<T>, "id" | "children"> & FieldProps;

function useFieldIds(id?: string, hint?: string, error?: string) {
  const auto = React.useId();
  const base = id ?? auto;
  const describedBy = [hint ? `${base}-hint` : "", error ? `${base}-error` : ""].filter(Boolean).join(" ") || undefined;
  return { base, describedBy };
}

function FieldShell({
  base,
  label,
  hint,
  error,
  className,
  children,
}: FieldProps & { base: string; children: React.ReactNode }) {
  return (
    <div className={cn("ui-field", className)}>
      <label className="ui-field-label" htmlFor={base}>
        {label}
      </label>
      {children}
      {hint && !error && (
        <p id={`${base}-hint`} className="ui-field-hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${base}-error`} className="ui-field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** Etiqueta + campo + ayuda + error, con `htmlFor`, `aria-invalid` y `aria-describedby` ya conectados. */
export function Field({
  label,
  hint,
  error,
  className,
  id,
  ...props
}: Omit<React.ComponentProps<"input">, "id"> & FieldProps & { id?: string }) {
  const { base, describedBy } = useFieldIds(id, hint, error);
  return (
    <FieldShell base={base} label={label} hint={hint} error={error} className={className}>
      <input
        id={base}
        className="ui-field-control"
        aria-invalid={!!error || undefined}
        aria-describedby={describedBy}
        {...props}
      />
    </FieldShell>
  );
}

export function TextareaField({ label, hint, error, className, ...props }: ControlProps<"textarea"> & { id?: string }) {
  const { base, describedBy } = useFieldIds(props.id, hint, error);
  return (
    <FieldShell base={base} label={label} hint={hint} error={error} className={className}>
      <textarea
        id={base}
        className="ui-field-control"
        aria-invalid={!!error || undefined}
        aria-describedby={describedBy}
        {...props}
      />
    </FieldShell>
  );
}

export function SelectField({
  label,
  hint,
  error,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<"select">, "id"> & FieldProps & { id?: string }) {
  const { base, describedBy } = useFieldIds(props.id, hint, error);
  return (
    <FieldShell base={base} label={label} hint={hint} error={error} className={className}>
      <select
        id={base}
        className="ui-field-control"
        aria-invalid={!!error || undefined}
        aria-describedby={describedBy}
        {...props}
      >
        {children}
      </select>
    </FieldShell>
  );
}

/** Controles sueltos (sin etiqueta propia) para usar dentro de un `Field` personalizado o una tabla. */
export const Textarea = ({ className, ...props }: React.ComponentProps<"textarea">) => (
  <textarea data-slot="textarea" className={cn("ui-field-control", className)} {...props} />
);
export const Select = ({ className, ...props }: React.ComponentProps<"select">) => (
  <select data-slot="select" className={cn("ui-field-control", className)} {...props} />
);

export function Checkbox({
  label,
  className,
  ...props
}: Omit<React.ComponentProps<"input">, "type"> & { label: string }) {
  return (
    <label className={cn("ui-check-row", className)}>
      <input type="checkbox" className="ui-check" {...props} />
      <span>{label}</span>
    </label>
  );
}

export function Switch({
  label,
  className,
  ...props
}: Omit<React.ComponentProps<"input">, "type" | "role"> & { label: string }) {
  return (
    <label className={cn("ui-check-row", className)}>
      <input type="checkbox" role="switch" className="ui-switch" {...props} />
      <span>{label}</span>
    </label>
  );
}
