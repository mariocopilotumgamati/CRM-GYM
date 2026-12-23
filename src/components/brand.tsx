import Image from "next/image";
import { PRODUCT_NAME } from "@/lib/product";
import type { GymBrand } from "@/lib/gym-brand";

/** Mancuerna de MASTER GYM: la misma del ícono (`src/app/icon.svg`), sin fondo y con el color del texto. */
function BrandMark() {
  return (
    <svg viewBox="30 30 452 452" fill="currentColor" aria-hidden="true">
      <g transform="rotate(-35 256 256) translate(256 256) scale(.9) translate(-256 -256)">
        <rect x="140" y="232" width="232" height="48" rx="12" />
        <rect x="104" y="150" width="68" height="212" rx="20" />
        <rect x="340" y="150" width="68" height="212" rx="20" />
        <rect x="52" y="186" width="46" height="140" rx="16" />
        <rect x="414" y="186" width="46" height="140" rx="16" />
      </g>
    </svg>
  );
}

/** Branding is loaded server-side using the verified gym session. */
export function Brand({ large = false, branding }: { large?: boolean; branding?: GymBrand }) {
  const name = branding?.name.trim() || PRODUCT_NAME;
  const [first, ...rest] = name.split(" ");
  return (
    <div className={`brand${large ? " brand-large" : ""}`} aria-label={name}>
      <span className="brand-symbol">
        {branding?.logoUrl ? (
          <Image
            unoptimized
            src={branding.logoUrl}
            alt={`Logo de ${name}`}
            width={48}
            height={48}
            className="gym-brand-logo"
          />
        ) : (
          <BrandMark />
        )}
      </span>
      <span className="brand-wordmark">
        {name === PRODUCT_NAME && rest.length ? (
          <>
            {first} <strong>{rest.join(" ")}</strong>
          </>
        ) : (
          name
        )}
        <span>Sistema de gestión</span>
      </span>
    </div>
  );
}
