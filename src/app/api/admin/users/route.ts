import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth/session";
import { tenantScope } from "@/lib/auth/types";
import { getDb } from "@/lib/db";
import { publicError } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const context = await requireApiSession(["ADMIN"]);
    const users = await getDb().user.findMany({
      where: tenantScope(context),
      select: { id: true, name: true, email: true, role: true, isActive: true, createdAt: true, lastLoginAt: true },
      orderBy: { name: "asc" },
      take: 200,
    });
    return NextResponse.json({ users }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const safe = publicError(error);
    return NextResponse.json(
      { error: safe.error, code: safe.code },
      { status: safe.status, headers: { "Cache-Control": "no-store" } },
    );
  }
}
