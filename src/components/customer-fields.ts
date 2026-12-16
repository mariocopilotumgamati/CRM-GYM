import type { Field } from "@/components/record-form";
import { todayGuatemala } from "@/lib/membership-rules";
export function customerFields(values: Record<string, string | boolean> = {}): Field[] {
  return [
    { name: "firstName", label: "Primer nombre", required: true, maxLength: 80 },
    { name: "middleName", label: "Segundo nombre", maxLength: 80 },
    { name: "lastName", label: "Primer apellido", required: true, maxLength: 80 },
    { name: "secondLastName", label: "Segundo apellido", maxLength: 80 },
    { name: "phone", label: "Teléfono", type: "tel", required: true, maxLength: 20 },
    { name: "whatsapp", label: "WhatsApp", type: "tel", maxLength: 20 },
    { name: "emergencyContactName", label: "Contacto de emergencia (nombre)", maxLength: 120 },
    { name: "emergencyContactPhone", label: "Contacto de emergencia (teléfono)", type: "tel", maxLength: 20 },
    { name: "birthDate", label: "Fecha de nacimiento", type: "date", min: "1900-01-01", max: todayGuatemala() },
    { name: "notes", label: "Observaciones", type: "textarea", maxLength: 2000, markdown: true },
    { name: "communicationConsent", label: "Autoriza recibir comunicaciones", type: "checkbox" },
    {
      name: "allowDuplicate",
      label: "Revisé los posibles duplicados; corresponde a una persona diferente",
      type: "checkbox",
    },
  ].map((field) => ({
    ...field,
    value: typeof values[field.name] === "string" ? String(values[field.name]) : undefined,
    checked: values[field.name] === true,
  }));
}
