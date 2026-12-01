"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useLayoutEffect, useRef, useState } from "react";

type Item = [href: string, label: string, count: number];

/** Which menu item a path belongs to. Case and student pages sit under "Students"; the outbox under "Alerts". */
function activeHref(pathname: string, items: Item[]): string | null {
  if (pathname === "/cases/new") return "/cases/new";
  if (pathname === "/" || pathname.startsWith("/students") || pathname.startsWith("/cases/")) return "/";
  if (pathname.startsWith("/outbox")) return "/alerts";
  return items.find(([href]) => href !== "/" && pathname.startsWith(href))?.[0] ?? null;
}

/**
 * Main menu. A gold marker slides under the active item (Kindra's signature), and count badges pop when the
 * number changes. The marker is decorative; aria-current carries the meaning.
 */
export default function NavLinks({ items }: { items: Item[] }) {
  const pathname = usePathname();
  const active = activeHref(pathname, items);
  const navRef = useRef<HTMLElement>(null);
  const linkRefs = useRef(new Map<string, HTMLAnchorElement>());
  const [marker, setMarker] = useState<{ left: number; width: number; ready: boolean } | null>(null);

  const place = useCallback(() => {
    const el = active ? linkRefs.current.get(active) : undefined;
    if (!el) return setMarker((m) => (m ? { ...m, width: 0 } : null));
    setMarker((m) => ({ left: el.offsetLeft + 10, width: el.offsetWidth - 20, ready: m !== null }));
  }, [active]);

  useLayoutEffect(() => {
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [place]);

  return (
    <nav ref={navRef} className="relative flex gap-1 text-sm font-medium" aria-label="Main">
      {items.map(([href, label, count]) => (
        <Link
          key={href}
          href={href}
          ref={(el) => {
            if (el) linkRefs.current.set(href, el);
          }}
          aria-current={active === href ? "page" : undefined}
          className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-colors duration-200 hover:bg-white/10 hover:text-gold-light ${
            active === href ? "text-white" : "text-white/85"
          }`}
        >
          {label}
          {count > 0 && (
            <span key={count} className="animate-pop rounded-full bg-terracotta px-1.5 text-xs font-bold text-white" aria-label={`${count} need attention`}>
              {count}
            </span>
          )}
        </Link>
      ))}
      {marker && (
        <span
          aria-hidden
          className="pointer-events-none absolute -bottom-1 h-[3px] rounded-full bg-gold"
          style={{
            left: marker.left,
            width: marker.width,
            opacity: marker.width ? 1 : 0,
            transition: marker.ready
              ? "left 320ms var(--ease-out-soft), width 320ms var(--ease-out-soft), opacity 200ms ease"
              : "none",
          }}
        />
      )}
    </nav>
  );
}
