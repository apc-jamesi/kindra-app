import { CircleCheck, Inbox, ScrollText, Search } from "lucide-react";

const ICONS = { clear: CircleCheck, inbox: Inbox, log: ScrollText, search: Search } as const;

/** A calm, friendly empty state: an icon in a soft gold disc, a short line and an optional hint. */
export default function EmptyState({
  title,
  hint,
  icon = "clear",
  className = "",
}: {
  title: string;
  hint?: string;
  icon?: keyof typeof ICONS;
  className?: string;
}) {
  const Icon = ICONS[icon];
  return (
    <div className={`animate-fade flex items-center gap-3 py-2 ${className}`}>
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gold-light/50 text-ink" aria-hidden>
        <Icon className="size-4.5" strokeWidth={2} />
      </span>
      <span className="text-sm">
        <span className="block font-semibold text-ink">{title}</span>
        {hint && <span className="block text-charcoal">{hint}</span>}
      </span>
    </div>
  );
}
