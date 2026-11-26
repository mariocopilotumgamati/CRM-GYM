import { CommercialSummary } from "@/components/commercial-summary";
import type { Metadata } from "next";
import Link from "next/link";
import { Activity, CalendarDays, Check, CircleCheck, Clock3, CreditCard, Dumbbell, Fingerprint, Monitor, Settings2, ShieldCheck, UsersRound } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { getDashboardData } from "@/services/dashboard";
import { activityLabel, formatDate, formatTime } from "@/lib/format";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActivityChart } from "@/components/activity-chart";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const session = await requireSession();
  const params = await searchParams;
  const data = await getDashboardData(session);
  const isAdmin = session.user.role === "ADMIN";
  const eventCount = data.weeklyActivity.reduce((total, day) => total + day.count, 0);

  return <>
    {params.error === "logout" && <p className="form-error" role="alert">No pudimos cerrar tu sesión en la base de datos. Tu sesión sigue abierta; comprueba la conexión e inténtalo de nuevo.</p>}
    <div className="page-heading"><div><p className="eyebrow muted-eyebrow">TU ESPACIO DE TRABAJO</p><h1>Vista general<span className="heading-dot">.</span></h1><p>Hola, {session.user.name.split(" ")[0]}. Qué bueno tenerte de vuelta.</p></div><div className="date-label"><CalendarDays size={17} /><span>{formatDate(new Date(), { day: "numeric", month: "long", year: "numeric" })}</span></div></div>
    <CommercialSummary ctx={session}/>
    <div className={`stats-grid ${!isAdmin ? "stats-grid-staff" : ""}`}>
      {isAdmin && <Card className="stat-card"><div className="stat-top"><span>Usuarios del equipo</span><span className="stat-icon"><UsersRound size={20} /></span></div><div className="stat-value">{data.usersCount.toLocaleString("es-GT")}</div><p><span className="subtle-dot" /> Cuentas de este gimnasio</p></Card>}
      {isAdmin && <Card className="stat-card"><div className="stat-top"><span>Usuarios habilitados</span><span className="stat-icon stat-icon-green"><ShieldCheck size={20} /></span></div><div className="stat-value">{data.activeUsersCount.toLocaleString("es-GT")}</div><p><Check size={14} /> Con permiso para ingresar</p></Card>}
      <Card className="stat-card"><div className="stat-top"><span>{isAdmin ? "Sesiones vigentes" : "Mis sesiones vigentes"}</span><span className="stat-icon stat-icon-blue"><Monitor size={20} /></span></div><div className="stat-value">{data.activeSessionsCount.toLocaleString("es-GT")}</div><p><Clock3 size={14} /> Accesos sin vencer ni revocar</p></Card>
      <Card className="stat-card"><div className="stat-top"><span>{isAdmin ? "Actividad del equipo" : "Mi actividad"}</span><span className="stat-icon stat-icon-red"><Activity size={20} /></span></div><div className="stat-value">{eventCount.toLocaleString("es-GT")}</div><p><span className="subtle-dot" /> Eventos en los últimos 7 días</p></Card>
    </div>
    <div className="dashboard-middle">
      <Card className="activity-card"><CardHeader><div><CardTitle>{isAdmin ? "Actividad del equipo" : "Mi actividad de acceso"}</CardTitle><CardDescription>Accesos al sistema y actividad del equipo</CardDescription></div><Badge>Últimos 7 días</Badge></CardHeader><ActivityChart data={data.weeklyActivity} /><div className="chart-legend"><span /><span>Eventos registrados</span><small>Hora de Guatemala</small></div></Card>
      <Card className="welcome-card"><div className="welcome-icon"><Dumbbell size={27} /></div><Badge tone="accent">TU GIMNASIO, CONECTADO</Badge><h2>Una buena base.<br />Un gran comienzo.</h2><p>Tu equipo ya tiene un espacio seguro. Ya puedes registrar clientes y solicitar membresías. Registra cobros y revisa transferencias desde Pagos.</p><div className="welcome-checks"><span><CircleCheck size={16} /> Acceso individual para tu equipo</span><span><CircleCheck size={16} /> Permisos según cada rol</span><span><CircleCheck size={16} /> Historial de actividad</span></div>{isAdmin ? <Button asChild variant="outline" className="welcome-button"><Link href="/configuracion"><Settings2 size={16} /> Consultar configuración</Link></Button> : <div className="staff-note"><ShieldCheck size={17} /><span>Acceso de recepción habilitado</span></div>}</Card>
    </div>
    <div className="dashboard-bottom">
      <Card className="recent-card"><CardHeader><div><CardTitle>Actividad reciente</CardTitle><CardDescription>{isAdmin ? "Los últimos movimientos de tu equipo" : "El historial reciente de tu cuenta"}</CardDescription></div><span className="section-icon"><Clock3 size={19} /></span></CardHeader>
        {data.recentActivity.length ? <div className="table-scroll"><table className="data-table activity-table"><thead><tr><th>ACTIVIDAD</th><th>USUARIO</th><th>FECHA Y HORA</th></tr></thead><tbody>{data.recentActivity.map((entry) => <tr key={entry.id}><td><span className="activity-name"><span className="event-icon"><Fingerprint size={16} /></span>{activityLabel(entry.action)}</span></td><td>{entry.actorName}</td><td><span className="table-date">{formatDate(entry.createdAt)}<small>{formatTime(entry.createdAt)}</small></span></td></tr>)}</tbody></table></div> : <div className="empty-activity"><Clock3 size={26} /><strong>El historial empieza contigo</strong><p>Los eventos de acceso aparecerán aquí cuando se registren.</p></div>}
        <div className="table-footer"><ShieldCheck size={14} /><span>{isAdmin ? "Solo se muestran registros de este gimnasio." : "Solo se muestra la actividad de tu cuenta."}</span></div>
      </Card>
      <Card className="operations-card"><CardHeader><div><CardTitle>Resumen de operación</CardTitle><CardDescription>El siguiente paso de tu gimnasio</CardDescription></div></CardHeader><div className="operations-empty-icon"><CreditCard size={28} /></div><h3>Aquí verás tu crecimiento</h3><p>Clientes, solicitudes y visitas ya están disponibles. Consulta los pagos confirmados en el módulo Pagos.</p><div className="future-row"><span>Pagos y aprobaciones</span><Badge>Disponible</Badge></div><div className="future-row"><span>Clientes y membresías</span><Badge>Disponible</Badge></div><div className="future-row"><span>Control de acceso</span><Badge>Disponible</Badge></div></Card>
    </div>
  </>;
}
