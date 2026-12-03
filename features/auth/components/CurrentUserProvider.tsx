"use client";

import { createContext, type ReactNode, useContext } from "react";
import type { PublicUser } from "../utils/credentials";

const CurrentUserContext = createContext<PublicUser | null>(null);

/** Makes the signed-in user (checked on the server by the app layout) available to client components. */
export function CurrentUserProvider({ user, children }: { user: PublicUser; children: ReactNode }) {
  return <CurrentUserContext value={user}>{children}</CurrentUserContext>;
}

/** The signed-in user, or null outside the signed-in part of the app (for example in component tests). */
export function useCurrentUser(): PublicUser | null {
  return useContext(CurrentUserContext);
}
