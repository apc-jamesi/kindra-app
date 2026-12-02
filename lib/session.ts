import "server-only";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { USERS } from "./seed";
import { getStore } from "./store";
import type { Student, User } from "./types";

/**
 * The signed-in user (from demo cookie), matched to a Kindra user.
 * The role and advisee assignment come from the Kindra user; the name is from the user definition.
 */
export async function signedInUser(): Promise<(User & { email: string }) | null> {
  const session = await auth();
  if (!session?.user) return null;
  const user = USERS.find((u) => u.id === session.user.id);
  if (!user) return null;
  return { ...user, email: session.user.email };
}

/** Like signedInUser, but sends anyone not signed in (or no longer listed) to the sign-in page. */
export async function currentUser(): Promise<User> {
  const user = await signedInUser();
  if (!user) redirect("/signin?error=AccessDenied");
  return user;
}

/**
 * Assignment-based access: advisers can open only their own advisees' records.
 * The guidance counselor and guidance head serve the whole SHS, so they can open every record (each view is logged).
 */
export const canAccess = (user: User, student: Student) => user.role !== "adviser" || student.adviserId === user.id;

export async function myStudents(user: User) {
  return (await getStore().listStudents()).filter((s) => canAccess(user, s));
}

/** Loads a student only if the current adviser is assigned to them. */
export async function accessibleStudent(id: string) {
  const user = await currentUser();
  const student = await getStore().getStudent(id);
  return { user, student: student && canAccess(user, student) ? student : null, exists: Boolean(student) };
}
