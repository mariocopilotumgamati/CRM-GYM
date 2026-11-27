import { requireApiSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { publicError,AppError } from "@/lib/errors";
export const dynamic="force-dynamic";
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
 const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; sandbox"};
 try{const ctx=await requireApiSession();const {id}=await params;const evidence=await getDb().salePayment.findFirst({where:{saleId:id,gymId:ctx.gym.id,sale:ctx.user.role==="ADMIN"?{}:{actorId:ctx.user.id}}});if(!evidence?.evidenceBytes)throw new AppError("NOT_FOUND","Comprobante no disponible.",404);
 return new Response(new Uint8Array(evidence.evidenceBytes),{headers:{...headers,"Content-Type":"application/octet-stream","Content-Disposition":`attachment; filename="comprobante.${evidence.evidenceMimeType==="image/png"?"png":"jpg"}"`}});
 }catch(error){const safe=publicError(error);return Response.json({error:safe.error},{status:safe.status,headers});}
}
