import "server-only";
import { eq } from "drizzle-orm";
import type { PublicUser, SignInRequest, SignUpRequest } from "@/features/auth/utils/credentials";
import type { Database } from "@/services/db/client";
import { users } from "@/services/db/schema";
import { decoyPasswordHash, hashPassword, verifyPassword } from "./password";

export type CreateUserResult = { ok: true; user: PublicUser } | { ok: false; reason: "email_taken" };

export async function createUser(db: Database, request: Pick<SignUpRequest, "name" | "email" | "password">): Promise<CreateUserResult> {
  const passwordHash = await hashPassword(request.password);
  const [user] = await db
    .insert(users)
    .values({ name: request.name, email: request.email, passwordHash })
    .onConflictDoNothing({ target: users.email })
    .returning({ id: users.id, name: users.name, email: users.email });
  return user ? { ok: true, user } : { ok: false, reason: "email_taken" };
}

/**
 * The user with these credentials, or null. Unknown emails still run a full password check
 * against a decoy hash, so timing doesn't reveal which emails have accounts.
 */
export async function authenticate(db: Database, request: Pick<SignInRequest, "email" | "password">): Promise<PublicUser | null> {
  const [row] = await db.select().from(users).where(eq(users.email, request.email)).limit(1);
  const matches = await verifyPassword(request.password, row?.passwordHash ?? (await decoyPasswordHash()));
  return row && matches ? { id: row.id, name: row.name, email: row.email } : null;
}
