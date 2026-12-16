import Link from "next/link";
import { CreditCard, IdCard, MessageCircle, ScanLine, Snowflake, UserPlus } from "lucide-react";
import type { TimelineEvent } from "@/lib/timeline";
import { relativeTime } from "@/lib/relative-time";

const icons = {
  created: UserPlus,
  membership: IdCard,
  payment: CreditCard,
  whatsapp: MessageCircle,
  state: Snowflake,
  visit: ScanLine,
};
const exact = (iso: string) =>
  new Date(iso).toLocaleString("es-GT", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Guatemala" });

export function Timeline({ events }: { events: TimelineEvent[] }) {
  if (!events.length) return <p className="home-empty">Sin actividad registrada.</p>;
  return (
    <ol className="timeline">
      {events.map((event) => {
        const Icon = icons[event.kind];
        return (
          <li key={`${event.kind}-${event.id}`}>
            <span className={`timeline-icon timeline-${event.kind}`}>
              <Icon size={14} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div>
              {event.href ? (
                <Link className="record-link" href={event.href}>
                  {event.title}
                </Link>
              ) : (
                <span>{event.title}</span>
              )}
              <time dateTime={event.at} title={exact(event.at)}>
                {relativeTime(event.at)}
              </time>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
