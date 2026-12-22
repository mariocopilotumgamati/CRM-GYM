"use client";
import { useActionState, useRef, useState } from "react";
import { operationAction } from "@/app/(workspace)/operations";
import { Button } from "@/components/ui/button";
import { MarkdownField } from "@/components/markdown-field";
import { ActionError } from "@/components/action-error";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useUnsavedChanges } from "@/lib/use-unsaved-changes";

export type Field = {
  name: string;
  label: string;
  type?: string;
  value?: string;
  checked?: boolean;
  required?: boolean;
  maxLength?: number;
  min?: string;
  max?: string;
  options?: { value: string; label: string }[];
  markdown?: boolean;
};
export function RecordForm({
  operation,
  fields,
  hidden = {},
  submit = "Guardar",
  confirm,
  children,
}: {
  operation: string;
  fields: Field[];
  hidden?: Record<string, string>;
  submit?: string;
  /** Si se indica, pide confirmación en un diálogo antes de enviar (acciones difíciles de deshacer). */
  confirm?: { title: string; body: string; label?: string };
  children?: React.ReactNode;
}) {
  const [state, action, pending] = useActionState(operationAction, {});
  const formRef = useRef<HTMLFormElement>(null);
  useUnsavedChanges(formRef);
  const [asking, setAsking] = useState(false);
  return (
    <form ref={formRef} action={action} className="record-form">
      <input type="hidden" name="operation" value={operation} />
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div className="record-fields">
        {fields.map((field) =>
          field.markdown ? (
            <MarkdownField
              key={field.name}
              name={field.name}
              label={field.label}
              defaultValue={field.value}
              maxLength={field.maxLength}
            />
          ) : (
            <label key={field.name} className={field.type === "checkbox" ? "record-checkbox" : "form-field"}>
              {field.type !== "checkbox" && <span>{field.label}</span>}
              {field.options ? (
                <select className="input" name={field.name} defaultValue={field.value} required={field.required}>
                  {field.options.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              ) : field.type === "textarea" ? (
                <textarea
                  className="input"
                  name={field.name}
                  defaultValue={field.value}
                  maxLength={field.maxLength}
                  rows={4}
                />
              ) : (
                <input
                  className={field.type === "checkbox" ? undefined : "input"}
                  type={field.type ?? "text"}
                  autoComplete={field.type === "password" ? "new-password" : undefined}
                  name={field.name}
                  defaultValue={field.value}
                  defaultChecked={field.checked}
                  required={field.required}
                  maxLength={field.maxLength}
                  min={field.min}
                  max={field.max}
                  step={field.type === "number" ? "1" : undefined}
                  accept={field.type === "file" ? "image/png,image/jpeg,image/webp" : undefined}
                />
              )}
              {field.type === "checkbox" && <span>{field.label}</span>}
            </label>
          ),
        )}
      </div>
      {children}
      <ActionError state={state} />
      <Button
        disabled={pending}
        type={confirm ? "button" : "submit"}
        onClick={
          confirm
            ? () => {
                if (formRef.current?.reportValidity()) setAsking(true);
              }
            : undefined
        }
      >
        {pending ? "Guardando…" : submit}
      </Button>
      {confirm && (
        <ConfirmDialog
          open={asking}
          title={confirm.title}
          body={confirm.body}
          confirmLabel={confirm.label ?? submit}
          danger
          onCancel={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false);
            formRef.current?.requestSubmit();
          }}
        />
      )}
    </form>
  );
}
