import { Dumbbell } from "lucide-react";

export function Brand({ large = false }: { large?: boolean }) {
  return <div className={`brand${large ? " brand-large" : ""}`} aria-label="Master Gym">
    <span className="brand-symbol"><Dumbbell aria-hidden="true" strokeWidth={2.3} /></span>
    <span className="brand-wordmark">MASTER <strong>GYM</strong><span>MANAGEMENT SYSTEM</span></span>
  </div>;
}
