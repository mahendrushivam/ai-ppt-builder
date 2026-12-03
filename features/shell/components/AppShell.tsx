"use client";

import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { focusPresentationSearch, isSearchShortcut, isSidebarShortcut, sidebarCookie } from "../utils/sidebar-state";
import { Sidebar } from "./Sidebar";

const NARROW_QUERY = "(max-width: 1023px)";

function subscribeNarrow(onChange: () => void) {
  const query = window.matchMedia(NARROW_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/**
 * The signed-in layout (mock 10): sidebar + page.
 * - Home and All presentations: the sidebar pushes the page; collapsed/expanded is remembered (cookie).
 * - The editor and narrow screens (< 1024px): a rail; expanding shows the sidebar over the page, so the
 *   slide canvas never resizes mid-edit.
 * - The print view has no sidebar.
 */
export function AppShell({ initialCollapsed, children }: { initialCollapsed: boolean; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const narrow = useSyncExternalStore(subscribeNarrow, () => window.matchMedia(NARROW_QUERY).matches, () => false);
  const isEditor = /^\/(decks|documents)\/[^/]+$/.test(pathname);
  const overlayMode = isEditor || narrow;

  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);

  const closeOverlay = useCallback(() => {
    setOverlayOpen(false);
    // Back to the button that opened it.
    railRef.current?.querySelector<HTMLElement>("button[aria-expanded]")?.focus();
  }, []);

  const toggle = useCallback(() => {
    if (overlayMode) {
      setOverlayOpen((open) => !open);
      return;
    }
    const next = !collapsed;
    document.cookie = sidebarCookie(next);
    setCollapsed(next);
  }, [collapsed, overlayMode]);

  // Starting a presentation begins with the prompt on Home, so no empty decks are left behind.
  const newPresentation = useCallback(() => {
    setOverlayOpen(false);
    router.push("/?new=1");
  }, [router]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isSidebarShortcut(event)) {
        event.preventDefault();
        toggle();
      } else if (isSearchShortcut(event)) {
        event.preventDefault();
        setOverlayOpen(false);
        if (!focusPresentationSearch()) router.push("/presentations?search=1");
      } else if (event.key === "Escape" && overlayOpen) {
        closeOverlay();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggle, router, overlayOpen, closeOverlay]);

  useEffect(() => {
    if (overlayOpen) overlayRef.current?.querySelector<HTMLElement>("a, button")?.focus();
  }, [overlayOpen]);

  if (pathname.endsWith("/print")) return <>{children}</>;

  return (
    <div className="flex h-dvh overflow-hidden bg-background">
      {overlayMode ? (
        <div ref={railRef} className="contents">
          <Sidebar collapsed pathname={pathname} onToggle={toggle} onNewPresentation={newPresentation} />
        </div>
      ) : (
        <Sidebar collapsed={collapsed} pathname={pathname} onToggle={toggle} onNewPresentation={newPresentation} />
      )}

      {overlayMode && overlayOpen && (
        <>
          <div aria-hidden onClick={closeOverlay} className="fixed inset-0 z-40 bg-black/35" />
          <div ref={overlayRef} className="fixed inset-y-0 left-0 z-50 shadow-2xl">
            <Sidebar collapsed={false} pathname={pathname} onToggle={closeOverlay} onNewPresentation={newPresentation} onNavigate={() => setOverlayOpen(false)} />
          </div>
        </>
      )}

      <div className="min-w-0 flex-1 overflow-y-auto">{children}</div>
    </div>
  );
}
