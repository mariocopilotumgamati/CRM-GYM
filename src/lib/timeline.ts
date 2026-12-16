export type TimelineEvent = {
  id: string;
  kind: "created" | "membership" | "payment" | "whatsapp" | "state" | "visit";
  title: string;
  at: string;
  href?: string;
};
