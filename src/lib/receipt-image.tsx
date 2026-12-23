/* eslint-disable @next/next/no-img-element -- Satori (next/og) solo dibuja <img> con data URI. */
import "server-only";
import { ImageResponse } from "next/og";
import type { Receipt } from "@/services/receipts";

const W = 1000;
const ink = "#132219",
  muted = "#5b6670",
  line = "#e3e6ea",
  soft = "#f1f3f6",
  clay = "#a3412f";

/**
 * Recibo como imagen PNG (para enviarlo por WhatsApp o guardarlo). Mismo contenido que <ReceiptDocument>;
 * la altura crece con las líneas para que nada se corte. Usa la fuente que trae next/og.
 */
export function receiptImage(receipt: Receipt, logo: string | null, filename: string) {
  const height =
    560 +
    receipt.lines.length * 78 +
    (receipt.discount ? 48 : 0) +
    receipt.compensations.length * 72 +
    (receipt.net ? 70 : 0) +
    (receipt.customer ? 0 : -10);
  const row = { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 24 } as const;
  return new ImageResponse(
    <div
      style={{
        width: W,
        height,
        display: "flex",
        flexDirection: "column",
        padding: 56,
        background: "white",
        color: ink,
        fontSize: 24,
      }}
    >
      <div style={{ ...row, paddingBottom: 24, borderBottom: `4px solid ${ink}` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          {logo && <img src={logo} width={88} height={88} style={{ objectFit: "contain", borderRadius: 16 }} alt="" />}
          <div style={{ display: "flex", flexDirection: "column", maxWidth: 480 }}>
            <div style={{ fontSize: 38, letterSpacing: -0.5 }}>{receipt.gym.name}</div>
            {(receipt.gym.address || receipt.gym.whatsapp) && (
              <div style={{ fontSize: 20, color: muted, marginTop: 6 }}>
                {[receipt.gym.address, receipt.gym.whatsapp && `WhatsApp ${receipt.gym.whatsapp}`]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            )}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
          <div style={{ fontSize: 18, letterSpacing: 2, color: muted }}>{receipt.title.toUpperCase()}</div>
          <div style={{ fontSize: 30, marginTop: 6 }}>{`No. ${receipt.number}`}</div>
          <div style={{ fontSize: 20, color: muted, marginTop: 4 }}>{receipt.issuedAt}</div>
        </div>
      </div>

      <div style={{ display: "flex", gap: 48, marginTop: 28 }}>
        {receipt.customer && <Meta label="CLIENTE" value={receipt.customer} />}
        <Meta label="MÉTODO" value={`${receipt.method}${receipt.reference ? ` · Ref. ${receipt.reference}` : ""}`} />
        <Meta label="ATENDIÓ" value={receipt.cashier} />
      </div>

      <div
        style={{
          ...row,
          marginTop: 32,
          paddingBottom: 10,
          borderBottom: `2px solid ${line}`,
          fontSize: 17,
          color: muted,
          letterSpacing: 1.5,
        }}
      >
        <div style={{ display: "flex", flex: 1 }}>DESCRIPCIÓN</div>
        <div style={{ display: "flex", width: 80, justifyContent: "flex-end" }}>CANT.</div>
        <div style={{ display: "flex", width: 150, justifyContent: "flex-end" }}>PRECIO</div>
        <div style={{ display: "flex", width: 170, justifyContent: "flex-end" }}>IMPORTE</div>
      </div>
      {receipt.lines.map((l, i) => (
        <div key={i} style={{ ...row, padding: "16px 0", borderBottom: `1px solid ${line}` }}>
          <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
            <div>{l.description}</div>
            {l.detail && <div style={{ fontSize: 18, color: muted, marginTop: 4 }}>{l.detail}</div>}
          </div>
          <div style={{ display: "flex", width: 80, justifyContent: "flex-end" }}>{String(l.quantity)}</div>
          <div style={{ display: "flex", width: 150, justifyContent: "flex-end" }}>{l.unitPrice}</div>
          <div style={{ display: "flex", width: 170, justifyContent: "flex-end" }}>{l.total}</div>
        </div>
      ))}

      <div
        style={{ display: "flex", flexDirection: "column", alignSelf: "flex-end", width: 480, marginTop: 24, gap: 10 }}
      >
        {receipt.discount && (
          <div style={row}>
            <div>{`Descuento · ${receipt.discount.label}`}</div>
            <div>{`− ${receipt.discount.amount}`}</div>
          </div>
        )}
        <Total label="Total pagado" value={receipt.total} />
        {receipt.compensations.map((c, i) => (
          <div key={i} style={{ ...row, color: clay, fontSize: 21 }}>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div>{`${c.label} · ${c.date}`}</div>
              <div style={{ fontSize: 17, marginTop: 2 }}>{c.reason.slice(0, 60)}</div>
            </div>
            <div>{`− ${c.amount}`}</div>
          </div>
        ))}
        {receipt.net && <Total label="Neto vigente" value={receipt.net} />}
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          marginTop: "auto",
          paddingTop: 20,
          borderTop: `2px dashed ${line}`,
          fontSize: 18,
          color: muted,
        }}
      >
        <div>Recibo interno · No es factura fiscal FEL.</div>
        <div style={{ marginTop: 4 }}>Gracias por tu preferencia.</div>
      </div>
    </div>,
    {
      width: W,
      height,
      headers: {
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    },
  );

  function Meta({ label, value }: { label: string; value: string }) {
    return (
      <div style={{ display: "flex", flexDirection: "column", maxWidth: 380 }}>
        <div style={{ fontSize: 16, color: muted, letterSpacing: 1.5 }}>{label}</div>
        <div style={{ marginTop: 4 }}>{value}</div>
      </div>
    );
  }
  function Total({ label, value }: { label: string; value: string }) {
    return (
      <div
        style={{ ...row, alignItems: "center", padding: "14px 18px", borderRadius: 14, background: soft, fontSize: 30 }}
      >
        <div>{label}</div>
        <div>{value}</div>
      </div>
    );
  }
}
