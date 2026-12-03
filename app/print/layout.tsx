import "@fontsource/noto-serif/400.css";
import "@fontsource/noto-serif/400-italic.css";
import "@fontsource/noto-serif/700.css";
import "@fontsource/noto-serif/700-italic.css";
import "@fontsource/noto-sans-devanagari/400.css";
import "@fontsource/noto-sans-devanagari/700.css";
import "@/features/documents/styles/document.css";
import { GeistMonoNonVariable } from "geist/font/mono-non-variable";
import { GeistSansNonVariable } from "geist/font/sans-non-variable";

/** Print pages: the documents' static fonts and stylesheet, nothing else (no app shell). */
export default function PrintLayout({ children }: { children: React.ReactNode }) {
  return <div className={`doc-fonts ${GeistSansNonVariable.variable} ${GeistMonoNonVariable.variable}`}>{children}</div>;
}
