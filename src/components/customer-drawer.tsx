"use client";

import { useId, useRef } from "react";
import { UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { QuickCustomerForm } from "@/components/quick-customer-form";
import type { PromotionOffer } from "@/lib/promotion-rules";

type Props = {
  plans: { id: string; name: string; durationDays: number; price: string }[];
  promotions: PromotionOffer[];
  requestKey: string;
  paymentKey: string;
  startDate: string;
  shiftOpen: boolean;
};

/** Panel lateral para inscribir un socio nuevo; reutiliza el mismo formulario y la misma acción. */
export function CustomerDrawer({ shiftOpen, ...form }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  return (
    <>
      <Button type="button" onClick={() => dialog.current?.showModal()}>
        <UserPlus size={16} aria-hidden="true" />
        Inscribir socio
      </Button>
      <dialog
        ref={dialog}
        className="drawer drawer-narrow"
        aria-labelledby={`${id}-title`}
        onClick={(event) => {
          if (event.target === dialog.current) dialog.current?.close();
        }}
      >
        <div className="drawer-form">
          <header className="drawer-header">
            <span className="quick-entry-icon">
              <UserPlus size={20} aria-hidden="true" />
            </span>
            <div>
              <h2 id={`${id}-title`}>Inscribir socio</h2>
              <p>Registra, elige el plan y cobra en una sola pantalla.</p>
            </div>
            <button
              type="button"
              className="drawer-close"
              onClick={() => dialog.current?.close()}
              aria-label="Cerrar panel"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </header>
          <div className="drawer-scroll">
            <QuickCustomerForm {...form} shiftOpen={shiftOpen} />
          </div>
        </div>
      </dialog>
    </>
  );
}
