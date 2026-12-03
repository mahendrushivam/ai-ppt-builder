import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignInScreen } from "@/features/auth/components/SignInScreen";
import { safeNextPath } from "@/features/auth/utils/credentials";
import { getCurrentUser } from "@/services/auth/current-user";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const { next, mode } = await searchParams;
  const nextPath = safeNextPath(typeof next === "string" ? next : null);

  // Already signed in: go straight on. If sessions can't be checked, show the form anyway.
  const user = await getCurrentUser().catch(() => null);
  if (user) redirect(nextPath);

  return <SignInScreen nextPath={nextPath} initialMode={mode === "create" ? "create" : "sign-in"} />;
}
