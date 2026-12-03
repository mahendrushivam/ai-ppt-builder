import "@fontsource/noto-serif/400.css";
import "@fontsource/noto-serif/400-italic.css";
import "@fontsource/noto-serif/700.css";
import "@fontsource/noto-serif/700-italic.css";
import "@fontsource/noto-sans-devanagari/400.css";
import "@fontsource/noto-sans-devanagari/700.css";
import "@/features/documents/styles/document.css";
import { GeistMonoNonVariable } from "geist/font/mono-non-variable";
import { GeistSansNonVariable } from "geist/font/sans-non-variable";

/**
 * Documents' fonts: static, self-hosted instances (Next copies the files to /_next/static/media), the same files the
 * PDF will use (M0 F3). Loaded only on the documents pages.
 */
export default function DocumentsLayout({ children }: { children: React.ReactNode }) {
  return <div className={`doc-fonts contents ${GeistSansNonVariable.variable} ${GeistMonoNonVariable.variable}`}>{children}</div>;
}
