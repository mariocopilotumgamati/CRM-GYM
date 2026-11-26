export const GYM_TIME_ZONE = "America/Guatemala";

/** Guatemala uses UTC-06:00 year-round. Store timestamps in UTC, group in local days. */
export function guatemalaDayStart(date = new Date()): Date {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: GYM_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value;
  return new Date(`${part("year")}-${part("month")}-${part("day")}T00:00:00-06:00`);
}

export function recentLocalDays(now = new Date(), count = 7) {
  const today = guatemalaDayStart(now);
  return Array.from({ length: count }, (_, index) => {
    const start = new Date(today.getTime() - (count - 1 - index) * 86_400_000);
    return {
      start,
      end: new Date(start.getTime() + 86_400_000),
      label: new Intl.DateTimeFormat("es-GT", {
        timeZone: GYM_TIME_ZONE,
        weekday: "short",
        day: "numeric",
      }).format(start),
    };
  });
}
