import { CircleCheck, Inbox, ScrollText, Search } from "lucide-react";

const ICONS = { clear: CircleCheck, inbox: Inbox, log: ScrollText, search: Search } as const;

/** A quiet empty state: a small line icon, one short line and an optional hint. */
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
    <div className={`animate-fade flex items-start gap-2.5 py-1 text-sm ${className}`}>
      <Icon className="mt-0.5 size-4 shrink-0 text-charcoal/70" strokeWidth={1.75} aria-hidden />
      <span>
        <span className="text-ink">{title}</span>
        {hint && <span className="text-charcoal"> {hint}</span>}
      </span>
    </div>
  );
}
