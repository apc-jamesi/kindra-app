import { signInAsUser } from "@/auth";

export async function POST(req: Request) {
  try {
    const { userId } = await req.json();
    if (!userId || typeof userId !== "string") {
      return Response.json({ error: "userId required" }, { status: 400 });
    }
    await signInAsUser(userId);
    return Response.json({ ok: true });
  } catch (err) {
    console.error("Demo signin error:", err);
    return Response.json({ error: String(err) }, { status: 400 });
  }
}
