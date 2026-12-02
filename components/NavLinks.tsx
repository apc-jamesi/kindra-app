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
    setMarker((m) => ({ left: el.offsetLeft, width: el.offsetWidth, ready: m !== null }));
    // On a phone the menu scrolls sideways: keep the active item in view.
    const nav = navRef.current;
    if (nav && nav.scrollWidth > nav.clientWidth) {
      const off = el.offsetLeft - nav.scrollLeft;
      if (off < 0 || off + el.offsetWidth > nav.clientWidth) nav.scrollLeft = el.offsetLeft - 16;
    }
  }, [active]);

  useLayoutEffect(() => {
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [place]);

  return (
    <nav
      ref={navRef}
      className="relative order-last -mx-4 -mb-4 flex w-[calc(100%+2rem)] gap-6 overflow-x-auto px-4 pb-4 text-sm font-medium [scrollbar-width:none] lg:order-none lg:m-0 lg:w-auto lg:overflow-visible lg:p-0"
      aria-label="Main"
    >
      {items.map(([href, label, count]) => (
        <Link
          key={href}
          href={href}
          ref={(el) => {
            if (el) linkRefs.current.set(href, el);
          }}
          aria-current={active === href ? "page" : undefined}
          className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap px-1 py-1.5 transition-colors duration-150 hover:text-ink ${
            active === href ? "text-ink" : "text-charcoal"
          }`}
        >
          {label}
          {count > 0 && (
            <span key={count} className="animate-pop min-w-4.5 rounded-full bg-terracotta px-1 text-center text-[0.6875rem] font-bold leading-4.5 text-white" aria-label={`${count} need attention`}>
              {count}
            </span>
          )}
        </Link>
      ))}
      {marker && (
        <span
          aria-hidden
          className="pointer-events-none absolute bottom-0 h-[2px] bg-gold lg:-bottom-[1.1rem]"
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
