import Link from "next/link";
import { ExportButton } from "@/components/export-button";
import { FileSpreadsheet } from "lucide-react";
import { ActionMenu } from "@/components/ui/action-menu";
import { requireSession } from "@/lib/auth/session";
import { todayGuatemala } from "@/lib/membership-rules";
import { CustomerDirectory, type DirectoryRow } from "@/components/customer-directory";
import { CustomerDrawer } from "@/components/customer-drawer";
import { DIRECTORY_PAGE_SIZE, parseDirectoryParams } from "@/services/customer-directory";
import { getCustomerDirectoryPage } from "@/services/customers";

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; filter?: string; view?: string; page?: string }>;
}) {
  const ctx = await requireSession();
  const params = await searchParams;
  const { q, archived, filter, view, page } = parseDirectoryParams(params);
  const today = todayGuatemala();
  const { options, counts, customers } = await getCustomerDirectoryPage(ctx, { q, archived, filter, page, today });
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const daysBetween = (end: string) =>
    Math.round((new Date(`${end}T00:00:00Z`).getTime() - new Date(`${today}T00:00:00Z`).getTime()) / 86400000);
  const localDay = (instant: Date) => new Date(instant.getTime() - 6 * 3600000).toISOString().slice(0, 10);
  const riskDay = new Date(new Date(`${today}T00:00:00Z`).getTime() - 14 * 86400000).toISOString().slice(0, 10);
  const rows: DirectoryRow[] = customers.map((c) => {
    const live = c.memberships.find(
      (m) => m.status === "ACTIVE" && iso(m.startDate) <= today && iso(m.endDate) >= today,
    );
    const pending = c.memberships.find((m) => m.status === "PENDING" && iso(m.endDate) >= today);
    const frozen = c.memberships.find((m) => m.status === "FROZEN");
    const left = live ? daysBetween(iso(live.endDate)) : null;
    const state: Pick<DirectoryRow, "stateKey" | "stateLabel" | "tone"> = live
      ? {
          stateKey: left! <= 7 ? "expiring" : "active",
          stateLabel: `Vigente hasta ${iso(live.endDate)}`,
          tone: left! <= 7 ? "warn" : "ok",
        }
      : pending
        ? { stateKey: "pending", stateLabel: "Pendiente de pago", tone: "warn" }
        : frozen
          ? { stateKey: "frozen", stateLabel: "Congelada", tone: "warn" }
          : c.memberships.length
            ? { stateKey: "expired", stateLabel: "Sin vigencia", tone: "off" }
            : { stateKey: "none", stateLabel: "Sin membresía", tone: "off" };
    const current = live ?? pending ?? frozen ?? c.memberships[0];
    return {
      id: c.id,
      code: c.code,
      name: `${c.firstName} ${c.lastName}`,
      initials: `${c.firstName[0] ?? ""}${c.lastName[0] ?? ""}`.toUpperCase(),
      phone: c.phone,
      whatsapp: c.whatsapp,
      emergencyName: c.emergencyContactName,
      emergencyPhone: c.emergencyContactPhone,
      consent: c.communicationConsent,
      active: c.isActive,
      ...state,
      endDate: current ? iso(current.endDate) : null,
      daysLeft: live ? left : null,
      plan: current?.planName ?? null,
      createdAt: c.createdAt.toISOString(),
      version: c.version,
      membershipId: current?.id ?? null,
      priceCents: current ? Math.round(Number(current.appliedPrice) * 100) : 0,
      createdToday: localDay(c.createdAt) === today,
      noVisit: !!live && (!c.attendance[0] || localDay(c.attendance[0].createdAt) < riskDay),
      history: c.memberships
        .slice(0, 3)
        .map((m) => ({ plan: m.planName, start: iso(m.startDate), end: iso(m.endDate), status: m.status })),
      visits: c.attendance.map((a) => a.createdAt.toISOString()),
    };
  });

  const adminTools = ctx.user.role === "ADMIN" && (
    <>
      <ExportButton
        kind="customers"
        query={`?${new URLSearchParams({ status: archived ? "archived" : "active", ...(q ? { q } : {}) })}`}
      />
      <Link className="button button-outline button-default" href="/clientes/importar">
        <FileSpreadsheet size={16} strokeWidth={1.75} aria-hidden="true" /> Importar
      </Link>
    </>
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Socios</h1>
          <p>Directorio de socios</p>
        </div>
        <div className="page-actions">
          {adminTools && <div className="actions-wide">{adminTools}</div>}
          {adminTools && <ActionMenu>{adminTools}</ActionMenu>}
          <CustomerDrawer {...options} startDate={today} />
        </div>
      </div>
      <CustomerDirectory
        rows={rows}
        query={q}
        archived={archived}
        filter={filter}
        view={view}
        counts={counts}
        page={page}
        pageSize={DIRECTORY_PAGE_SIZE}
        gym={ctx.gym.name}
        today={today}
        admin={ctx.user.role === "ADMIN"}
      />
    </>
  );
}
