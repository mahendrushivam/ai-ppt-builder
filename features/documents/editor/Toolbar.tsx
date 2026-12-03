"use client";

import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import {
  AlignCenterIcon,
  AlignJustifyIcon,
  AlignLeftIcon,
  AlignRightIcon,
  BarChart3Icon,
  BaselineIcon,
  BoldIcon,
  HighlighterIcon,
  ImageIcon,
  IndentDecreaseIcon,
  IndentIncreaseIcon,
  ItalicIcon,
  LinkIcon,
  ListChecksIcon,
  ListIcon,
  ListOrderedIcon,
  MinusIcon,
  SeparatorHorizontalIcon,
  StrikethroughIcon,
  SubscriptIcon,
  SuperscriptIcon,
  TableIcon,
  UnderlineIcon,
  UnfoldVerticalIcon,
  type LucideIcon,
} from "lucide-react";
import { type KeyboardEvent, type ReactNode, useRef, useState } from "react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/design-system/components/dropdown-menu";
import { fieldClassName } from "@/design-system/components/field";

const SELECT_CLASS = "h-8 shrink-0 rounded-md border border-input bg-card px-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-ring";
import { ALLOWED_LINK, FONT_FAMILIES, FONT_SIZES, insertBlocks, LINE_SPACINGS } from "../extensions";

const MOD = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+";

export const STYLES = [
  { value: "normal", label: "Normal text", shortcut: `${MOD}Alt+0` },
  { value: "title", label: "Title" },
  { value: "subtitle", label: "Subtitle" },
  { value: "h1", label: "Heading 1", shortcut: `${MOD}Alt+1` },
  { value: "h2", label: "Heading 2", shortcut: `${MOD}Alt+2` },
  { value: "h3", label: "Heading 3", shortcut: `${MOD}Alt+3` },
  { value: "quote", label: "Quote" },
  { value: "caption", label: "Caption" },
] as const;
type Style = (typeof STYLES)[number]["value"];

const TEXT_COLORS = [
  { value: null, label: "Automatic" },
  { value: "#111827", label: "Black" },
  { value: "#4250d5", label: "Indigo" },
  { value: "#c2410c", label: "Orange" },
  { value: "#b91c1c", label: "Red" },
  { value: "#15803d", label: "Green" },
  { value: "#0369a1", label: "Blue" },
  { value: "#6b7280", label: "Grey" },
] as const;
const HIGHLIGHTS = [
  { value: null, label: "None" },
  { value: "#fff3a3", label: "Yellow" },
  { value: "#bbf7d0", label: "Green" },
  { value: "#bfdbfe", label: "Blue" },
  { value: "#fbcfe8", label: "Pink" },
] as const;

function currentStyle(editor: Editor): Style {
  if (editor.isActive("heading", { level: 1 })) return "h1";
  if (editor.isActive("heading", { level: 2 })) return "h2";
  if (editor.isActive("heading", { level: 3 })) return "h3";
  if (editor.isActive("blockquote")) return "quote";
  const variant = editor.getAttributes("paragraph").variant as string | null;
  return variant === "title" || variant === "subtitle" || variant === "caption" ? variant : "normal";
}

export function applyStyle(editor: Editor, style: Style) {
  const chain = editor.chain().focus();
  if (editor.isActive("blockquote") && style !== "quote") chain.lift("blockquote");
  switch (style) {
    case "h1":
    case "h2":
    case "h3":
      chain.setHeading({ level: Number(style[1]) as 1 | 2 | 3 }).run();
      return;
    case "quote":
      chain.setParagraph().updateAttributes("paragraph", { variant: null }).setBlockquote().run();
      return;
    case "normal":
      chain.setParagraphVariant(null).run();
      return;
    default:
      chain.setParagraphVariant(style).run();
  }
}

type ToolbarProps = {
  editor: Editor;
  onInsertImage: () => void;
  onInsertChart: () => void;
};

/** The formatting toolbar (mock P3-02): one tab stop, arrow keys move between controls (role="toolbar"). */
export function Toolbar({ editor, onInsertImage, onInsertChart }: ToolbarProps) {
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      style: currentStyle(current),
      font: (current.getAttributes("textStyle").fontFamily as string | undefined) ?? "",
      size: String(current.getAttributes("textStyle").fontSize ?? "").replace("pt", ""),
      bold: current.isActive("bold"),
      italic: current.isActive("italic"),
      underline: current.isActive("underline"),
      strike: current.isActive("strike"),
      sub: current.isActive("subscript"),
      sup: current.isActive("superscript"),
      align: (["left", "center", "right", "justify"] as const).find((align) => current.isActive({ textAlign: align })) ?? "left",
      bullet: current.isActive("bulletList"),
      ordered: current.isActive("orderedList"),
      task: current.isActive("taskList"),
      link: current.isActive("link"),
      inTable: current.isActive("table"),
    }),
  });
  const toolbarRef = useRef<HTMLDivElement>(null);
  const run = (callback: (chain: ReturnType<Editor["chain"]>) => ReturnType<Editor["chain"]>) => callback(editor.chain().focus()).run();

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    if ((event.target as HTMLElement).tagName === "SELECT") return;
    const controls = [...(toolbarRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled), select") ?? [])];
    const index = controls.indexOf(document.activeElement as HTMLElement);
    if (index === -1) return;
    event.preventDefault();
    controls[(index + (event.key === "ArrowRight" ? 1 : controls.length - 1)) % controls.length].focus();
  };

  return (
    <div
      ref={toolbarRef}
      role="toolbar"
      aria-label="Formatting"
      onKeyDown={onKeyDown}
      className="doc-print-chrome flex min-h-[46px] flex-wrap items-center gap-0.5 border-b border-border bg-card px-2 py-1"
    >
      <select aria-label="Paragraph style" value={state.style} onChange={(event) => applyStyle(editor, event.target.value as Style)} className={`${SELECT_CLASS} w-32`}>
        {STYLES.map((style) => (
          <option key={style.value} value={style.value}>
            {style.label}
          </option>
        ))}
      </select>
      <select
        aria-label="Font"
        value={state.font}
        onChange={(event) => run((chain) => (event.target.value ? chain.setFontFamily(event.target.value) : chain.unsetFontFamily()))}
        className={`${SELECT_CLASS} ml-1.5 w-40`}
      >
        <option value="">Theme font</option>
        {FONT_FAMILIES.map((font) => (
          <option key={font.value} value={font.value}>
            {font.label}
          </option>
        ))}
      </select>
      <select
        aria-label="Font size"
        value={state.size}
        onChange={(event) => run((chain) => (event.target.value ? chain.setFontSize(`${event.target.value}pt`) : chain.unsetFontSize()))}
        className={`${SELECT_CLASS} ml-1.5 w-[4.5rem]`}
      >
        <option value="">Auto</option>
        {FONT_SIZES.map((size) => (
          <option key={size} value={String(size)}>
            {size}
          </option>
        ))}
      </select>
      <Separator />
      <ToggleButton Icon={BoldIcon} label={`Bold (${MOD}B)`} active={state.bold} onClick={() => run((chain) => chain.toggleBold())} />
      <ToggleButton Icon={ItalicIcon} label={`Italic (${MOD}I)`} active={state.italic} onClick={() => run((chain) => chain.toggleItalic())} />
      <ToggleButton Icon={UnderlineIcon} label={`Underline (${MOD}U)`} active={state.underline} onClick={() => run((chain) => chain.toggleUnderline())} />
      <ToggleButton Icon={StrikethroughIcon} label="Strikethrough" active={state.strike} onClick={() => run((chain) => chain.toggleStrike())} />
      <ToggleButton Icon={SubscriptIcon} label={`Subscript (${MOD},)`} active={state.sub} onClick={() => run((chain) => chain.toggleMark("subscript"))} />
      <ToggleButton Icon={SuperscriptIcon} label={`Superscript (${MOD}.)`} active={state.sup} onClick={() => run((chain) => chain.toggleMark("superscript"))} />
      <Swatches
        Icon={BaselineIcon}
        label="Text colour"
        options={TEXT_COLORS}
        onPick={(color) => run((chain) => (color ? chain.setColor(color) : chain.unsetColor()))}
      />
      <Swatches
        Icon={HighlighterIcon}
        label="Highlight"
        options={HIGHLIGHTS}
        onPick={(color) => run((chain) => (color ? chain.setHighlight({ color }) : chain.unsetHighlight()))}
      />
      <Separator />
      {(
        [
          ["left", AlignLeftIcon, "Align left"],
          ["center", AlignCenterIcon, "Centre"],
          ["right", AlignRightIcon, "Align right"],
          ["justify", AlignJustifyIcon, "Justify"],
        ] as const
      ).map(([align, Icon, label]) => (
        <ToggleButton key={align} Icon={Icon} label={label} active={state.align === align} onClick={() => run((chain) => chain.setTextAlign(align))} />
      ))}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger className={iconButtonClass(false)} aria-label="Line spacing" title="Line spacing">
          <UnfoldVerticalIcon aria-hidden className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {LINE_SPACINGS.map((value) => (
            <DropdownMenuItem key={value} className="cursor-pointer" onSelect={() => run((chain) => chain.setLineSpacing(value))}>
              {value.toFixed(value === 1.15 ? 2 : 1)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <Separator />
      <ToggleButton Icon={ListIcon} label="Bulleted list" active={state.bullet} onClick={() => run((chain) => chain.toggleBulletList())} />
      <ToggleButton Icon={ListOrderedIcon} label="Numbered list" active={state.ordered} onClick={() => run((chain) => chain.toggleOrderedList())} />
      <ToggleButton Icon={ListChecksIcon} label="Checklist" active={state.task} onClick={() => run((chain) => chain.toggleTaskList())} />
      <ToggleButton Icon={IndentDecreaseIcon} label="Decrease indent" onClick={() => run((chain) => chain.outdent())} />
      <ToggleButton Icon={IndentIncreaseIcon} label="Increase indent" onClick={() => run((chain) => chain.indent())} />
      <Separator />
      <LinkButton editor={editor} active={state.link} />
      <ToggleButton Icon={ImageIcon} label="Insert image" onClick={onInsertImage} text="Image" />
      <ToggleButton Icon={BarChart3Icon} label="Insert chart" onClick={onInsertChart} text="Chart" />
      <ToggleButton Icon={TableIcon} label="Insert table" disabled={state.inTable} onClick={() => insertTable(editor)} text="Table" />
      <ToggleButton Icon={SeparatorHorizontalIcon} label={`Page break (${MOD}Enter)`} onClick={() => run((chain) => chain.setPageBreak())} />
      <ToggleButton Icon={MinusIcon} label="Horizontal line" onClick={() => run((chain) => chain.setHorizontalRule())} />
    </div>
  );
}

/** A 3 × 3 table with a header row, after a selected figure rather than in its place. */
function insertTable(editor: Editor) {
  const cell = (type: string) => ({ type, content: [{ type: "paragraph" }] });
  const row = (type: string) => ({ type: "tableRow", content: [cell(type), cell(type), cell(type)] });
  if (!insertBlocks(editor, { type: "table", content: [row("tableHeader"), row("tableCell"), row("tableCell")] })) return;
  // Put the cursor in the first header cell.
  let first = -1;
  editor.state.doc.descendants((node, pos) => {
    if (first === -1 && node.type.name === "tableHeader" && pos < editor.state.selection.from) first = pos;
  });
  if (first >= 0) editor.commands.setTextSelection(first + 2);
}

const iconButtonClass = (active: boolean) =>
  `inline-flex h-8 min-w-8 shrink-0 cursor-pointer items-center justify-center gap-1 rounded-md px-1.5 text-[13px] font-medium transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-40 ${active ? "bg-primary/10 text-primary" : "text-foreground"}`;

function ToggleButton({ Icon, label, active, onClick, disabled, text }: { Icon: LucideIcon; label: string; active?: boolean; onClick: () => void; disabled?: boolean; text?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active === undefined ? undefined : active}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={iconButtonClass(Boolean(active))}
    >
      <Icon aria-hidden className="size-4" />
      {text}
    </button>
  );
}

function Separator() {
  return <span aria-hidden className="mx-1 h-5 w-px shrink-0 bg-border" />;
}

function Swatches({ Icon, label, options, onPick }: { Icon: LucideIcon; label: string; options: readonly { value: string | null; label: string }[]; onPick: (color: string | null) => void }) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger className={iconButtonClass(false)} aria-label={label} title={label}>
        <Icon aria-hidden className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-44">
        {options.map((option) => (
          <DropdownMenuItem key={option.label} className="cursor-pointer" onSelect={() => onPick(option.value)}>
            <span aria-hidden className="size-4 rounded border border-border" style={{ background: option.value ?? "transparent" }} />
            {option.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The link editor (mock P3-07 cell 11): only web and e-mail links, checked here and again by the server. */
function LinkButton({ editor, active }: { editor: Editor; active: boolean }): ReactNode {
  const [open, setOpen] = useState(false);
  const [href, setHref] = useState("");
  const [error, setError] = useState<string | null>(null);
  const openEditor = () => {
    setHref((editor.getAttributes("link").href as string | undefined) ?? "");
    setError(null);
    setOpen(true);
  };
  const apply = () => {
    const value = href.trim();
    const withScheme = value && !/^[a-z][a-z0-9+.-]*:/i.test(value) ? (value.includes("@") && !value.includes("/") ? `mailto:${value}` : `https://${value}`) : value;
    if (!ALLOWED_LINK.test(withScheme)) {
      setError("Links must start with https://, http:// or mailto:");
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: withScheme }).run();
    setOpen(false);
  };
  return (
    <span className="relative">
      <button type="button" aria-label={`Link (${MOD}K)`} title={`Link (${MOD}K)`} aria-pressed={active} aria-expanded={open} onMouseDown={(event) => event.preventDefault()} onClick={openEditor} className={iconButtonClass(active)} data-link-button="">
        <LinkIcon aria-hidden className="size-4" />
      </button>
      {open && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            apply();
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setOpen(false);
              editor.commands.focus();
            }
          }}
          className="absolute top-9 left-0 z-30 w-80 rounded-lg border border-border bg-card p-2.5 shadow-lg"
        >
          <label className="mb-1 block text-xs font-medium" htmlFor="doc-link-href">
            Link address
          </label>
          <div className="flex gap-1.5">
            <input
              id="doc-link-href"
              autoFocus
              value={href}
              onChange={(event) => setHref(event.target.value)}
              aria-invalid={error !== null}
              aria-describedby={error ? "doc-link-error" : undefined}
              placeholder="https://…"
              className={`${fieldClassName} h-8`}
            />
            <button type="submit" className="h-8 rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground">
              Apply
            </button>
          </div>
          {error && (
            <p id="doc-link-error" className="mt-1.5 text-xs text-destructive">
              {error}
            </p>
          )}
          {active && (
            <button
              type="button"
              className="mt-2 text-xs text-muted-foreground underline"
              onClick={() => {
                editor.chain().focus().extendMarkRange("link").unsetLink().run();
                setOpen(false);
              }}
            >
              Remove link
            </button>
          )}
        </form>
      )}
    </span>
  );
}
