import { requireLegacyModules } from "@/lib/features";

export const dynamic = "force-dynamic";

export default function MemberAreaLayout({ children }: { children: React.ReactNode }) {
  requireLegacyModules();
  return children;
}
