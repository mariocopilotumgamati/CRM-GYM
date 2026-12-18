import Image from "next/image";
import Link from "next/link";
import { RecordForm } from "@/components/record-form";
export function QrCard({
  id,
  version,
  available,
  admin,
}: {
  id: string;
  version: number;
  available: boolean;
  admin: boolean;
}) {
  const hidden = { id, qrVersion: String(version) };
  return (
    <section className="card record-card">
      <h2>Credencial QR</h2>
      <p className="record-help">El código identifica al cliente; la membresía se valida en cada ingreso.</p>
      {available ? (
        <>
          <Image
            unoptimized
            src={`/api/customers/${id}/qr?v=${version}`}
            alt="Código QR del cliente"
            width={240}
            height={240}
            className="qr-image"
          />
          <div className="qr-actions">
            <a className="button button-outline button-default" href={`/api/customers/${id}/qr?download=1`}>
              Descargar QR
            </a>
            <Link className="button button-outline button-default" href={`/clientes/${id}/qr`}>
              Imprimir credencial
            </Link>
          </div>
          {admin && (
            <details>
              <summary>Rotar o revocar código</summary>
              <p className="record-help">
                El QR anterior dejará de funcionar de inmediato. Una rotación exige entregar el nuevo código al cliente.
              </p>
              <div className="qr-actions">
                <RecordForm
                  operation="qr"
                  fields={[]}
                  hidden={{ ...hidden, qrOperation: "ROTATE" }}
                  submit="Rotar QR"
                  confirm={{
                    title: "¿Rotar el QR?",
                    body: "El QR anterior dejará de funcionar de inmediato y tendrás que entregar el nuevo al socio.",
                  }}
                />
                <RecordForm
                  operation="qr"
                  fields={[]}
                  hidden={{ ...hidden, qrOperation: "REVOKE" }}
                  submit="Revocar QR"
                  confirm={{
                    title: "¿Revocar el QR?",
                    body: "El socio no podrá ingresar con ese QR hasta que generes uno nuevo.",
                  }}
                />
              </div>
            </details>
          )}
        </>
      ) : (
        <>
          <p>Sin QR vigente.</p>
          {admin || version === 0 ? (
            <RecordForm operation="qr" fields={[]} hidden={{ ...hidden, qrOperation: "ISSUE" }} submit="Generar QR" />
          ) : (
            <p className="record-help">Solicita al administrador un nuevo código.</p>
          )}
        </>
      )}
    </section>
  );
}
