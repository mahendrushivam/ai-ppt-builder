import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { CurrentUserProvider } from "@/features/auth/components/CurrentUserProvider";
import { DeckPersistence } from "@/features/decks/components/DeckPersistence";
import { AppShell } from "@/features/shell/components/AppShell";
import { isCollapsedCookie, SIDEBAR_COOKIE } from "@/features/shell/utils/sidebar-state";
import { getCurrentUser } from "@/services/auth/current-user";

/**
 * Everything in the app requires a signed-in user. The session is checked against the database
 * here (proxy.ts only redirects visitors that have no cookie at all).
 */
export default async function SignedInLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const sidebarCollapsed = isCollapsedCookie((await cookies()).get(SIDEBAR_COOKIE)?.value);
  return (
    <CurrentUserProvider user={user}>
      <DeckPersistence />
      <AppShell initialCollapsed={sidebarCollapsed}>{children}</AppShell>
    </CurrentUserProvider>
  );
}
