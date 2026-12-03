/*
 * D40: clean up HTML pasted from Word and Google Docs BEFORE the schema parses it (editorProps.transformPastedHTML).
 * The schema already drops what it doesn't know; this step recovers structure the schema can't see (Word's
 * paragraph-based lists, Google Docs' flat nested lists), removes noise (fonts, sizes, black text colour: the
 * document's theme decides those), and lists what couldn't be kept so the editor can say so (mock P3-07 cell 5).
 * `safeNormalisePastedHtml` falls back to the raw paste if anything goes wrong (M0 F8).
 */
export type PasteReport = { source: "word" | "google-docs" | "other"; dropped: string[] };

const KEEP_STYLES = new Set(["color", "background-color", "font-weight", "font-style", "text-decoration", "text-decoration-line", "vertical-align", "text-align"]);
const NOISE_COLORS = /^(#000000|#000|black|windowtext|auto|rgb\(0,\s*0,\s*0\))$/i;
const NO_BACKGROUND = /^(transparent|#ffffff|#fff|white|none|initial)$/i;

export function normalisePastedHtml(html: string): { html: string; report: PasteReport } {
  const source = /urn:schemas-microsoft-com:office:word|class="?Mso/i.test(html) ? "word" : /docs-internal-guid/.test(html) ? "google-docs" : "other";
  const dropped: string[] = [];
  const doc = new DOMParser().parseFromString(html, "text/html");
  const body = doc.body;

  // Google Docs wraps everything in <b style="font-weight:normal">.
  for (const wrapper of body.querySelectorAll('b[id^="docs-internal-guid"]')) wrapper.replaceWith(...wrapper.childNodes);

  // Word: footnote references and the footnotes themselves.
  for (const anchor of body.querySelectorAll('a[style*="mso-footnote-id"], a[href^="#_ftn"]')) {
    anchor.remove();
    dropped.push("footnote");
  }
  // Word: images live in a temporary file the browser can't read.
  for (const image of body.querySelectorAll("img")) {
    const src = image.getAttribute("src") ?? "";
    if (!/^https?:\/\//.test(src) && !src.startsWith("data:image/")) {
      image.remove();
      dropped.push("image (Word keeps pasted images in a temporary file the browser can't read; insert it with Image instead)");
    } else if (src.startsWith("data:image/")) {
      image.remove();
      dropped.push("image (paste the picture on its own, or insert it with Image)");
    } else {
      // Images must be in the account (D31); a pasted web image can't be fetched by URL (SSRF), so it's left out.
      image.remove();
      dropped.push("image (pasted images from the web aren't copied; insert it with Image instead)");
    }
  }

  if (source === "word") rebuildWordLists(body);
  if (source === "google-docs") nestFlatLists(body);

  // Styles: keep what the schema can express, drop fonts and sizes (the document theme decides those, D36).
  for (const element of body.querySelectorAll<HTMLElement>("[style]")) {
    const kept: string[] = [];
    for (const declaration of element.getAttribute("style")!.split(";")) {
      const [rawName, ...rest] = declaration.split(":");
      const name = rawName?.trim().toLowerCase();
      const value = rest.join(":").trim();
      if (!name || !value) continue;
      if (name === "background" || name === "background-color") {
        if (!NO_BACKGROUND.test(value) && element.tagName !== "TD" && element.tagName !== "TH") kept.push(`background-color:${value}`);
        continue;
      }
      if (!KEEP_STYLES.has(name)) continue;
      if (name === "color" && NOISE_COLORS.test(value)) continue;
      // Values that only restate the default carry nothing (Google Docs writes them on every span).
      if (/^(normal|400|none|baseline|left|start|initial|inherit)$/i.test(value)) continue;
      kept.push(`${name}:${value}`);
    }
    if (kept.length) element.setAttribute("style", kept.join(";"));
    else element.removeAttribute("style");
  }
  // A background colour on text is a highlight; superscript/subscript by vertical-align.
  for (const span of [...body.querySelectorAll<HTMLElement>("span[style]")]) {
    const style = span.style;
    if (style.backgroundColor) {
      const mark = doc.createElement("mark");
      mark.setAttribute("data-color", style.backgroundColor);
      mark.style.backgroundColor = style.backgroundColor;
      style.removeProperty("background-color");
      span.replaceWith(mark);
      mark.append(span);
    }
    if (style.verticalAlign === "super" || style.verticalAlign === "sub") {
      const wrapper = doc.createElement(style.verticalAlign === "super" ? "sup" : "sub");
      style.removeProperty("vertical-align");
      span.replaceWith(wrapper);
      wrapper.append(span);
    }
  }
  // Weight, slant and decoration become semantic tags; a span is kept only for a colour (a styled span would otherwise
  // become an empty text-style mark).
  for (const span of [...body.querySelectorAll<HTMLElement>("span[style]")]) {
    const style = span.style;
    const wrappers: string[] = [];
    if (/^(bold|bolder|[5-9]00)$/.test(style.fontWeight)) wrappers.push("strong");
    if (style.fontStyle === "italic") wrappers.push("em");
    const decoration = `${style.textDecoration} ${style.textDecorationLine}`;
    if (decoration.includes("underline")) wrappers.push("u");
    if (decoration.includes("line-through")) wrappers.push("s");
    for (const property of ["font-weight", "font-style", "text-decoration", "text-decoration-line"]) style.removeProperty(property);
    if (!wrappers.length && style.color) continue;
    const parent = span.parentNode!;
    const next = span.nextSibling;
    let inner: Node = span;
    if (!style.color) {
      const fragment = doc.createDocumentFragment();
      fragment.append(...span.childNodes);
      inner = fragment;
    }
    for (const tag of wrappers) {
      const wrapper = doc.createElement(tag);
      wrapper.append(inner);
      inner = wrapper;
    }
    parent.insertBefore(inner, next);
  }
  for (const element of body.querySelectorAll("[style='']")) element.removeAttribute("style");
  for (const element of body.querySelectorAll("o\\:p, style, meta, title, xml")) element.remove();
  // Spans left without any style carry nothing; unwrap them so they don't become empty text-style marks.
  for (const span of [...body.querySelectorAll("span:not([style])")]) span.replaceWith(...span.childNodes);
  return { html: body.innerHTML, report: { source, dropped: [...new Set(dropped)] } };
}

/** Word writes lists as <p style="mso-list:l0 level2 lfo1"> with the marker as text; make them real lists. */
function rebuildWordLists(body: HTMLElement) {
  const paragraphs = [...body.querySelectorAll<HTMLElement>("p[style*='mso-list']")];
  const done = new Set<HTMLElement>();
  for (const first of paragraphs) {
    if (done.has(first)) continue;
    // One run per Word list (l0, l1, …): a bulleted list followed by a numbered one must stay two lists.
    const listId = (element: Element) => /mso-list:\s*(l\d+)/.exec(element.getAttribute("style") ?? "")?.[1];
    const id = listId(first);
    const run: HTMLElement[] = [];
    let node: Element | null = first;
    while (node instanceof HTMLElement && node.tagName === "P" && listId(node) === id) {
      run.push(node);
      node = node.nextElementSibling;
    }
    const doc = body.ownerDocument;
    const stack: { level: number; list: HTMLElement }[] = [];
    const container = doc.createDocumentFragment();
    for (const paragraph of run) {
      done.add(paragraph);
      const level = Number(/level(\d+)/.exec(paragraph.getAttribute("style") ?? "")?.[1] ?? 1);
      const marker = paragraph.querySelector("span[style*='mso-list:Ignore']")?.textContent?.trim() ?? "";
      paragraph.querySelector("span[style*='mso-list:Ignore']")?.closest("span:not([lang])")?.remove();
      paragraph.querySelector("span[style*='mso-list:Ignore']")?.remove();
      const ordered = /^\(?[0-9a-zA-Z]{1,3}[.)]/.test(marker);
      while (stack.length && stack.at(-1)!.level > level) stack.pop();
      if (!stack.length || stack.at(-1)!.level < level) {
        const list = doc.createElement(ordered ? "ol" : "ul");
        if (stack.length) (stack.at(-1)!.list.lastElementChild ?? stack.at(-1)!.list).append(list);
        else container.append(list);
        stack.push({ level, list });
      }
      const item = doc.createElement("li");
      const p = doc.createElement("p");
      p.append(...paragraph.childNodes);
      item.append(p);
      stack.at(-1)!.list.append(item);
    }
    run[0].replaceWith(container);
    for (const paragraph of run.slice(1)) paragraph.remove();
  }
}

/** Google Docs writes nested items as siblings with aria-level; nest them. */
function nestFlatLists(body: HTMLElement) {
  for (const list of [...body.querySelectorAll<HTMLElement>("ul, ol")]) {
    const items = [...list.children].filter((child): child is HTMLElement => child.tagName === "LI");
    const parents: HTMLElement[] = [];
    for (const item of items) {
      const level = Number(item.getAttribute("aria-level") ?? 1);
      if (level > 1 && parents[level - 2]) {
        const parent = parents[level - 2];
        let nested = [...parent.children].find((child) => child.tagName === list.tagName) as HTMLElement | undefined;
        if (!nested) {
          nested = list.ownerDocument.createElement(list.tagName.toLowerCase());
          parent.append(nested);
        }
        nested.append(item);
      }
      parents[level - 1] = item;
      parents.length = level;
    }
  }
}

/** The normaliser, or the raw paste if it fails: a bug here must never lose what the user pasted (M0 F8). */
export function safeNormalisePastedHtml(html: string): { html: string; report: PasteReport | null } {
  try {
    return normalisePastedHtml(html);
  } catch (error) {
    console.error("Cleaning up pasted content failed; pasting it as it is:", error);
    return { html, report: null };
  }
}
