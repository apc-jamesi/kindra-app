"use client";

import { Check } from "lucide-react";
import { useEffect, useState } from "react";

/** What the draft request really does on the server (app/api/draft, app/api/meetings/draft), in order. */
const steps = (what: string) => [
  "Removing names, IDs and phone numbers",
  `Drafting the ${what} from your notes`,
  "Linking each statement to the paragraph it came from",
];

/**
 * Shown while the AI drafts a report or meeting summary. The steps advance on a timer as a guide to what is happening,
 * and the last one stays active until the server answers. No duration is promised.
 */
export default function DraftingProgress({ what = "report" }: { what?: "report" | "summary" }) {
  const STEPS = steps(what);
  const [at, setAt] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setAt((i) => Math.min(i + 1, STEPS.length - 1)), 2200);
    return () => window.clearInterval(t);
  }, []);

  return (
    <div className="animate-unfold space-y-3 border-t-2 border-t-gold pt-4" role="status" aria-live="polite">
      <p className="font-display text-sm font-bold text-ink">
        Kindra is drafting <span className="font-serif font-normal italic text-brand">your {what}.</span>
      </p>
      <div className="load-sweep" aria-hidden />
      <ol className="space-y-2 text-sm">
        {STEPS.map((s, i) => (
          <li key={s} className={`flex items-center gap-2.5 transition-colors duration-300 ${i <= at ? "text-ink" : "text-charcoal/60"}`}>
            <span
              className={`grid size-5 shrink-0 place-items-center rounded-full border transition-all duration-300 ${
                i < at ? "border-ok-text bg-ok-bg text-ok-text" : i === at ? "border-gold bg-white" : "border-line bg-white"
              }`}
              aria-hidden
            >
              {i < at ? <Check className="animate-pop size-3" strokeWidth={3} /> : i === at ? <span className="size-2 animate-pulse rounded-full bg-gold" /> : null}
            </span>
            <span className={i === at ? "font-semibold" : ""}>{s}</span>
            {i === at && <span className="sr-only"> (in progress)</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}
