import { requireSession } from "@/lib/auth/session";
import { RecordForm } from "@/components/record-form";
import { customerFields } from "@/components/customer-fields";
export default async function NewCustomer(){await requireSession();return <><div className="page-heading"><div><h1>Registrar cliente</h1><p>Completa sus datos de contacto y consentimiento.</p></div></div><div className="card record-card"><RecordForm operation="customer" fields={customerFields()}/></div></>;}
