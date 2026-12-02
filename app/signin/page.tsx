"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { USERS } from "@/lib/seed";

export default function SignInPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") ?? "/";

  async function signin(userId: string) {
    const res = await fetch("/api/demo-signin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    });
    if (res.ok) {
      router.push(callbackUrl);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-6 py-12">
      <div className="card space-y-5 border-t-4 border-t-brand p-8">
        <div>
          <h1 className="text-2xl font-bold">Sign in to Kindra</h1>
          <p className="mt-1 text-sm text-charcoal">Demo: pick a user below.</p>
        </div>

        <div className="space-y-3">
          {USERS.map((user) => (
            <button
              key={user.id}
              onClick={() => signin(user.id)}
              className="btn-primary w-full text-left"
              style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", padding: "12px 16px" }}
            >
              <div className="font-semibold">{user.name}</div>
              <div className="text-xs opacity-80">{user.label}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
