import type { MetadataRoute } from "next";
import { getDb } from "@/lib/db";
import { pageUrl } from "@/lib/public-page-seo";
import { applicationOrigin } from "@/lib/security/origin";

export const dynamic = "force-dynamic";

/** Una entrada por página publicada. Solo slug y fecha: nada más sale de la base. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = applicationOrigin();
  const gyms = await getDb().gym.findMany({
    where: { isActive: true, publicPageEnabled: true },
    select: { slug: true, updatedAt: true },
    orderBy: { slug: "asc" },
    take: 5000,
  });
  return gyms.map((gym) => ({ url: pageUrl(origin, gym.slug), lastModified: gym.updatedAt }));
}
