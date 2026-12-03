import type { DocSettings } from "../types";
import { pageGeometry } from "../editor/page-layout";

/*
 * The @page rules for a document's settings (M0-proven): paper, orientation, margins, and the header/footer in the
 * page margin boxes (Chromium 131+), with page numbers and "not on the first page". User text goes into CSS strings,
 * so it is escaped: a header can't close the string, the rule or the <style> element (M0 F12).
 */
export function cssString(value: string): string {
  return `"${Array.from(value)
    .map((char) => (/[\p{L}\p{M}\p{N} .,:;!?₹%()·–—-]/u.test(char) ? char : `\\${char.codePointAt(0)!.toString(16)} `))
    .join("")}"`;
}

/** `uiFontFamily`: margin boxes inherit from the root, not the document, so the static font is named here (M0 F3). */
export function pageCss(settings: DocSettings, uiFontFamily: string): string {
  const { widthMm, heightMm, marginMm } = pageGeometry(settings);
  const box = `font-family: ${uiFontFamily}, "Noto Sans Devanagari", sans-serif; font-size: 8pt; color: #6b7280;`;
  const numbers =
    settings.footer.pageNumbers === "n-of-total" ? `"Page " counter(page) " of " counter(pages)` : settings.footer.pageNumbers === "n" ? "counter(page)" : "none";
  return `
@page {
  size: ${widthMm}mm ${heightMm}mm;
  margin: ${marginMm}mm;
  @top-left { content: ${cssString(settings.header.left)}; ${box} vertical-align: bottom; padding-bottom: 4mm; }
  @top-right { content: ${cssString(settings.header.right)}; ${box} vertical-align: bottom; padding-bottom: 4mm; }
  @bottom-left { content: ${cssString(settings.footer.left)}; ${box} vertical-align: top; padding-top: 4mm; }
  @bottom-right { content: ${numbers}; ${box} vertical-align: top; padding-top: 4mm; }
}
${settings.header.skipFirstPage ? "@page :first { @top-left { content: none; } @top-right { content: none; } }" : ""}
`;
}
