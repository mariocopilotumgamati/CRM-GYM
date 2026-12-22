import { Dumbbell } from "lucide-react";
import Image from "next/image";
import { PRODUCT_NAME } from "@/lib/product";
import type { GymBrand } from "@/lib/gym-brand";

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
          <Dumbbell aria-hidden="true" strokeWidth={2.3} />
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
