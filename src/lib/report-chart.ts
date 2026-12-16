export type ReportChartWindow = 7 | 30 | 90 | "all";

export type ReportChartPoint = {
  day: string;
  amount: number;
  visits: number;
  customers: number;
};

type DailyRevenue = { day: string; amount: string };
type DailyAttendance = { day: string; visits: number; customers: number };

export function buildReportChartData(
  daily: readonly DailyRevenue[],
  attendance: readonly DailyAttendance[],
  from: string,
  to: string,
  window: ReportChartWindow = 30,
): ReportChartPoint[] {
  const start = Date.parse(`${from}T00:00:00.000Z`);
  const end = Date.parse(`${to}T00:00:00.000Z`);
  const dayCount = Math.floor((end - start) / 86400000) + 1;
  if (!Number.isFinite(start) || !Number.isFinite(end) || dayCount < 1 || dayCount > 366) {
    throw new RangeError("El intervalo del gráfico debe abarcar entre 1 y 366 días.");
  }

  const revenueByDay = new Map(daily.map((point) => [point.day, Number(point.amount)]));
  const attendanceByDay = new Map(attendance.map((point) => [point.day, point]));
  const firstDay = window === "all" ? 0 : Math.max(0, dayCount - window);

  return Array.from({ length: dayCount - firstDay }, (_, index) => {
    const day = new Date(start + (firstDay + index) * 86400000).toISOString().slice(0, 10);
    const activity = attendanceByDay.get(day);
    return {
      day,
      amount: revenueByDay.get(day) ?? 0,
      visits: activity?.visits ?? 0,
      customers: activity?.customers ?? 0,
    };
  });
}
