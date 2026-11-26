import Link from "next/link";
import { requireSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { Button } from "@/components/ui/button";
export default async function CustomersPage({searchParams}:{searchParams:Promise<{q?:string;status?:string}>}){
 const ctx=await requireSession();const params=await searchParams;const q=(params.q??"").trim().slice(0,100);
 const rows=await getDb().customer.findMany({where:{gymId:ctx.gym.id,isActive:params.status!=="archived",...(q?{OR:["firstName","lastName","phone","code"].map(key=>({[key]:{contains:q,mode:"insensitive" as const}}))}:{})},orderBy:{createdAt:"desc"},take:100});
 return <><div className="page-heading"><div><h1>Clientes</h1><p>Directorio de tu gimnasio</p></div><Button asChild><Link href="/clientes/nuevo">Registrar cliente</Link></Button></div>
 <form className="record-search"><input className="input" name="q" defaultValue={q} placeholder="Nombre, apellido, teléfono o código" aria-label="Buscar clientes"/><select className="input" name="status" defaultValue={params.status??"active"} aria-label="Estado"><option value="active">Activos</option><option value="archived">Archivados</option></select><Button>Buscar</Button></form>
 <div className="card table-scroll"><table className="data-table"><thead><tr><th>Código</th><th>Cliente</th><th>Teléfono</th><th>Perfil</th></tr></thead><tbody>{rows.map(c=><tr key={c.id}><td>{c.code}</td><td>{c.firstName} {c.lastName}</td><td>{c.phone}</td><td><Link className="record-link" href={`/clientes/${c.id}`}>Ver perfil</Link></td></tr>)}</tbody></table>{!rows.length&&<p className="record-empty">No se encontraron clientes. Registra uno o cambia la búsqueda.</p>}</div><p className="record-help">Se muestran hasta 100 resultados. Usa la búsqueda para acotar el directorio.</p></>;
}
