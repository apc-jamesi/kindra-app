import type { Metadata } from "next";
import "@fontsource-variable/montserrat";
import "@fontsource-variable/raleway";
import Image from "next/image";
import Link from "next/link";
import { signIn, signOut } from "@/auth";
import NavLinks from "@/components/NavLinks";
import { Toaster } from "@/components/ui/sonner";
import { navCounts } from "@/lib/alertViews";
import { config } from "@/lib/config";
import { GUEST_ROLE_LABELS, GUEST_ROLES, isGuestRole } from "@/lib/guest";
import { signedInUser } from "@/lib/session";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kindra · APC SHS Advisory",
  description: "APC Senior High School Advisory and Intervention Management System (prototype)",
  icons: { icon: "/apc-seal.png" },
};

/** Which outside services this deployment uses. Shown once, quietly, in the footer (not as header badges). */
function services(guest: boolean): { name: string; value: string; state: "on" | "off" | "simulated" }[] {
  const send = (on: boolean) => (guest && on ? { value: "off for guests", state: "off" as const } : { value: on ? "on" : "off", state: on ? ("on" as const) : ("off" as const) });
  return [
    { name: "AI", value: config.aiMode === "openai" ? "OpenAI" : "sample mode", state: config.aiMode === "openai" ? "on" : "off" },
    {
      name: "Data",
      value: config.dataMode === "postgres" ? "PostgreSQL" : config.dataMode === "supabase" ? "Supabase" : "local file",
      state: config.dataMode !== "local" ? "on" : "off",
    },
    { name: "SMS", value: "simulated", state: "simulated" },
    { name: "Drive", ...send(config.driveConfigured) },
    { name: "Gmail", ...send(config.gmailConfigured) },
    { name: "Sheets", ...send(config.sheetsConfigured) },
  ];
}

const DOT = { on: "bg-ok-bg", off: "bg-white/30", simulated: "bg-gold" } as const;

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // Null on the sign-in page; middleware keeps every other page behind sign-in.
  const user = await signedInUser();
  const counts = user ? await navCounts(user) : { alerts: 0, overdue: 0, notices: 0 };
  const nav: [string, string, number][] = [
    ["/", "Students", counts.notices],
    ["/meetings", "Meetings", 0],
    ["/alerts", "Alerts", counts.alerts],
    ["/reminders", "Reminders", counts.overdue],
    ["/audit", "Audit log", 0],
  ];
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col antialiased">
        <header className="border-b border-line bg-paper">
          <div className="h-1 bg-brand" aria-hidden />
          <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-10 gap-y-3 px-4 py-4">
            <Link href="/" className="flex items-center gap-3" aria-label="Kindra home">
              {/* Simplified icon size (32–64 px) for digital use, transparent background, clear space kept. */}
              <Image src="/apc-seal.png" alt="Asia Pacific College seal" width={36} height={36} priority />
              <span className="leading-none">
                <span className="block font-display text-lg font-bold tracking-tight text-ink">Kindra</span>
                <span className="mt-1 block text-[0.6875rem] uppercase tracking-[0.12em] text-charcoal">APC SHS Advisory</span>
              </span>
            </Link>
            {user && <NavLinks items={nav} />}
            {user && (
              <div className="ml-auto flex flex-wrap items-center gap-5">
                {user.guest && (
                  <form
                    className="flex items-center gap-2"
                    action={async (form: FormData) => {
                      "use server";
                      // Only a current guest may switch, so the passcode never leaves the server.
                      const me = await signedInUser();
                      const role = form.get("role");
                      if (!me?.guest || !isGuestRole(role)) return;
                      await signIn("guest", { passcode: process.env.KINDRA_GUEST_PASSCODE ?? "", role, redirectTo: "/" });
                    }}
                  >
                    <label htmlFor="guest-role" className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                      <span className="size-2 rounded-full bg-gold" aria-hidden />
                      Guest demo, acting as
                    </label>
                    <select id="guest-role" name="role" defaultValue={user.id} className="field w-auto py-1 text-xs">
                      {GUEST_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {GUEST_ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>
                    <button type="submit" className="btn-ghost px-3 py-1 text-xs">
                      Switch
                    </button>
                  </form>
                )}
                <span className="text-right text-xs leading-tight" title={user.email || undefined}>
                  <span className="block font-semibold text-ink">{user.name}</span>
                  <span className="hidden text-charcoal sm:inline">{user.label}</span>
                </span>
                <form
                  action={async () => {
                    "use server";
                    await signOut({ redirectTo: "/signin" });
                  }}
                >
                  <button type="submit" className="text-xs font-semibold text-brand underline-offset-4 hover:text-ink hover:underline">
                    Sign out
                  </button>
                </form>
              </div>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-10">{children}</main>
        {/* One toast stack for the whole app (shadcn/ui Sonner, docs/adr/0005). Polite announcements, Alt+T to reach it. */}
        <Toaster position="bottom-right" closeButton visibleToasts={3} />

        <footer className="mt-16 bg-ink text-white">
          <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-8 gap-y-4 px-4 py-6">
            <div className="flex items-center gap-3">
              <Image src="/apc-seal.png" alt="" width={30} height={30} />
              <p className="font-display text-sm">
                Real Connections, Real <em className="font-serif font-normal text-gold">Futures.</em>
              </p>
            </div>
            {user && (
              <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-white/75" aria-label="Connected services">
                {services(Boolean(user.guest)).map((s) => (
                  <li key={s.name} className="flex items-center gap-1.5">
                    <span className={`size-1.5 rounded-full ${DOT[s.state]}`} aria-hidden />
                    {s.name}: {s.value}
                  </li>
                ))}
              </ul>
            )}
            <p className="w-full border-t border-white/10 pt-4 text-xs text-white/55">
              Prototype with fictional sample data only. Student names, IDs and phone numbers are removed before any text
              reaches the AI. Sign-in with APC Microsoft accounts; access follows each person&apos;s Kindra role.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
