import { AuthError } from "next-auth";
import Image from "next/image";
import { redirect } from "next/navigation";
import { signIn } from "@/auth";
import { GUEST_ROLE_LABELS, GUEST_ROLES, guestEnabled, isGuestRole } from "@/lib/guest";
import { signedInUser } from "@/lib/session";

export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  AccessDenied:
    "Your Microsoft account isn't set up for Kindra. Ask the guidance office to add your APC email, then sign in again.",
  Configuration: "Microsoft sign-in isn't configured correctly on this server. Check ENTRA_TENANT_ID, ENTRA_CLIENT_ID, ENTRA_CLIENT_SECRET and AUTH_SECRET in .env.",
  CredentialsSignin: "That guest passcode isn't right. Check it with the presenter and try again.",
};

/** Only allow redirects back into Kindra itself. */
const safePath = (p?: string) => (p && p.startsWith("/") && !p.startsWith("//") ? p : "/");

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string; callbackUrl?: string }> }) {
  const { error, callbackUrl } = await searchParams;
  if (!error && (await signedInUser())) redirect(safePath(callbackUrl));
  const guestOn = guestEnabled();

  return (
    <div className="mx-auto max-w-md space-y-6 py-12">
      <div className="card space-y-6 border-t-2 border-t-brand pt-8">
        <div className="flex items-start gap-4">
          <Image src="/apc-seal.png" alt="" width={52} height={52} className="animate-pop mt-0.5" priority />
          <div>
            <h1 className="text-2xl font-bold">
              Sign in to Kindra <span className="font-serif font-normal italic text-brand">to follow through.</span>
            </h1>
            <p className="mt-1 text-sm text-charcoal">Use your APC Microsoft account.</p>
          </div>
        </div>
        {error && (
          <p role="alert" className="rounded-md bg-late-bg p-3 text-sm text-late-text">
            {ERRORS[error] ?? "Sign-in didn't complete. Please try again."}
          </p>
        )}
        <form
          action={async () => {
            "use server";
            await signIn("microsoft-entra-id", { redirectTo: safePath(callbackUrl) });
          }}
        >
          <button type="submit" className="btn-primary w-full">
            Sign in with Microsoft
          </button>
        </form>
      </div>

      {guestOn && (
        <form
          className="card space-y-4"
          aria-labelledby="guest-heading"
          action={async (form: FormData) => {
            "use server";
            const role = form.get("role");
            if (!isGuestRole(role)) redirect("/signin?error=CredentialsSignin");
            try {
              await signIn("guest", { passcode: String(form.get("passcode") ?? ""), role, redirectTo: safePath(callbackUrl) });
            } catch (err) {
              // A wrong passcode comes back as an AuthError; a successful sign-in throws Next's redirect, which must pass.
              if (err instanceof AuthError) redirect(`/signin?error=${err.type}`);
              throw err;
            }
          }}
        >
          <div>
            <h2 id="guest-heading" className="text-lg font-bold">
              Guest demo
            </h2>
            <p className="mt-1 text-sm text-charcoal">
              Try Kindra with fictional students. Guests can use every button, but nothing is emailed, saved to Google or
              sent to Telegram.
            </p>
          </div>
          <label className="block">
            <span className="label">Guest passcode</span>
            <input name="passcode" type="password" required autoComplete="off" className="field" />
          </label>
          <fieldset className="space-y-2">
            <legend className="label">Continue as</legend>
            <div className="grid grid-cols-2 gap-2">
              {GUEST_ROLES.map((r) => (
                <button key={r} type="submit" name="role" value={r} className="btn-ghost w-full">
                  {GUEST_ROLE_LABELS[r]}
                </button>
              ))}
            </div>
          </fieldset>
        </form>
      )}
    </div>
  );
}
