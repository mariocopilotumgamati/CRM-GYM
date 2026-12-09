export type Person = { id: string; name: string; note: string };
export type HomeDay = { date: string; income: string; expenses: string; visits: number; newCustomers: Person[]; expirations: Person[] };
export type HomeOverview = {
  month: string; today: string; income: string; expenses: string; profit: string; visits: number;
  active: Person[]; expiring: Person[]; newCustomers: Person[];
  categories: { category: string; amount: string }[]; days: HomeDay[];
};

/** Mes YYYY-MM válido y no futuro; cualquier otro valor vuelve al mes actual. */
export function resolveMonth(value: string | undefined, today: string) {
  const current = today.slice(0, 7);
  return value && /^20\d{2}-(0[1-9]|1[0-2])$/.test(value) && value <= current ? value : current;
}

export function shiftMonth(month: string, delta: number) {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number - 1 + delta, 1)).toISOString().slice(0, 7);
}

export function monthDays(month: string) {
  const [year, number] = month.split("-").map(Number);
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  return Array.from({ length }, (_, index) => `${month}-${String(index + 1).padStart(2, "0")}`);
}
