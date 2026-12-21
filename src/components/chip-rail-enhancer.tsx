"use client";
import { useEffect } from "react";

const RAIL = ".chips, .segmented";
const ACTIVE = '[aria-pressed="true"], [aria-current]:not([aria-current="false"])';

/** Centra el filtro activo dentro de las filas de filtros que se desplazan de lado (teléfono). */
export function ChipRailEnhancer() {
  useEffect(() => {
    const reveal = (rail: Element) => {
      if (rail.scrollWidth <= rail.clientWidth) return;
      const active = rail.querySelector<HTMLElement>(ACTIVE);
      if (!active) return;
      const target = active.offsetLeft - (rail.clientWidth - active.offsetWidth) / 2;
      rail.scrollTo({ left: Math.max(0, target), behavior: "smooth" });
    };
    const scan = () => document.querySelectorAll(RAIL).forEach(reveal);
    scan();
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        const rail = (record.target as Element).closest?.(RAIL);
        if (rail) reveal(rail);
        else if (record.type === "childList") scan();
      }
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["aria-pressed", "aria-current"],
    });
    return () => observer.disconnect();
  }, []);
  return null;
}
