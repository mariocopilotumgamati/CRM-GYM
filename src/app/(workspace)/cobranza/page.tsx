import { randomUUID } from "node:crypto";
import { requireSession } from "@/lib/auth/session";
import { getCollections } from "@/services/collections";
import { CollectionsList } from "@/components/collections-list";
import { countPendingTransfers } from "@/services/payments";

export default async function Collections() {
  const ctx = await requireSession();
  const [rows, pending] = await Promise.all([getCollections(ctx, randomUUID), countPendingTransfers(ctx)]);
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
