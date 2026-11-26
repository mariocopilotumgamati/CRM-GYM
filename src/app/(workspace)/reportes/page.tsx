import { requireRole } from "@/lib/auth/session";
import { getCommercialReport } from "@/services/reports";
import { todayGuatemala } from "@/lib/membership-rules";
import { AppError } from "@/lib/errors";
export default async function Reports({searchParams}:{searchParams:Promise<{from?:string;to?:string}>}) {
 const ctx=await requireRole(["ADMIN"]);const params=await searchParams;const today=todayGuatemala();const from=params.from??today.slice(0,7)+"-01",to=params.to??today;
 let data;try{data=await getCommercialReport(ctx,from,to);}catch(e){if(e instanceof AppError)return <p role="alert">{e.message}</p>;throw e;}
 const max=Math.max(1,...data.daily.map(d=>Number(d.amount)));
 return <><div className="page-heading"><div><h1>Reportes comerciales</h1><p>GTQ · Días de Guatemala · Membresías por fecha de confirmación y productos por fecha de cobro.</p></div></div><form className="record-form"><label>Desde<input className="input" type="date" name="from" defaultValue={from} required/></label><label>Hasta<input className="input" type="date" name="to" defaultValue={to} required/></label><button className="record-link">Aplicar fechas</button></form>
 <section className="card record-card"><h2>Ingresos confirmados: Q {data.total}</h2><p>Efectivo Q {data.cash} · Transferencias Q {data.transfer}</p><p>Efectivo sin turno: Q {data.unassigned} · Visitas: {data.visits} · Nuevos clientes: {data.customers}</p><p>Estado actual: {data.active} membresías activas · {data.expired} vencidas · {data.pending} transferencias pendientes (excluidas de ingresos).</p><a className="record-link" href={`/api/reports?${new URLSearchParams({from,to})}`}>Descargar detalle CSV</a></section>
 <section className="card record-card"><h2>Ingresos por día</h2>{data.daily.map(d=><div key={d.day}><p>{d.day} · Q {d.amount}</p><meter aria-label={`Ingresos ${d.day}`} min={0} max={max} value={Number(d.amount)} style={{width:"100%"}}/></div>)}{!data.daily.length&&<p>No hay ingresos confirmados en este período.</p>}</section>
 <section className="card record-card"><h2>Cobros por empleado</h2>{data.employees.map((e,i)=><p key={i}>{e.name} · {e.count} cobros · Q {e.amount}</p>)}{!data.employees.length&&<p>Sin cobros.</p>}</section>
 <section className="card record-card"><h2>10 productos más vendidos</h2>{data.products.map((p,i)=><p key={i}>{p.name} · {p.quantity} unidades</p>)}{!data.products.length&&<p>Sin ventas de productos.</p>}</section></>;
}
