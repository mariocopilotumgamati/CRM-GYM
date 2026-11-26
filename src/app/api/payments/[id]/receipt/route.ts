import { requireApiSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { publicError,AppError } from "@/lib/errors";
export const dynamic="force-dynamic";
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
 const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
 try{const ctx=await requireApiSession();const {id}=await params;const p=await getDb().payment.findFirst({where:{id,gymId:ctx.gym.id,status:"CONFIRMED",...(ctx.user.role==="STAFF"?{recordedById:ctx.user.id}:{})},include:{membership:{include:{customer:true}}}});if(!p)throw new AppError("NOT_FOUND","Recibo confirmado no disponible.",404);
 const receipt=[ctx.gym.name,"RECIBO INTERNO - NO ES FACTURA FISCAL FEL",`No. ${p.id}`,`Cliente: ${p.membership.customer.firstName} ${p.membership.customer.lastName}`,`Plan: ${p.membership.planName}`,`Importe confirmado: GTQ ${p.amount.toFixed(2)}`,`Metodo: ${p.method==="CASH"?"Efectivo":"Transferencia"}`,`Confirmado: ${p.decidedAt?.toLocaleString("es-GT",{timeZone:"America/Guatemala"})}`].join("\r\n");
 return new Response(receipt,{headers:{...headers,"Content-Type":"text/plain; charset=utf-8","Content-Disposition":`attachment; filename="recibo-${p.id}.txt"`}});
 }catch(error){const safe=publicError(error);return Response.json({error:safe.error},{status:safe.status,headers});}
}
