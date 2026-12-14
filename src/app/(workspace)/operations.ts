"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { requireSession } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/origin";
import { publicError } from "@/lib/errors";
import { affectedRoutes, formItems } from "@/lib/form-operations";
import { saveCustomer,archiveCustomer,savePlan,requestMembership,cancelMembership } from "@/services/customers";
import { changeQr } from "@/services/access";
import { saveProduct, adjustStock, createSale, decideSalePayment } from "@/services/inventory";
import { openCash, closeCash, addCashMovement } from "@/services/cash";
import { saveContacts,prepareMessage,updateMessage } from "@/services/messages";
import { saveEmployee } from "@/services/employees";
import { compensatePayment } from "@/services/compensations";
import { getDb } from "@/lib/db";
import { correctCashClosing } from "@/services/cash-corrections";
import { z } from "zod";
import { WHATSAPP_HINT } from "@/lib/membership-rules";
import { changeMembershipState,saveCustomerPhoto } from "@/services/customer-care";
import {queueOfficialMessage} from "@/services/official-messages";
import { saveGymBrand } from "@/services/gym-brand";
import { MAX_LOGO_BYTES } from "@/lib/gym-brand";
import { legacyModulesEnabled, MODULE_DISABLED } from "@/lib/features";
import { MAX_PRODUCT_IMAGE_BYTES } from "@/lib/product-image";
import { enrollAndCharge, EnrollmentIncomplete } from "@/services/enrollment";
import { savePromotion } from "@/services/promotions";
import { createExpense, voidExpense } from "@/services/expenses";
import { resendCustomerQr } from "@/services/whatsapp-qr";

export async function operationAction(_state:{error?:string;code?:string},form:FormData):Promise<{error?:string;code?:string}>{
  const ctx=await requireSession();
  let destination="/clientes";
  try{
    assertSameOrigin((await headers()).get("origin"));
    const data=Object.fromEntries(form);
    const id=String(data.id??"");
    switch(data.operation){
      case "qr-whatsapp": await resendCustomerQr(ctx,data);destination=`/clientes/${String(data.customerId)}`;revalidatePath("/mensajes/oficial");break;
      case "expense": await createExpense(ctx,data);destination="/gastos";break;
      case "expense-void": await voidExpense(ctx,data);destination="/gastos";break;
      case "gym-brand": {
        const file=form.get("logo");
        if(file instanceof File && file.size>MAX_LOGO_BYTES)return {error:"El logo debe pesar como máximo 512 KB."};
        await saveGymBrand(ctx,{...data,removeLogo:data.removeLogo==="on"},file instanceof File&&file.size?{bytes:new Uint8Array(await file.arrayBuffer()),mimeType:file.type}:undefined);
        revalidatePath("/","layout");destination="/configuracion";break;
      }
      case "official-message": {const [template,language]=String(data.templateKey??"").split(":");await queueOfficialMessage(ctx,{...data,template,language,parameters:String(data.parameters??"").trim()?String(data.parameters).split(/\r?\n/):[]});destination="/mensajes/oficial";break;}
      case "membership-state": destination=`/clientes/${await changeMembershipState(ctx,{...data,operation:data.stateOperation})}`;break;
      case "customer-photo": {
        const file=form.get("photo");
        if(file instanceof File && file.size>2*1024*1024)return {error:"La foto debe pesar como máximo 2 MB."};
        destination=`/clientes/${await saveCustomerPhoto(ctx,{...data,remove:data.remove==="on"},file instanceof File&&file.size?{bytes:new Uint8Array(await file.arrayBuffer()),mimeType:file.type}:undefined)}`;break;
      }
      case "compensation": {
        const compensationId=await compensatePayment(ctx,{...data,acknowledged:data.acknowledged==="on",restock:data.restock==="on",items:formItems(data.items)});
        const entry=await getDb().compensation.findFirstOrThrow({where:{id:compensationId,gymId:ctx.gym.id},select:{paymentId:true,salePayment:{select:{saleId:true}}}});
        destination=entry.paymentId?`/pagos/${entry.paymentId}`:`/ventas/${entry.salePayment!.saleId}`;
        revalidatePath("/clientes","layout");
        break;
      }
      case "employee": await saveEmployee(ctx,{...data,isActive:data.isActive==="on"});destination="/empleados";break;
      case "contacts": await saveContacts(ctx,data);destination="/configuracion";break;
      case "message": destination=`/mensajes/${await prepareMessage(ctx,data)}`;break;
      case "message-status": destination=`/mensajes/${await updateMessage(ctx,{...data,acknowledged:data.acknowledged==="on"})}`;break;
      case "cash-correction": await correctCashClosing(ctx,data);destination="/caja";break;
      case "cash-open": await openCash(ctx,data);destination="/caja";break;
      case "cash-close": await closeCash(ctx,data);destination="/caja";break;
      case "cash-movement": await addCashMovement(ctx,data);destination="/caja";break;
      case "product": {
        const file=form.get("image");
        if(file instanceof File && file.size>MAX_PRODUCT_IMAGE_BYTES)return {error:"La foto debe pesar como máximo 1 MB."};
        await saveProduct(ctx,{...data,id:id||undefined,isActive:data.isActive==="on",removeImage:data.removeImage==="on"},file instanceof File&&file.size?new Uint8Array(await file.arrayBuffer()):undefined);destination="/inventario";break;
      }
      case "stock": await adjustStock(ctx,data);destination="/inventario";break;
      case "sale-decision": destination=`/ventas/${await decideSalePayment(ctx,data)}`;break;
      case "sale": {
        const file=form.get("evidence");
        if(file instanceof File && file.size>2*1024*1024)return {error:"El comprobante debe pesar como máximo 2 MB."};
        const evidence=file instanceof File && file.size ? {bytes:new Uint8Array(await file.arrayBuffer()),mimeType:file.type}:undefined;
        destination=`/ventas/${await createSale(ctx,{requestKey:data.requestKey,received:data.received==="on",method:data.method,reference:data.reference,expectedTotal:data.expectedTotal,expectedPromotionId:data.expectedPromotionId,items:formItems(data.items,"")},evidence)}`;break;
      }
      case "qr": await changeQr(ctx,id,z.coerce.number().int().min(0).parse(data.qrVersion),z.enum(["ISSUE","ROTATE","REVOKE"]).parse(data.qrOperation));destination=`/clientes/${id}`;break;
      case "customer": destination=`/clientes/${await saveCustomer(ctx,{...data,id:id||undefined,communicationConsent:data.communicationConsent==="on",allowDuplicate:data.allowDuplicate==="on"})}`;break;
      case "archive": await archiveCustomer(ctx,id,Number(data.version)); break;
      case "plan": await savePlan(ctx,{...data,id:id||undefined,isActive:data.isActive==="on"});destination="/planes";break;
      case "promotion": if(!legacyModulesEnabled())return {error:MODULE_DISABLED};await savePromotion(ctx,{...data,id:id||undefined,isActive:data.isActive==="on",items:formItems(data.items)});destination="/promociones";break;
      case "enroll": {
        const file=form.get("evidence");
        if(file instanceof File && file.size>2*1024*1024)return {error:"El comprobante debe pesar como máximo 2 MB."};
        try{
          const result=await enrollAndCharge(ctx,{...data,id:undefined,received:data.received==="on",communicationConsent:data.communicationConsent==="on",allowDuplicate:data.allowDuplicate==="on"},file instanceof File&&file.size?{bytes:new Uint8Array(await file.arrayBuffer()),mimeType:file.type}:undefined);
          destination=`/pagos/${result.paymentId}`;
        }catch(error){
          if(!(error instanceof EnrollmentIncomplete))throw error;
          destination=`/clientes/nuevo?customer=${error.customerId}&aviso=cobro`;
        }
        break;
      }
      case "membership": await requestMembership(ctx,data);destination=`/clientes/${String(data.customerId)}`;break;
      case "cancel": await cancelMembership(ctx,id);destination="/membresias";break;
      default:return {error:"Operación desconocida."};
    }
  }catch(error){
    if(error instanceof ZodError){
      if(error.issues.some(issue=>issue.path[0]==="whatsapp"))return {error:WHATSAPP_HINT};
      return {error:"Revisa los campos obligatorios, cantidades, confirmación y precios con hasta dos decimales."};
    }
    if(typeof error==="object"&&error!==null&&"code" in error&&error.code==="P2002")return {error:"Ya existe un registro con ese nombre o código."};
    const shown=publicError(error);
    return {error:shown.error,code:shown.code};
  }
  for(const path of affectedRoutes(String(form.get("operation"))))revalidatePath(path);
  revalidatePath(destination.split("?")[0]);
  redirect(destination);
}
