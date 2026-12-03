import "server-only";
import { cookies } from "next/headers";
import type { PublicUser } from "@/features/auth/utils/credentials";
import { getDb } from "@/services/db/client";
import { findSessionUser, SESSION_COOKIE } from "./sessions";

/** The signed-in user for a server component or layout, validated against the database. */
export async function getCurrentUser(): Promise<PublicUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? findSessionUser(getDb(), token) : null;
}
