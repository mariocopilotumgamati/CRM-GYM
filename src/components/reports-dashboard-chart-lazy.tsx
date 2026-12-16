"use client";

import dynamic from "next/dynamic";

/** Recharts (~400 KB) se descarga después de pintar el reporte; las cifras y tablas no esperan a la gráfica. */
export const ReportsDashboardChart = dynamic(
  () => import("@/components/reports-dashboard-chart").then((m) => m.ReportsDashboardChart),
  {
    ssr: false,
    loading: () => <i className="skeleton" style={{ height: "18rem" }} role="status" aria-label="Cargando gráfica" />,
  },
);
