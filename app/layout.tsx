import type { Metadata } from "next";
// Geist is self-hosted from the `geist` package (next/font/local), so builds never need Google Fonts.
import { GeistSans } from "geist/font/sans";
import { ThemeProvider } from "next-themes";
import { MockAiBadge } from "@/features/ai/components/MockAiBadge";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "AI Presentation Builder",
    template: "%s · AI Presentation Builder",
  },
  description: "Create presentations with AI, then refine them by chat or by hand.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // next-themes sets the color-mode class on <html> before hydration, so React must not warn about it.
    <html lang="en" suppressHydrationWarning className={`${GeistSans.variable} h-full antialiased`}>
      <body className="min-h-full">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          {children}
          <MockAiBadge />
        </ThemeProvider>
      </body>
    </html>
  );
}
