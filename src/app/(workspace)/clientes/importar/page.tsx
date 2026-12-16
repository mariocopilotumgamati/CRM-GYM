import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { CustomerImport } from "@/components/customer-import";

export default async function ImportCustomers() {
  await requireRole(["ADMIN"]);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Importar socios</h1>
          <p>
            Trae tu lista actual desde Excel en pocos minutos ·{" "}
            <Link className="record-link" href="/clientes">
              Volver a clientes
            </Link>
          </p>
        </div>
      </div>
      <CustomerImport />
    </>
  );
}
