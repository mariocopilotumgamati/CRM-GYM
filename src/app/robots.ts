import type { MetadataRoute } from "next";
import { applicationOrigin } from "@/lib/security/origin";

/** El panel del CRM nunca se rastrea; solo las páginas públicas de los gimnasios (`/g/`) y su llms.txt. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/g/", disallow: "/" }],
    sitemap: `${applicationOrigin()}/sitemap.xml`,
  };
}
