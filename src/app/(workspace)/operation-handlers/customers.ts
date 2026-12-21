import "server-only";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { saveCustomer, archiveCustomer, savePlan, requestMembership, cancelMembership } from "@/services/customers";
import { changeQr } from "@/services/access";
import { changeMembershipState, saveCustomerPhoto } from "@/services/customer-care";
import { enrollAndCharge, EnrollmentIncomplete } from "@/services/enrollment";
import { savePromotion } from "@/services/promotions";
import { resendCustomerQr } from "@/services/whatsapp-qr";
import { legacyModulesEnabled, MODULE_DISABLED } from "@/lib/features";
import { formItems } from "@/lib/form-operations";
import { checked, idOf, readUpload, tooLarge, TWO_MB, type OperationHandler } from "./shared";

/** Clientes, planes, membresías, inscripción con cobro, QR y promociones. */
export const customerOperations: Record<string, OperationHandler> = {
  customer: async (ctx, data) => ({
    destination: `/clientes/${await saveCustomer(ctx, { ...data, id: idOf(data) || undefined, communicationConsent: checked(data, "communicationConsent"), allowDuplicate: checked(data, "allowDuplicate") })}`,
  }),
  // Sin destino propio: vuelve al listado de Clientes.
  archive: async (ctx, data) => {
    await archiveCustomer(ctx, idOf(data), Number(data.version));
  },
  "customer-photo": async (ctx, data, form) => {
    if (tooLarge(form, "photo", TWO_MB)) return { error: "La foto debe pesar como máximo 2 MB." };
    return {
      destination: `/clientes/${await saveCustomerPhoto(ctx, { ...data, remove: checked(data, "remove") }, await readUpload(form, "photo", { image: true }))}`,
    };
  },
  qr: async (ctx, data) => {
    const id = idOf(data);
    await changeQr(
      ctx,
      id,
      z.coerce.number().int().min(0).parse(data.qrVersion),
      z.enum(["ISSUE", "ROTATE", "REVOKE"]).parse(data.qrOperation),
    );
    return { destination: `/clientes/${id}` };
  },
  "qr-whatsapp": async (ctx, data) => {
    await resendCustomerQr(ctx, data);
    revalidatePath("/mensajes/oficial");
    return { destination: `/clientes/${String(data.customerId)}` };
  },
  plan: async (ctx, data) => {
    await savePlan(ctx, { ...data, id: idOf(data) || undefined, isActive: checked(data, "isActive") });
    return { destination: "/planes" };
  },
  membership: async (ctx, data) => {
    await requestMembership(ctx, data);
    return { destination: `/clientes/${String(data.customerId)}` };
  },
  "membership-state": async (ctx, data) => ({
    destination: `/clientes/${await changeMembershipState(ctx, { ...data, operation: data.stateOperation })}`,
  }),
  cancel: async (ctx, data) => {
    await cancelMembership(ctx, idOf(data));
    return { destination: "/membresias" };
  },
  // Inscribe y cobra en un envío; si el cobro falla, el cliente se conserva y se retoma desde su renovación.
  enroll: async (ctx, data, form) => {
    if (tooLarge(form, "evidence", TWO_MB)) return { error: "El comprobante debe pesar como máximo 2 MB." };
    try {
      const result = await enrollAndCharge(
        ctx,
        {
          ...data,
          id: undefined,
          received: checked(data, "received"),
          communicationConsent: checked(data, "communicationConsent"),
          allowDuplicate: checked(data, "allowDuplicate"),
        },
        await readUpload(form, "evidence", { image: true }),
      );
      return { destination: `/pagos/${result.paymentId}` };
    } catch (error) {
      if (!(error instanceof EnrollmentIncomplete)) throw error;
      return { destination: `/clientes/nuevo?customer=${error.customerId}&aviso=cobro` };
    }
  },
  promotion: async (ctx, data) => {
    if (!legacyModulesEnabled()) return { error: MODULE_DISABLED };
    await savePromotion(ctx, {
      ...data,
      id: idOf(data) || undefined,
      isActive: checked(data, "isActive"),
      items: formItems(data.items),
    });
    return { destination: "/promociones" };
  },
};
