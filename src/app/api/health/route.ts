import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { GYM_ACCESS_SELECT } from "@/lib/license";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    // Recorre la misma unión que valida cada sesión (Session → Gym): si falta una columna o una migración,
    // la aplicación no sirve aunque PostgreSQL acepte conexiones. `count` solo no lo detectó el 22/12/2026.
    await getDb().session.findFirst({ select: { id: true, gym: { select: GYM_ACCESS_SELECT } } });
    return NextResponse.json({ status: "ok", database: "connected" }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json(
      { status: "unavailable", database: "unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
