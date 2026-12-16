import { randomUUID } from "node:crypto";
import { requireSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { getCollections } from "@/services/collections";
import { CollectionsList } from "@/components/collections-list";

export default async function Collections() {
  const ctx = await requireSession();
  const [rows, pending] = await Promise.all([
    getCollections(ctx, randomUUID),
    ctx.user.role === "ADMIN"
      ? getDb().payment.count({ where: { gymId: ctx.gym.id, status: "PENDING" } })
      : Promise.resolve(null),
  ]);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Cobranza</h1>
          <p>Quién vence, quién ya venció y qué falta por cobrar</p>
        </div>
      </div>
      <CollectionsList rows={rows} pendingTransfers={pending} />
    </>
  );
}
