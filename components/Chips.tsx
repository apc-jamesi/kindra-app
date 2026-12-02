import { CATEGORY_LABELS, type Category, type ItemStatus, type Sensitivity } from "@/lib/types";

type Tone = "ok" | "late" | "due" | "neutral" | "restricted" | "brand";

const TONES: Record<Tone, string> = {
  ok: "text-ok-text",
  late: "text-late-text",
  due: "text-warn-text",
  neutral: "text-charcoal",
  restricted: "text-restricted-text",
  brand: "text-brand",
};

export function Chip({
  tone = "neutral",
  children,
  title,
  attention = false,
}: {
  tone?: Tone;
  children: React.ReactNode;
  title?: string;
  /** Pulse the dot slowly: something is waiting for a person. */
  attention?: boolean;
}) {
  return (
    <span className={`chip ${TONES[tone]}${attention ? " chip-attention" : ""}`} title={title}>
      {children}
    </span>
  );
}

export const SensitivityChip = ({ value }: { value: Sensitivity }) => (
  <Chip tone={value === "Restricted" ? "restricted" : "neutral"} title={value === "Restricted" ? "Extra restriction: every access is logged" : undefined}>
    {value === "Restricted" ? "🔒 Restricted" : "Standard"}
  </Chip>
);

export const ItemStatusChip = ({ status }: { status: ItemStatus }) => (
  <Chip tone={status === "Done" ? "ok" : status === "Blocked" ? "late" : "due"}>{status}</Chip>
);

export const TimelinessChip = ({ t }: { t: { key: string; label: string } }) => (
  <Chip tone={t.key === "ok" ? "ok" : "late"}>{t.label}</Chip>
);

export function ConcernChips({ concerns }: { concerns: Category[] }) {
  if (!concerns.length) return <span className="text-sm text-charcoal">None categorized</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {concerns.map((c) => (
        <Chip key={c} tone={c === "guardian_contact" ? "due" : "brand"}>
          {CATEGORY_LABELS[c]}
        </Chip>
      ))}
    </span>
  );
}

export function Kpi({
  label,
  value,
  suffix = "",
  alert,
  hint,
}: {
  label: string;
  /** A number counts up from 0 when the page opens; anything else (e.g. "—") is shown as is. */
  value: number | string;
  suffix?: string;
  alert?: boolean;
  hint?: string;
}) {
  return (
    <div className="py-1 lg:px-6 lg:first:pl-0">
      <p className="label">{label}</p>
      <p className={`font-display text-4xl font-bold tracking-tight tabular-nums ${alert ? "text-late-text" : "text-ink"}`}>
        {typeof value === "number" ? (
          <>
            <span aria-hidden className="count-up" style={{ "--to": value } as React.CSSProperties} />
            <span aria-hidden>{suffix}</span>
            <span className="sr-only">{`${value}${suffix}`}</span>
          </>
        ) : (
          value
        )}
      </p>
      {hint && <p className="mt-1 text-xs text-charcoal">{hint}</p>}
    </div>
  );
}
