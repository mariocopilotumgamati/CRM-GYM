import { requireApiSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { publicError,AppError } from "@/lib/errors";
export const dynamic="force-dynamic";
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
 const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; sandbox"};
 try{const ctx=await requireApiSession();const {id}=await params;const evidence=await getDb().paymentEvidence.findFirst({where:{paymentId:id,gymId:ctx.gym.id,payment:ctx.user.role==="ADMIN"?{}:{recordedById:ctx.user.id}}});if(!evidence)throw new AppError("NOT_FOUND","Comprobante no disponible.",404);
 return new Response(new Uint8Array(evidence.bytes),{headers:{...headers,"Content-Type":"application/octet-stream","Content-Disposition":`attachment; filename="comprobante.${evidence.mimeType==="image/png"?"png":"jpg"}"`}});
 }catch(error){const safe=publicError(error);return Response.json({error:safe.error},{status:safe.status,headers});}
}
