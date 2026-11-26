import Link from "next/link";
import type { AuthContext } from "@/lib/auth/types";
import { getCommercialReport } from "@/services/reports";
import { todayGuatemala } from "@/lib/membership-rules";
export async function CommercialSummary({ctx}:{ctx:AuthContext}) {
 const today=todayGuatemala();const data=await getCommercialReport(ctx,today.slice(0,7)+"-01",today);
 const day=data.daily.find(d=>d.day===today)?.amount??"0.00";
 return <section className="card record-card"><h2>{ctx.user.role==="ADMIN"?"Actividad comercial":"Mis cobros y actividad"}</h2><p>Ingresos confirmados hoy: <strong>Q {day}</strong> · Mes: <strong>Q {data.total}</strong></p><p>Mes: efectivo Q {data.cash} · Transferencias Q {data.transfer} · Visitas registradas: {data.visits}</p><p>Membresías del gimnasio: {data.active} activas · {data.expired} vencidas · Transferencias pendientes {ctx.user.role==="STAFF"?"propias":"del gimnasio"}: {data.pending}</p>{data.customers!==null&&<p>Nuevos clientes del mes: {data.customers}</p>}<p>Mes: efectivo sin turno asignado: Q {data.unassigned}</p><Link href="/caja" className="record-link">Abrir o revisar mi caja</Link>{ctx.user.role==="ADMIN"&&<> · <Link href="/reportes" className="record-link">Ver reportes</Link></>}<details><summary>Hasta 20 membresías que vencen en los próximos 7 días</summary>{data.upcoming.map(m=><p key={m.id}><Link className="record-link" href={`/clientes/${m.customer.id}`}>{m.customer.firstName} {m.customer.lastName}</Link> · {m.endDate.toISOString().slice(0,10)}</p>)}{!data.upcoming.length&&<p>No hay vencimientos próximos.</p>}</details></section>;
}
