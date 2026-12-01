/**
 * Shown while a page's data loads (server components). A gold bar sweeps and the page's shape appears as
 * shimmering placeholders, so the layout does not jump when the real content arrives.
 */
export default function Loading() {
  return (
    <div className="space-y-8" role="status" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="load-sweep max-w-xs" aria-hidden />
      <div className="space-y-3" aria-hidden>
        <div className="skeleton h-4 w-40" />
        <div className="skeleton h-9 w-[min(32rem,90%)]" />
        <div className="skeleton h-[3px] w-14" />
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="card space-y-3 py-4">
            <div className="skeleton h-7 w-16" />
            <div className="skeleton h-3.5 w-32" />
          </div>
        ))}
      </div>
      <div className="card space-y-4" aria-hidden>
        <div className="skeleton h-5 w-36" />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-4">
            <div className="skeleton h-4 w-16" />
            <div className="skeleton h-4 flex-1" />
            <div className="skeleton h-6 w-24" />
          </div>
        ))}
      </div>
    </div>
  );
}
