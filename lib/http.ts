import "server-only";
import { NextResponse } from "next/server";
import { z, type ZodType } from "zod";

export const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function parseBody<T>(req: Request, schema: ZodType<T>) {
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (parsed.success) return { data: parsed.data, error: null };
  const issue = parsed.error.issues[0];
  return { data: null, error: fail(issue?.message ?? "Invalid input", 400) };
}

export const errorMessage = (err: unknown) => (err instanceof Error ? err.message : "Unknown error");

/** A calendar date (YYYY-MM-DD) that exists, e.g. not 2026-02-30. */
export const DueDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-12-08.")
  .refine((d) => {
    const t = new Date(`${d}T00:00:00Z`);
    return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
  }, "That date doesn't exist.");
