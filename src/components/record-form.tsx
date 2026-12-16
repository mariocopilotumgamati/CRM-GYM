"use client";
import { useActionState } from "react";
import { operationAction } from "@/app/(workspace)/operations";
import { Button } from "@/components/ui/button";
import { MarkdownField } from "@/components/markdown-field";
import { ActionError } from "@/components/action-error";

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
  children,
}: {
  operation: string;
  fields: Field[];
  hidden?: Record<string, string>;
  submit?: string;
  children?: React.ReactNode;
}) {
  const [state, action, pending] = useActionState(operationAction, {});
  return (
    <form action={action} className="record-form">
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
                />
              )}
              {field.type === "checkbox" && <span>{field.label}</span>}
            </label>
          ),
        )}
      </div>
      {children}
      <ActionError state={state} />
      <Button disabled={pending} type="submit">
        {pending ? "Guardando…" : submit}
      </Button>
    </form>
  );
}
