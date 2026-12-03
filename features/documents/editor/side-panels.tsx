"use client";

import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { XIcon } from "lucide-react";
import type { ReactNode } from "react";
import { fieldClassName } from "@/design-system/components/field";
import { DOCUMENT_LIMITS } from "../limits";
import type { DocSettings } from "../types";

export function PanelFrame({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <aside aria-label={title} className="doc-print-chrome flex w-[340px] shrink-0 flex-col border-l border-border bg-card">
      <div className="flex h-12 items-center gap-2 border-b border-border px-4">
        <h2 className="text-sm font-semibold">{title}</h2>
        <button type="button" onClick={onClose} aria-label={`Close ${title.toLowerCase()}`} className="ml-auto rounded-md p-1 hover:bg-accent">
          <XIcon aria-hidden className="size-4" />
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">{children}</div>
    </aside>
  );
}

type Heading = { level: number; text: string; pos: number; variant?: string };

/** Headings of the document (and its title), for navigation (mock P3-02 note 6). */
export function OutlinePane({ editor, words, pages }: { editor: Editor; words: number; pages: number }) {
  const headings = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      const found: Heading[] = [];
      current.state.doc.forEach((node, offset) => {
        if (node.type.name === "heading") found.push({ level: node.attrs.level as number, text: node.textContent, pos: offset });
        else if (node.type.name === "paragraph" && node.attrs.variant === "title") found.push({ level: 0, text: node.textContent, pos: offset, variant: "title" });
      });
      return found;
    },
    equalityFn: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  });
  return (
    <nav aria-label="Outline" className="doc-print-chrome hidden w-[232px] shrink-0 flex-col border-r border-border bg-card px-3 py-3.5 lg:flex">
      <h2 className="px-1.5 pb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Outline</h2>
      <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto">
        {headings.length === 0 && <li className="px-2 text-xs leading-relaxed text-muted-foreground">Headings you add appear here.</li>}
        {headings.map((heading) => (
          <li key={heading.pos}>
            <button
              type="button"
              onClick={() => {
                editor.chain().focus().setTextSelection(heading.pos + 1).run();
                (editor.view.nodeDOM(heading.pos) as HTMLElement | null)?.scrollIntoView({ block: "center", behavior: "smooth" });
              }}
              className={`block w-full truncate rounded-md py-1.5 pr-2 text-left text-[13px] hover:bg-accent ${heading.level === 0 ? "pl-2 font-semibold" : heading.level === 1 ? "pl-2" : heading.level === 2 ? "pl-5 text-muted-foreground" : "pl-8 text-xs text-muted-foreground"}`}
            >
              {heading.text || "(empty heading)"}
            </button>
          </li>
        ))}
      </ul>
      <dl className="mt-2 grid grid-cols-[1fr_auto] gap-y-1 border-t border-border px-1.5 pt-3 text-xs text-muted-foreground">
        <dt>Pages</dt>
        <dd className="font-semibold text-foreground">
          {pages} of {DOCUMENT_LIMITS.pages} max
        </dd>
        <dt>Words</dt>
        <dd className="font-semibold text-foreground">{words.toLocaleString()}</dd>
        <dt>Reading time</dt>
        <dd className="font-semibold text-foreground">{Math.max(1, Math.round(words / 230))} min</dd>
      </dl>
    </nav>
  );
}

/** Page setup (mock P3-05): paper, orientation, margins, header and footer. The editor and the PDF use the same values. */
export function PageSetupPanel({ settings, onChange, onClose }: { settings: DocSettings; onChange: (settings: DocSettings) => void; onClose: () => void }) {
  const choice = <K extends "pageSize" | "orientation" | "margins">(key: K, label: string, options: readonly [DocSettings[K], string][]) => (
    <fieldset>
      <legend className="mb-1.5 text-xs font-semibold text-muted-foreground">{label}</legend>
      <div className="grid auto-cols-fr grid-flow-col overflow-hidden rounded-md border border-input">
        {options.map(([value, text]) => (
          <label key={String(value)} className={`cursor-pointer border-r border-border px-2 py-1.5 text-center text-xs last:border-r-0 has-checked:bg-primary/10 has-checked:font-semibold has-checked:text-primary has-focus-visible:outline-2 has-focus-visible:outline-ring`}>
            <input type="radio" className="sr-only" name={key} checked={settings[key] === value} onChange={() => onChange({ ...settings, [key]: value })} />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  );
  const text = (id: string, label: string, value: string, set: (value: string) => DocSettings) => (
    <label className="block text-xs" htmlFor={id}>
      <span className="mb-1 block text-muted-foreground">{label}</span>
      <input id={id} value={value} maxLength={DOCUMENT_LIMITS.headerFooterText} onChange={(event) => onChange(set(event.target.value))} className={`${fieldClassName} h-8`} />
    </label>
  );
  return (
    <PanelFrame title="Page setup" onClose={onClose}>
      {choice("pageSize", "Paper size", [
        ["A4", "A4 · 210 × 297 mm"],
        ["Letter", "Letter · 8.5 × 11 in"],
      ])}
      {choice("orientation", "Orientation", [
        ["portrait", "Portrait"],
        ["landscape", "Landscape"],
      ])}
      {choice("margins", "Margins", [
        ["normal", "Normal 2.54 cm"],
        ["narrow", "Narrow 1.27 cm"],
        ["wide", "Wide 5.08 cm"],
      ])}
      <fieldset className="space-y-2">
        <legend className="mb-1.5 text-xs font-semibold text-muted-foreground">Header</legend>
        <div className="grid grid-cols-2 gap-2">
          {text("doc-header-left", "Left", settings.header.left, (left) => ({ ...settings, header: { ...settings.header, left } }))}
          {text("doc-header-right", "Right", settings.header.right, (right) => ({ ...settings, header: { ...settings.header, right } }))}
        </div>
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={settings.header.skipFirstPage} onChange={(event) => onChange({ ...settings, header: { ...settings.header, skipFirstPage: event.target.checked } })} />
          Not on the first page
        </label>
      </fieldset>
      <fieldset className="space-y-2">
        <legend className="mb-1.5 text-xs font-semibold text-muted-foreground">Footer</legend>
        {text("doc-footer-left", "Left", settings.footer.left, (left) => ({ ...settings, footer: { ...settings.footer, left } }))}
        <label className="block text-xs" htmlFor="doc-page-numbers">
          <span className="mb-1 block text-muted-foreground">Page numbers</span>
          <select id="doc-page-numbers" value={settings.footer.pageNumbers} onChange={(event) => onChange({ ...settings, footer: { ...settings.footer, pageNumbers: event.target.value as DocSettings["footer"]["pageNumbers"] } })} className={`${fieldClassName} h-8`}>
            <option value="n-of-total">Page 1 of 4</option>
            <option value="n">1</option>
            <option value="none">None</option>
          </select>
        </label>
      </fieldset>
      <p className="rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-primary">The editor and the PDF use the same page size, margins and styles.</p>
    </PanelFrame>
  );
}
