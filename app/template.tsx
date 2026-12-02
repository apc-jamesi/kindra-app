/**
 * Re-mounts on every navigation, so each page's sections ease in one after another (.page-enter in globals.css).
 * Purely visual: no state, no data. Reduced-motion users get the final state at once.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-enter">{children}</div>;
}
