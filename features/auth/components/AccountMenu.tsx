"use client";

import { ChevronsUpDownIcon, KeyRoundIcon, LogOutIcon, MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/design-system/components/dropdown-menu";
import type { PublicUser } from "../utils/credentials";
import { flushDeckSaves } from "@/features/decks/hooks/use-deck-sync";
import { useDecksStore } from "@/features/decks/hooks/use-decks-store";
import { useCurrentUser } from "./CurrentUserProvider";

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")).toUpperCase() || "?";
}

const COLOR_MODES = [
  { value: "light", label: "Light", Icon: SunIcon },
  { value: "dark", label: "Dark", Icon: MoonIcon },
  { value: "system", label: "System", Icon: MonitorIcon },
] as const;

type AccountMenuProps = {
  /** `avatar` on the sidebar rail; `row` (avatar, name and email) at the bottom of the expanded sidebar. */
  variant?: "avatar" | "row";
};

/**
 * The signed-in user's menu (mocks 02-6 and 10): who is signed in, appearance and Sign out.
 * Nothing outside the signed-in app.
 */
export function AccountMenu({ variant = "avatar" }: AccountMenuProps) {
  const user = useCurrentUser();
  return user ? <SignedInAccountMenu user={user} variant={variant} /> : null;
}

function SignedInAccountMenu({ user, variant }: { user: PublicUser; variant: "avatar" | "row" }) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
    setSigningOut(true);
    try {
      // Save pending changes while the session still works.
      await flushDeckSaves();
      await fetch("/api/auth/sign-out", { method: "POST" });
    } finally {
      // Forget this account's decks, and refresh so server-rendered parts forget the user.
      useDecksStore.getState().clear();
      router.replace("/sign-in");
      router.refresh();
    }
  }

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        className={
          variant === "row"
            ? "flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-ring"
            : "inline-flex cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        }
      >
        <span aria-hidden className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
          {initials(user.name)}
        </span>
        {/* Named by its visible text, so speech input ("click Priya Sharma") works (WCAG 2.5.3). */}
        {variant === "avatar" && <span className="sr-only">Account: {user.name}</span>}
        {variant === "row" && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{user.name}</span>{" "}
              <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
              <span className="sr-only">, account menu</span>
            </span>
            <ChevronsUpDownIcon aria-hidden className="size-4 text-muted-foreground" />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent side={variant === "row" ? "top" : "right"} align={variant === "row" ? "start" : "end"} collisionPadding={8} className="w-60">
        <DropdownMenuLabel className="font-normal">
          <span className="block truncate text-sm font-medium">{user.name}</span>
          <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">Appearance</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={theme ?? "system"} onValueChange={setTheme}>
          {COLOR_MODES.map(({ value, label, Icon }) => (
            <DropdownMenuRadioItem key={value} value={value} className="cursor-pointer">
              <Icon aria-hidden />
              {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className="cursor-pointer">
          <Link href="/settings/ai">
            <KeyRoundIcon aria-hidden />
            AI providers and models
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="cursor-pointer" disabled={signingOut} onSelect={() => void signOut()}>
          <LogOutIcon aria-hidden />
          {signingOut ? "Signing out…" : "Sign out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
