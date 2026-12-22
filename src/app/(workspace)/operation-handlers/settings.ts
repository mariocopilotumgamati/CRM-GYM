import "server-only";
import { revalidatePath } from "next/cache";
import { MAX_LOGO_BYTES } from "@/lib/gym-brand";
import { saveEmployee } from "@/services/employees";
import { saveGymBrand } from "@/services/gym-brand";
import { saveContacts, prepareMessage, updateMessage } from "@/services/messages";
import { savePublicPage } from "@/services/public-page";
import { queueOfficialMessage } from "@/services/official-messages";
import { checked, readUpload, tooLarge, type OperationHandler } from "./shared";

/** Ajustes del gimnasio, empleados y mensajería (asistida y oficial). */
export const settingsOperations: Record<string, OperationHandler> = {
  "gym-brand": async (ctx, data, form) => {
    if (tooLarge(form, "logo", MAX_LOGO_BYTES)) return { error: "El logo debe pesar como máximo 512 KB." };
    await saveGymBrand(ctx, { ...data, removeLogo: checked(data, "removeLogo") }, await readUpload(form, "logo"));
    // La marca cambia el menú y la cabecera de todas las pantallas.
    revalidatePath("/", "layout");
    return { destination: "/configuracion" };
  },
  employee: async (ctx, data) => {
    await saveEmployee(ctx, { ...data, isActive: checked(data, "isActive") });
    return { destination: "/empleados" };
  },
  contacts: async (ctx, data) => {
    await saveContacts(ctx, data);
    return { destination: "/configuracion" };
  },
  "public-page": async (ctx, data) => {
    await savePublicPage(ctx, { ...data, publicPageEnabled: checked(data, "publicPageEnabled") });
    return { destination: "/configuracion" };
  },
  message: async (ctx, data) => ({ destination: `/mensajes/${await prepareMessage(ctx, data)}` }),
  "message-status": async (ctx, data) => ({
    destination: `/mensajes/${await updateMessage(ctx, { ...data, acknowledged: checked(data, "acknowledged") })}`,
  }),
  "official-message": async (ctx, data) => {
    const [template, language] = String(data.templateKey ?? "").split(":");
    const parameters = String(data.parameters ?? "").trim() ? String(data.parameters).split(/\r?\n/) : [];
    await queueOfficialMessage(ctx, { ...data, template, language, parameters });
    return { destination: "/mensajes/oficial" };
  },
};
