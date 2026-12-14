"use client";

import { useEffect, useState } from "react";

/** Devuelve el valor cuando deja de cambiar durante `delay` ms: los filtros no recalculan en cada tecla. */
export function useDebounced<T>(value: T, delay = 250) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
}
