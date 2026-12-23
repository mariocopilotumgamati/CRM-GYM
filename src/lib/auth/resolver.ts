import "server-only";
import { GYM_ACCESS_SELECT, gymAvailable } from "@/lib/license";
import { getDb } from "@/lib/db";
import type { AuthContext } from "@/lib/auth/types";
import { hashSessionToken, isSessionToken } from "@/lib/auth/tokens";

export async function resolveSessionToken(token: string): Promise<AuthContext | null> {
  if (!isSessionToken(token)) return null;
  const session = await getDb().session.findUnique({
    where: { tokenHash: hashSessionToken(token) },
    include: {
      user: { select: { id: true, name: true, email: true, role: true, isActive: true } },
      gym: { select: GYM_ACCESS_SELECT },
    },
  });
  if (!session || session.expiresAt.getTime() <= Date.now() || !session.user.isActive || !gymAvailable(session.gym))
    return null;
  return {
    sessionId: session.id,
    user: { id: session.user.id, name: session.user.name, email: session.user.email, role: session.user.role },
    gym: {
      id: session.gym.id,
      name: session.gym.name,
      slug: session.gym.slug,
      licenseUntil: session.gym.licenseUntil,
    },
  };
}
