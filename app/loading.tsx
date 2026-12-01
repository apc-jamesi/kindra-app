/**
 * Shown while a page's data loads (server components): a thin gold sweep and the page's shape as quiet
 * placeholders, so nothing jumps when the content arrives.
 */
export default function Loading() {
  return (
    <div className="space-y-10" role="status" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="space-y-3" aria-hidden>
        <div className="skeleton h-3 w-32" />
        <div className="skeleton h-9 w-[min(30rem,90%)]" />
        <div className="load-sweep mt-4 max-w-[12rem]" />
      </div>
      <div className="grid grid-cols-2 gap-y-6 border-y border-line py-6 lg:grid-cols-4 lg:divide-x lg:divide-line" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-2 lg:px-6 lg:first:pl-0">
            <div className="skeleton h-3 w-28" />
            <div className="skeleton h-9 w-16" />
          </div>
        ))}
      </div>
      <div className="space-y-4 border-t border-line pt-5" aria-hidden>
        <div className="skeleton h-5 w-36" />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-6 border-b border-line/60 pb-3">
            <div className="skeleton h-3.5 w-14" />
            <div className="skeleton h-3.5 flex-1" />
            <div className="skeleton h-3.5 w-24" />
          </div>
        ))}
      </div>
    </div>
  );
}
