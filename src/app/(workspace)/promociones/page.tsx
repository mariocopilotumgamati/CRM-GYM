import { requireLegacyModules } from "@/lib/features";
import { randomUUID } from "node:crypto";
import { requireRole } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { PromotionForm } from "@/components/promotion-form";

function localDateTime(value: Date) {
  return new Date(value.getTime() - 6 * 60 * 60 * 1000).toISOString().slice(0, 16);
}

export default async function Promotions() {
  requireLegacyModules();
  const ctx = await requireRole(["ADMIN"]);
  const db = getDb();
  const [promotions, products, plans] = await Promise.all([
    db.promotion.findMany({
      where: { gymId: ctx.gym.id },
      include: {
        items: { include: { product: { select: { name: true, sku: true } }, plan: { select: { name: true } } } },
      },
      orderBy: [{ startsAt: "desc" }, { name: "asc" }],
    }),
    db.product.findMany({
      where: { gymId: ctx.gym.id },
      select: { id: true, name: true, sku: true, isActive: true },
      orderBy: { name: "asc" },
      take: 500,
    }),
    db.membershipPlan.findMany({
      where: { gymId: ctx.gym.id },
      select: { id: true, name: true, durationDays: true, isActive: true },
      orderBy: { name: "asc" },
    }),
  ]);
  const productTargets = products.map((product) => ({
    id: product.id,
    label: `${product.name} · ${product.sku}${product.isActive ? "" : " · inactivo"}`,
  }));
  const planTargets = plans.map((plan) => ({
    id: plan.id,
    label: `${plan.name} · ${plan.durationDays} días${plan.isActive ? "" : " · inactivo"}`,
  }));

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Promociones</h1>
          <p>ADMIN crea ofertas; recepción aplica automáticamente la mejor vigente.</p>
        </div>
      </div>
      <section className="card record-card">
        <h2>Nueva promoción</h2>
        <PromotionForm products={productTargets} plans={planTargets} requestKey={randomUUID()} />
        {products.length === 500 && <p className="record-help">Se muestran los primeros 500 productos.</p>}
      </section>
      <section className="card record-card">
        <h2>Ofertas guardadas</h2>
        {promotions.map((promotion) => (
          <details className="record-card" key={promotion.id}>
            <summary>
              {promotion.name} ·{" "}
              {promotion.kind === "PERCENT" ? `${promotion.value.toFixed(2)}%` : `Q ${promotion.value.toFixed(2)}`} ·{" "}
              {promotion.isActive ? "Activa" : "Inactiva"}
            </summary>
            <p className="record-help">
              Vigencia Guatemala: {promotion.startsAt.toLocaleString("es-GT", { timeZone: "America/Guatemala" })} –{" "}
              {promotion.endsAt.toLocaleString("es-GT", { timeZone: "America/Guatemala" })}
            </p>
            <ul>
              {promotion.items.map((item) => (
                <li key={item.id}>
                  {item.product
                    ? `${item.product.name} · ${item.product.sku} × ${item.quantity}`
                    : `${item.plan?.name} × ${item.quantity}`}
                </li>
              ))}
            </ul>
            <PromotionForm
              products={productTargets}
              plans={planTargets}
              requestKey={randomUUID()}
              promotion={{
                id: promotion.id,
                version: promotion.version,
                name: promotion.name,
                kind: promotion.kind,
                value: promotion.value.toFixed(2),
                startsAt: localDateTime(promotion.startsAt),
                endsAt: localDateTime(promotion.endsAt),
                isActive: promotion.isActive,
                items: promotion.items.map((item) => ({
                  productId: item.productId,
                  planId: item.planId,
                  quantity: item.quantity,
                })),
              }}
            />
          </details>
        ))}
        {!promotions.length && <p className="record-empty">Aún no hay promociones.</p>}
      </section>
    </>
  );
}
