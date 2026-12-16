export type Delta = { text: string; direction: "up" | "down" | "flat" };

/** Variación porcentual contra el periodo anterior; sin base (0) no se inventa un porcentaje. */
export function delta(current: number, previous: number): Delta | null {
  if (!previous) return null;
  const change = Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
  if (change === 0) return { text: "0 %", direction: "flat" };
  return { text: `${change > 0 ? "+" : "−"}${Math.abs(change)} %`, direction: change > 0 ? "up" : "down" };
}

/** Puntos de una mini gráfica en una caja de ancho × alto. Sin variación devuelve null. */
export function sparkPoints(values: number[], width: number, height: number) {
  if (values.length < 2) return null;
  const min = Math.min(0, ...values),
    max = Math.max(...values);
  if (max === min) return null;
  return values
    .map(
      (value, index) =>
        `${((index / (values.length - 1)) * width).toFixed(1)},${(height - 1 - ((value - min) / (max - min)) * (height - 2)).toFixed(1)}`,
    )
    .join(" ");
}
