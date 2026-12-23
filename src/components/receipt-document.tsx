/* eslint-disable @next/next/no-img-element -- el logo sale de una ruta privada con sesión; next/image no aporta aquí y debe imprimirse tal cual. */
import type { Receipt } from "@/services/receipts";

/**
 * Recibo interno con la marca del gimnasio. Es el mismo diseño en pantalla, al imprimir (o guardar en PDF) y,
 * con otra tecnología, en la imagen PNG que genera /api/…/receipt.
 */
export function ReceiptDocument({ receipt }: { receipt: Receipt }) {
  const { gym } = receipt;
  return (
    <article className="receipt-doc" aria-label={`${receipt.title} ${receipt.number}`}>
      <header className="receipt-doc-head">
        <div className="receipt-doc-brand">
          {gym.logoVersion && (
            <img
              className="receipt-doc-logo"
              src={`/api/gym/logo?v=${gym.logoVersion}`}
              alt=""
              width={56}
              height={56}
            />
          )}
          <div>
            <p className="receipt-doc-gym">{gym.name}</p>
            {(gym.address || gym.whatsapp) && (
              <p className="receipt-doc-contact">
                {[gym.address, gym.whatsapp && `WhatsApp ${gym.whatsapp}`].filter(Boolean).join(" · ")}
              </p>
            )}
          </div>
        </div>
        <div className="receipt-doc-id">
          <h2>{receipt.title}</h2>
          <p className="receipt-doc-number">No. {receipt.number}</p>
          <p>{receipt.issuedAt}</p>
        </div>
      </header>

      <dl className="receipt-doc-meta">
        {receipt.customer && (
          <div>
            <dt>Cliente</dt>
            <dd>{receipt.customer}</dd>
          </div>
        )}
        <div>
          <dt>Método</dt>
          <dd>
            {receipt.method}
            {receipt.reference && ` · Ref. ${receipt.reference}`}
          </dd>
        </div>
        <div>
          <dt>Atendió</dt>
          <dd>{receipt.cashier}</dd>
        </div>
      </dl>

      <table className="receipt-doc-lines">
        <thead>
          <tr>
            <th scope="col">Descripción</th>
            <th scope="col" className="num">
              Cant.
            </th>
            <th scope="col" className="num">
              Precio
            </th>
            <th scope="col" className="num">
              Importe
            </th>
          </tr>
        </thead>
        <tbody>
          {receipt.lines.map((line, index) => (
            <tr key={index}>
              <td>
                {line.description}
                {line.detail && <small>{line.detail}</small>}
              </td>
              <td className="num">{line.quantity}</td>
              <td className="num">{line.unitPrice}</td>
              <td className="num">{line.total}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="receipt-doc-totals">
        {receipt.discount && (
          <div>
            <dt>Descuento · {receipt.discount.label}</dt>
            <dd>− {receipt.discount.amount}</dd>
          </div>
        )}
        <div className="receipt-doc-grand">
          <dt>Total pagado</dt>
          <dd>{receipt.total}</dd>
        </div>
        {receipt.compensations.map((c, index) => (
          <div key={index} className="receipt-doc-comp">
            <dt>
              {c.label} · {c.date}
              <small>{c.reason}</small>
            </dt>
            <dd>− {c.amount}</dd>
          </div>
        ))}
        {receipt.net && (
          <div className="receipt-doc-grand">
            <dt>Neto vigente</dt>
            <dd>{receipt.net}</dd>
          </div>
        )}
      </dl>

      <footer className="receipt-doc-foot">
        <p>Recibo interno · No es factura fiscal FEL.</p>
        <p>Gracias por tu preferencia.</p>
      </footer>
    </article>
  );
}
