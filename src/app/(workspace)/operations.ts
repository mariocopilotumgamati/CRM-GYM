"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { requireSession } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/origin";
import { publicError } from "@/lib/errors";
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

export async function operationAction(_state:{error?:string},form:FormData):Promise<{error?:string}>{
  const ctx=await requireSession();
  let destination="/clientes";
  try{
    assertSameOrigin((await headers()).get("origin"));
    const data=Object.fromEntries(form);
    const id=String(data.id??"");
    switch(data.operation){
      case "compensation": {
        const compensationId=await compensatePayment(ctx,{...data,acknowledged:data.acknowledged==="on",restock:data.restock==="on",items:JSON.parse(String(data.items??"[]"))});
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
      case "product": await saveProduct(ctx,{...data,id:id||undefined,isActive:data.isActive==="on"});destination="/inventario";break;
      case "stock": await adjustStock(ctx,data);destination="/inventario";break;
      case "sale-decision": destination=`/ventas/${await decideSalePayment(ctx,data)}`;break;
      case "sale": {
        const file=form.get("evidence");
        if(file instanceof File && file.size>2*1024*1024)return {error:"El comprobante debe pesar como máximo 2 MB."};
        const evidence=file instanceof File && file.size ? {bytes:new Uint8Array(await file.arrayBuffer()),mimeType:file.type}:undefined;
        destination=`/ventas/${await createSale(ctx,{requestKey:data.requestKey,received:data.received==="on",method:data.method,reference:data.reference,items:JSON.parse(String(data.items))},evidence)}`;break;
      }
      case "qr": await changeQr(ctx,id,z.coerce.number().int().min(0).parse(data.qrVersion),z.enum(["ISSUE","ROTATE","REVOKE"]).parse(data.qrOperation));destination=`/clientes/${id}`;break;
      case "customer": destination=`/clientes/${await saveCustomer(ctx,{...data,id:id||undefined,communicationConsent:data.communicationConsent==="on",allowDuplicate:data.allowDuplicate==="on"})}`;break;
      case "archive": await archiveCustomer(ctx,id,Number(data.version)); break;
      case "plan": await savePlan(ctx,{...data,id:id||undefined,isActive:data.isActive==="on"});destination="/planes";break;
      case "membership": await requestMembership(ctx,data);destination=`/clientes/${String(data.customerId)}`;break;
      case "cancel": await cancelMembership(ctx,id);destination="/membresias";break;
      default:return {error:"Operación desconocida."};
    }
  }catch(error){
    if(error instanceof ZodError)return {error:"Revisa los campos obligatorios, cantidades, confirmación y precios con hasta dos decimales."};
    if(typeof error==="object"&&error!==null&&"code" in error&&error.code==="P2002")return {error:"Ya existe un registro con ese nombre o código."};
    return {error:publicError(error).error};
  }
  for(const path of ["/clientes","/planes","/membresias","/dashboard","/inventario","/ventas","/caja","/reportes","/mensajes","/empleados","/configuracion","/notificaciones","/pagos","/acceso"])revalidatePath(path);
  revalidatePath(destination);
  redirect(destination);
}
