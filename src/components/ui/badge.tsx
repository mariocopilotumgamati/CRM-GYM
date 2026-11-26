import * as React from "react";
import { cn } from "@/lib/utils";

export function Badge({ className, tone = "neutral", ...props }: React.ComponentProps<"span"> & { tone?: "neutral" | "success" | "accent" }) {
  return <span data-slot="badge" className={cn("badge", `badge-${tone}`, className)} {...props} />;
}
