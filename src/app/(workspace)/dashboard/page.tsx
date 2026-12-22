import type { Metadata } from "next";
import { FinancialSummary } from "@/components/financial-summary";
import Link from "next/link";
import { PasskeyNudge } from "@/components/passkey-controls";
import { HomeOverview } from "@/components/home-overview";
import { getHomeOverview } from "@/services/home-overview";
import {
  ScanLine,
  UserPlus,
  ShoppingCart,
  Clock3,
  WalletCards,
  UsersRound,
  Package,
  HeartPulse,
  HandCoins,
  Phone,
  BarChart3,
  Activity,
  CreditCard,
  AlarmClock,
  Receipt,
} from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { getDashboardData, getHomeSnapshot } from "@/services/dashboard";
import { AdminHero, GroupedList, QuickTiles, StaffHero, type Row } from "@/components/home-hero";
import { MetricCard } from "@/components/metric-card";
import { formatDate, formatTime, formatMoney } from "@/lib/format";
import { todayGuatemala } from "@/lib/membership-rules";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HomeTabs } from "@/components/home-tabs";
import { Pill } from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import { SetupGuide } from "@/components/setup-guide";
import { WhatsAppQuickSendButton } from "@/components/whatsapp-quick-send";

export const metadata: Metadata = { title: "Inicio" };

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; from?: string; to?: string; month?: string }>;
}) {
  const session = await requireSession();
  const params = await searchParams;
  const [data, snapshot] = await Promise.all([getDashboardData(session), getHomeSnapshot(session)]);
  const today = todayGuatemala();
  const admin = session.user.role === "ADMIN";
  const overview = admin ? await getHomeOverview(session, params.month) : null;

  return (
    <>
      {params.error === "logout" && (
        <p className="form-error" role="alert">
          No pudimos cerrar tu sesión en la base de datos. Tu sesión sigue abierta; comprueba la conexión e inténtalo de
          nuevo.
        </p>
      )}
      <div className="page-heading dashboard-heading">
        <div>
          <p className="eyebrow muted-eyebrow">
            {formatDate(new Date(), { weekday: "long", day: "numeric", month: "long" })}
          </p>
          <h1>
            {admin ? "Tu negocio" : "Tu turno"}
            <span className="heading-dot">.</span>
          </h1>
          <p>
            Hola, {session.user.name.split(" ")[0]}.{" "}
            {admin ? "Así va tu gimnasio este mes." : "Gestiona la recepción y los pendientes."}
          </p>
        </div>
        <div className="heading-actions">
          <Button asChild variant="outline">
            <Link href="/clientes/nuevo">
              <UserPlus size={16} aria-hidden="true" /> Nuevo cliente
            </Link>
          </Button>
          <Button asChild>
            <Link href="/acceso">
              <ScanLine size={16} aria-hidden="true" /> Registrar entrada
            </Link>
          </Button>
        </div>
      </div>

      <PasskeyNudge />
      <div className="dashboard-flow">
        <HomeTabs
          tabs={[
            {
              id: "resumen",
              label: "Resumen",
              content: (
                <>
                  {admin && <SetupGuide gymId={session.gym.id} />}

                  <div className="home-lead">
                    {admin && overview && (
                      <div className="kpi-row" aria-label="Indicadores">
                        <MetricCard
                          icon={Activity}
                          tone="accent"
                          label="Ingresos del mes"
                          value={<>{formatMoney(overview.income)}</>}
                          className="kpi-desktop"
                        />
                        <MetricCard
                          icon={UsersRound}
                          label="Socios activos"
                          value={snapshot.customers}
                          caption={
                            overview.newCustomers.total
                              ? `+${overview.newCustomers.total} este mes`
                              : "Sin altas este mes"
                          }
                        />
                        <MetricCard
                          icon={AlarmClock}
                          tone="warn"
                          label="Por renovar"
                          value={data.expiring.length}
                          caption="Próximos 7 días"
                        />
                        <MetricCard
                          icon={ScanLine}
                          label="Accesos de hoy"
                          value={snapshot.visitsToday}
                          caption="Entradas registradas"
                        />
                      </div>
                    )}
                    <div className="home-lead-main">
                      {admin && overview ? (
                        <AdminHero data={overview} />
                      ) : (
                        <>
                          <StaffHero visits={snapshot.visitsToday} shiftOpen={!!data.openShift} />
                          <h2 className="home-section-title">Accesos rápidos</h2>
                          <QuickTiles
                            tiles={[
                              { href: "/clientes", label: "Socios", icon: UsersRound },
                              { href: "/ventas", label: "Vender", icon: ShoppingCart },
                              { href: "/clientes/nuevo", label: "Inscribir", icon: UserPlus },
                              { href: "/caja", label: "Caja", icon: WalletCards },
                            ]}
                          />
                        </>
                      )}
                      {admin && (
                        <div className="home-phone-only">
                          <QuickTiles
                            tiles={[
                              { href: "/acceso", label: "Entrada", icon: ScanLine },
                              { href: "/ventas", label: "Vender", icon: ShoppingCart },
                              { href: "/clientes/nuevo", label: "Inscribir", icon: UserPlus },
                              { href: "/caja", label: "Caja", icon: WalletCards },
                            ]}
                          />
                        </div>
                      )}
                    </div>
                    <div className="home-lead-side">
                      <Card className="pending-card">
                        <CardHeader>
                          <div>
                            <CardTitle>{admin ? "Pendientes" : "Pendientes del turno"}</CardTitle>
                          </div>
                          <Link className="store-link" href="/cobranza">
                            Ver todo
                          </Link>
                        </CardHeader>
                        <GroupedList
                          empty="Sin pendientes por ahora."
                          rows={[
                            ...data.expiring.slice(0, 3).map((membership): Row => {
                              const end = membership.endDate.toISOString().slice(0, 10);
                              const days = Math.round(
                                (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000,
                              );
                              const expired = membership.status === "EXPIRED" || days < 0;
                              return {
                                href: `/clientes/${membership.customer.id}`,
                                icon: CreditCard,
                                tone: "sand",
                                title: `${membership.customer.firstName} ${membership.customer.lastName}`,
                                sub: `Renovación · ${membership.planName}`,
                                pill: {
                                  text: expired
                                    ? "Vencido"
                                    : days === 0
                                      ? "Vence hoy"
                                      : `En ${days} ${days === 1 ? "día" : "días"}`,
                                  tone: expired ? "bad" : "warn",
                                },
                              };
                            }),
                            ...(data.pending
                              ? [
                                  {
                                    href: admin ? "/pagos" : "/cobranza",
                                    icon: Receipt,
                                    tone: "sand",
                                    title: "Cobros por aprobar",
                                    sub: "Transferencias pendientes de revisión",
                                    pill: { text: String(data.pending), tone: "warn" },
                                  } satisfies Row,
                                ]
                              : []),
                          ]}
                        />
                      </Card>
                      {admin && snapshot.lowStockTotal === 0 && (
                        <Card className="low-stock-card is-clear">
                          <Link className="clear-row" href="/inventario">
                            <span className="clear-icon" aria-hidden="true">
                              <Package size={18} />
                            </span>
                            <span>
                              <strong>Stock al día</strong>
                              <small>
                                {snapshot.products} {snapshot.products === 1 ? "producto" : "productos"} en catálogo,
                                ninguno bajo el mínimo
                              </small>
                            </span>
                          </Link>
                        </Card>
                      )}
                      {admin && snapshot.lowStockTotal > 0 && (
                        <Card className="low-stock-card">
                          <CardHeader>
                            <div>
                              <CardTitle>Stock bajo</CardTitle>
                              <CardDescription>{snapshot.products} productos en catálogo</CardDescription>
                            </div>
                            {snapshot.lowStockTotal > 0 && (
                              <Pill tone="warn" dot={false}>
                                {snapshot.lowStockTotal} {snapshot.lowStockTotal === 1 ? "alerta" : "alertas"}
                              </Pill>
                            )}
                          </CardHeader>
                          <GroupedList
                            empty="Todo el inventario está por encima del mínimo."
                            rows={snapshot.lowStock.map((product): Row => ({
                              href: "/inventario",
                              icon: Package,
                              tone: "sage",
                              title: product.name,
                              sub: product.category,
                              pill: {
                                text: `${product.available} uds.`,
                                tone: product.available <= 0 ? "bad" : "warn",
                              },
                            }))}
                          />
                          <Link className="store-link card-foot-link" href="/inventario">
                            Ver inventario →
                          </Link>
                        </Card>
                      )}
                    </div>
                    {admin && (
                      <div className="home-lead-manage">
                        <h2 className="home-section-title">Gestión del negocio</h2>
                        <GroupedList
                          empty=""
                          rows={[
                            {
                              href: "/clientes",
                              icon: UsersRound,
                              title: "Socios",
                              sub: `${snapshot.customers} en el directorio`,
                            },
                            {
                              href: "/inventario",
                              icon: Package,
                              tone: "sand",
                              title: "Productos",
                              sub: `${snapshot.products} en catálogo`,
                              pill: snapshot.lowStockTotal
                                ? { text: `${snapshot.lowStockTotal} con stock bajo`, tone: "warn" }
                                : undefined,
                            },
                            {
                              href: "/planes",
                              icon: CreditCard,
                              title: "Membresías",
                              sub: `${snapshot.plans} planes disponibles`,
                            },
                            { href: "/cobranza", icon: HandCoins, title: "Cobranza", sub: "Vencidos y avisos" },
                            { href: "/reportes", icon: BarChart3, title: "Reportes", sub: "Ingresos y asistencia" },
                          ]}
                        />
                      </div>
                    )}
                  </div>
                </>
              ),
            },
            ...(overview
              ? [
                  {
                    id: "mes",
                    label: "Mes",
                    content: <HomeOverview key={overview.month} data={overview} />,
                  },
                ]
              : []),
            {
              id: "seguimiento",
              label: "Seguimiento",
              badge: data.expiring.length + data.attendanceRisk.length,
              content: (
                <>
                  <Card className="expiring-card">
                    <CardHeader>
                      <div>
                        <CardTitle>Vencen en 7 días</CardTitle>
                        <CardDescription>Vencidos y por vencer que requieren seguimiento</CardDescription>
                      </div>
                      <Pill tone={data.expiring.length ? "warn" : "ok"} dot={false}>
                        {data.expiring.length}
                      </Pill>
                    </CardHeader>
                    {data.expiring.length ? (
                      <div className="table-scroll">
                        <table className="data-table expiring-table stack-table">
                          <thead>
                            <tr>
                              <th scope="col">Nombre</th>
                              <th scope="col">Vence</th>
                              <th scope="col" title="Precio del contrato que vence">
                                Monto
                              </th>
                              <th scope="col">WhatsApp</th>
                              <th scope="col" className="cell-end">
                                Acciones
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {data.expiring.map((membership) => {
                              const fullName = `${membership.customer.firstName} ${membership.customer.lastName}`;
                              const end = membership.endDate.toISOString().slice(0, 10);
                              const expired = membership.status === "EXPIRED" || end < today;
                              const days = Math.round(
                                (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000,
                              );
                              return (
                                <tr key={membership.id}>
                                  <td>
                                    <span className="expiring-person">
                                      <strong>{fullName}</strong>
                                      <small>
                                        {membership.planName}
                                        {membership.customer.phone ? ` · ${membership.customer.phone}` : ""}
                                      </small>
                                    </span>
                                  </td>
                                  <td data-label="Vencimiento">
                                    <span className={`expiring-when${expired ? " is-expired" : ""}`}>
                                      {expired
                                        ? "Vencido"
                                        : days === 0
                                          ? "Vence hoy"
                                          : `Vence en ${days} ${days === 1 ? "día" : "días"}`}
                                    </span>
                                  </td>
                                  <td className="money" data-label="Precio del contrato">
                                    {formatMoney(membership.appliedPrice)}
                                  </td>
                                  <td data-label="Contacto">
                                    {membership.customer.whatsapp &&
                                    membership.customer.communicationConsent &&
                                    membership.customer.isActive ? (
                                      <WhatsAppQuickSendButton
                                        className="whatsapp-mini wa-solid"
                                        label=""
                                        gym={session.gym.name}
                                        today={today}
                                        target={{
                                          id: membership.customer.id,
                                          name: fullName,
                                          whatsapp: membership.customer.whatsapp,
                                          endDate: end,
                                          template: "renewal",
                                        }}
                                      />
                                    ) : membership.customer.phone ? (
                                      <a
                                        className="call-mini"
                                        href={`tel:${membership.customer.phone.replace(/[^\d+]/g, "")}`}
                                        aria-label={`Llamar a ${fullName}`}
                                      >
                                        <Phone size={16} aria-hidden="true" />
                                      </a>
                                    ) : (
                                      <span className="muted-icon">—</span>
                                    )}
                                  </td>
                                  <td className="cell-end">
                                    <Link className="collect-mini" href={`/clientes/${membership.customer.id}`}>
                                      Registrar pago
                                    </Link>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="empty-activity">
                        <Clock3 size={24} />
                        <strong>Sin vencimientos cercanos</strong>
                      </div>
                    )}
                  </Card>

                  <div className="reference-top-grid">
                    <Card className="cash-today-card">
                      <CardHeader>
                        <div>
                          <CardTitle>Caja y turno de hoy</CardTitle>
                          <CardDescription>
                            {data.openShift ? `Caja abierta por ${data.openShift.owner}` : "No tienes un turno abierto"}
                          </CardDescription>
                        </div>
                        <Button asChild variant={data.openShift ? "outline" : "default"} size="sm">
                          <Link href="/caja">{data.openShift ? "Cerrar caja / turno" : "Abrir caja"}</Link>
                        </Button>
                      </CardHeader>
                      {data.openShift ? (
                        <div className="cash-today-body">
                          <div className="cash-income">
                            <span>Ingresos del turno</span>
                            <strong>{formatMoney(data.openShift.income)}</strong>
                          </div>
                          <div className="cash-breakdown">
                            <p>
                              <span>Efectivo</span>
                              <strong>{formatMoney(data.openShift.cash)}</strong>
                            </p>
                            <p>
                              <span>Gastos / retiros</span>
                              <strong>{formatMoney(data.openShift.expenses)}</strong>
                            </p>
                          </div>
                          <p className="cash-pending">
                            <WalletCards size={15} /> Transferencias pendientes: Q 0.00 <small>({data.pending})</small>
                          </p>
                        </div>
                      ) : (
                        <div className="cash-empty">
                          <WalletCards size={26} />
                          <p>Abre tu turno para registrar cobros y movimientos de efectivo.</p>
                        </div>
                      )}
                    </Card>

                    <Card className="attendance-risk-card">
                      <CardHeader>
                        <div>
                          <CardTitle>
                            <HeartPulse size={18} /> Seguimiento de asistencia
                          </CardTitle>
                          <CardDescription>
                            Socios activos sin visitas en los últimos {data.attendanceRiskDays} días
                          </CardDescription>
                        </div>
                        <Pill tone={data.attendanceRisk.length ? "warn" : "ok"} dot={false}>
                          {data.attendanceRisk.length}
                        </Pill>
                      </CardHeader>
                      {data.attendanceRisk.length ? (
                        <div className="attendance-risk-list">
                          {data.attendanceRisk.map((customer) => {
                            const name = `${customer.firstName} ${customer.lastName}`;
                            return (
                              <div className="attendance-risk-row" key={customer.id}>
                                <span className="expiring-marker expired" />
                                <span className="expiring-person">
                                  <strong>{name}</strong>
                                  <small>
                                    Última visita {formatDate(customer.lastVisitedAt)} · {customer.code}
                                  </small>
                                </span>
                                <Link className="collect-mini" href={`/clientes/${customer.id}`}>
                                  {customer.communicationConsent && customer.whatsapp ? "Motivar" : "Ver perfil"}
                                </Link>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="empty-activity">
                          <HeartPulse size={24} />
                          <strong>Sin socios que requieran seguimiento</strong>
                        </div>
                      )}
                    </Card>
                  </div>
                </>
              ),
            },
            {
              id: "actividad",
              label: "Actividad",
              content: (
                <>
                  <div className="reference-bottom-grid">
                    <Card className="live-access-card">
                      <CardHeader>
                        <div>
                          <CardTitle>
                            <Clock3 size={18} /> Últimos accesos / Check-in en vivo
                          </CardTitle>
                          <CardDescription>Accesos registrados recientemente</CardDescription>
                        </div>
                        <Pill dot={false}>Últimos 7 días</Pill>
                      </CardHeader>
                      {data.attendance.length ? (
                        <div className="live-access-list">
                          {data.attendance.slice(0, 5).map((attendance) => (
                            <div className="live-access-row" key={attendance.id}>
                              <span className="live-avatar">
                                {attendance.customer.firstName.slice(0, 1)}
                                {attendance.customer.lastName.slice(0, 1)}
                              </span>
                              <span className="live-person">
                                <strong>
                                  {attendance.customer.firstName} {attendance.customer.lastName}
                                </strong>
                                <small>
                                  Registró {attendance.actor.name} · {formatTime(attendance.createdAt)}
                                </small>
                              </span>
                              <Pill tone={attendance.isException ? "warn" : "ok"}>
                                {attendance.isException ? "Excepción" : "Activo"}
                              </Pill>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="empty-activity">
                          <UsersRound size={24} />
                          <strong>No hay accesos registrados</strong>
                        </div>
                      )}
                    </Card>

                    <Card className="store-card">
                      <CardHeader>
                        <div>
                          <CardTitle>
                            <Package size={18} /> Tienda y cafetería
                          </CardTitle>
                          <CardDescription>Productos disponibles</CardDescription>
                        </div>
                        <Link className="store-link" href="/ventas">
                          Abrir tienda
                        </Link>
                      </CardHeader>
                      {data.products.length ? (
                        <div className="store-list">
                          {data.products.slice(0, 5).map((product) => (
                            <div className="store-row" key={product.id}>
                              <span className="store-product-icon">
                                <Package size={17} />
                              </span>
                              <span className="store-person">
                                <strong>{product.name}</strong>
                                <small>
                                  {product.category} · Stock {product.stock - product.reservedStock}
                                </small>
                              </span>
                              <span className="store-sale">
                                <strong>{formatMoney(product.price)}</strong>
                                <Link href="/ventas">Venta en 1 clic</Link>
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="empty-activity">
                          <Package size={24} />
                          <strong>No hay productos disponibles</strong>
                          <Link className="record-link" href="/inventario">
                            Abrir inventario
                          </Link>
                        </div>
                      )}
                    </Card>
                  </div>
                </>
              ),
            },
            ...(admin
              ? [
                  {
                    id: "finanzas",
                    label: "Finanzas",
                    content: (
                      <FinancialSummary
                        ctx={session}
                        from={params.from ?? `${today.slice(0, 7)}-01`}
                        to={params.to ?? today}
                        action="/dashboard"
                      />
                    ),
                  },
                ]
              : []),
          ]}
        />
      </div>
    </>
  );
}
