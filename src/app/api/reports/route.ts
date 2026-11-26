import { requireApiSession } from "@/lib/auth/session";
import { getCommercialReport } from "@/services/reports";
import { AppError,publicError } from "@/lib/errors";
import { todayGuatemala } from "@/lib/membership-rules";
export const dynamic="force-dynamic";
function cell(value:string){const safe=/^[\s]*[=+@-]/.test(value)?`'${value}`:value;return `"${safe.replaceAll('"','""')}"`;}
export async function GET(request:Request){
 const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
 try{const ctx=await requireApiSession();if(ctx.user.role!=="ADMIN")throw new AppError("FORBIDDEN","Solo ADMIN puede exportar reportes.",403);
 const q=new URL(request.url).searchParams;const data=await getCommercialReport(ctx,q.get("from")??todayGuatemala(),q.get("to")??todayGuatemala());
 const rows=[["ID","Fecha Guatemala","Concepto","Empleado","Método","Importe GTQ","Turno"],...data.rows.map(r=>[r.id,r.at.toLocaleString("es-GT",{timeZone:"America/Guatemala"}),r.source,r.employee.name,r.method,r.amount,r.shift??"Sin turno"] )];
 return new Response("\uFEFF"+rows.map(r=>r.map(cell).join(",")).join("\r\n"),{headers:{...headers,"Content-Type":"text/csv; charset=utf-8","Content-Disposition":"attachment; filename=ingresos.csv"}});
 }catch(e){const safe=publicError(e);return Response.json({error:safe.error},{status:safe.status,headers});}
}
