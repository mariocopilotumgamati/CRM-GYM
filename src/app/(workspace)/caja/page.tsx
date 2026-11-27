import { CashClosingHistory } from "@/components/cash-closing-history";
import { randomUUID } from "node:crypto";
import { requireSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { cashTotals, expectedCash } from "@/services/cash";
import { RecordForm } from "@/components/record-form";
export default async function Cash() {
  const ctx = await requireSession();
  const { shift, totals, movements, refunds, history } = await getDb().$transaction(async tx => {
    const shift = await tx.cashShift.findFirst({ where: { gymId:ctx.gym.id,actorId:ctx.user.id,closedAt:null } });
    const movements = shift ? await tx.cashMovement.findMany({ where: { gymId:ctx.gym.id, cashShiftId:shift.id }, include: { actor: { select: { name: true } } }, orderBy: { createdAt: "desc" } }) : [];
    const refunds = shift ? await tx.compensation.findMany({where:{gymId:ctx.gym.id,cashShiftId:shift.id},select:{id:true,amount:true,reason:true,paymentId:true,salePayment:{select:{saleId:true}}},orderBy:{createdAt:"desc"}}):[];
    return { shift, refunds, totals:shift ? await cashTotals(tx,ctx.gym.id,shift.id) : null, movements, history:await tx.cashShift.findMany({where:{gymId:ctx.gym.id,...(ctx.user.role==="STAFF"?{actorId:ctx.user.id}:{})},include:{actor:{select:{name:true}},closingCorrections:{include:{actor:{select:{name:true}}},orderBy:{revision:"asc"}}},orderBy:{openedAt:"desc"},take:50}) };
  },{isolationLevel:"RepeatableRead"});
  const expected = shift && totals ? expectedCash(shift.opening, totals) : null;
  return <><div className="page-heading"><div><h1>Caja</h1><p>Un turno por empleado. Cada empleado abre y cierra su propio turno.</p></div></div>
    <section className="card record-card"><h2>{shift?"Mi turno abierto":"Abrir mi turno"}</h2>{shift&&totals?<><p>Fondo inicial: Q {shift.opening.toFixed(2)}</p><p>Membresías en efectivo: Q {totals.memberships.toFixed(2)} · Productos: Q {totals.sales.toFixed(2)} · {totals.count} cobros</p>{!totals.incomes.isZero()&&<p>Entradas extra: Q {totals.incomes.toFixed(2)}</p>}{!totals.expenses.isZero()&&<p>Salidas extra: Q {totals.expenses.toFixed(2)}</p>}<p>Reintegros: Q {totals.refunds.toFixed(2)} ({totals.refundCount} compensaciones)</p><h3>Efectivo esperado: Q {expected!.toFixed(2)}</h3><RecordForm operation="cash-close" hidden={{id:shift.id}} fields={[{name:"counted",label:"Efectivo contado Q",required:true},{name:"note",label:"Observación (obligatoria si hay diferencia)",type:"textarea",maxLength:500}]} submit="Cerrar turno"/></>:<><p className="record-help">Abre antes de cobrar. Los cobros anteriores o realizados sin turno no se incorporan retroactivamente. Las transferencias no forman parte del efectivo.</p><RecordForm operation="cash-open" hidden={{requestKey:randomUUID()}} fields={[{name:"opening",label:"Fondo inicial Q",required:true,value:"0.00"}]} submit="Abrir turno"/></>}</section>
    {shift&&ctx.user.role==="ADMIN"&&<section className="card record-card"><h2>Registrar entrada / salida extra</h2><p className="record-help">Solo ADMIN. Se suma o resta del efectivo esperado al cierre.</p><RecordForm operation="cash-movement" hidden={{cashShiftId:shift.id,requestKey:randomUUID()}} fields={[{name:"type",label:"Tipo",type:"select",options:[{value:"INCOME",label:"Entrada (ingreso)"},{value:"EXPENSE",label:"Salida (egreso)"}],required:true},{name:"amount",label:"Monto Q",required:true},{name:"reason",label:"Motivo (mín. 10 caracteres)",type:"textarea",maxLength:500,required:true}]} submit="Registrar movimiento"/></section>}
    {shift&&movements.length>0&&<section className="card record-card"><h2>Movimientos extra del turno</h2><table className="record-table"><thead><tr><th>Tipo</th><th>Monto</th><th>Motivo</th><th>Responsable</th><th>Fecha</th></tr></thead><tbody>{movements.map(m=><tr key={m.id}><td>{m.type==="INCOME"?"Entrada":"Salida"}</td><td>Q {m.amount.toFixed(2)}</td><td>{m.reason}</td><td>{m.actor.name}</td><td>{m.createdAt.toLocaleString("es-GT",{timeZone:"America/Guatemala"})}</td></tr>)}</tbody></table></section>}
    {refunds.length>0&&<section className="card record-card"><h2>Reintegros del turno</h2>{refunds.map(c=><p key={c.id}><a className="record-link" href={c.paymentId?`/pagos/${c.paymentId}`:`/ventas/${c.salePayment!.saleId}`}>{c.id}</a> - Q {c.amount.toFixed(2)} - {c.reason}</p>)}</section>}
    <CashClosingHistory shifts={history} admin={ctx.user.role==="ADMIN"}/>
  </>;
}
