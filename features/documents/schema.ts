import { getSchema, type JSONContent } from "@tiptap/core";
import { Node as ProseMirrorNode, type Schema } from "@tiptap/pm/model";
import { z } from "zod";
import { chartFields, chartShapeIssues, LIMITS } from "@/features/deck/utils/schema";
import {
  ALLOWED_LINK,
  ASSET_ID_PATTERN,
  documentExtensions,
  FIGURE_ALIGNS,
  FIGURE_WIDTHS,
  FONT_FAMILIES,
  LINE_SPACINGS,
  PARAGRAPH_VARIANTS,
  TEXT_ALIGNS,
} from "./extensions";
import { DOCUMENT_LIMITS } from "./limits";

/*
 * Documents are untrusted JSON (D4, D30): every save and every read is checked here. Structure is checked by
 * ProseMirror itself, with the schema built from the SAME extension list the editor uses, so unknown nodes, marks and
 * misplaced content fail exactly as they would in the editor. Attribute VALUES are then checked against an allowlist,
 * because ProseMirror copies attributes as given: links, assets, colours, fonts, sizes, tables and charts (with the
 * slide chart rules).
 */

export const DOCUMENT_ID_PATTERN = /^doc_[a-z0-9]{12}$/;
export const PAGE_SIZES = ["A4", "Letter"] as const;

const headerText = z.string().max(DOCUMENT_LIMITS.headerFooterText);

export const documentSettingsSchema = z.object({
  /** Review 3: A4 by default. */
  pageSize: z.enum(PAGE_SIZES).default("A4"),
  orientation: z.enum(["portrait", "landscape"]).default("portrait"),
  margins: z.enum(["normal", "narrow", "wide"]).default("normal"),
  header: z.object({ left: headerText.default(""), right: headerText.default(""), skipFirstPage: z.boolean().default(true) }).prefault({}),
  footer: z.object({ left: headerText.default(""), pageNumbers: z.enum(["none", "n", "n-of-total"]).default("n-of-total") }).prefault({}),
});

export const documentSchema = z.object({
  id: z.string().regex(DOCUMENT_ID_PATTERN),
  title: z.string().trim().min(1).max(DOCUMENT_LIMITS.title),
  settings: documentSettingsSchema.prefault({}),
  content: z.record(z.string(), z.unknown()),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

let cachedSchema: Schema | null = null;
/** The ProseMirror schema of documents (the editor's own). */
export function documentProseMirrorSchema(): Schema {
  cachedSchema ??= getSchema(documentExtensions());
  return cachedSchema;
}

/** Hex, rgb()/rgba() or a plain colour name ("yellow"): values that can't carry anything else into a style. */
const COLOR = /^(#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d+)\s*)?\)|[a-z]{3,20})$/i;
/** Pasted HTML parses unset styles as "" (M3 finding): empty means "not set". */
const isSet = (value: unknown) => value !== null && value !== undefined && value !== "";
const FONT_VALUES = new Set<string>(FONT_FAMILIES.map((font) => font.value));
const chartDataSchema = z.object(chartFields);

type Counts = { images: number; charts: number; tables: number };

/** Problems with one node's attributes and marks, as messages naming the path. */
function attributeIssues(node: JSONContent, path: string, counts: Counts): string[] {
  const issues: string[] = [];
  const attrs = node.attrs ?? {};
  const oneOf = (name: string, allowed: readonly unknown[], nullable = true) => {
    const value = attrs[name];
    if ((value === null || value === undefined) && nullable) return;
    if (!allowed.includes(value)) issues.push(`${path}.attrs.${name} must be one of ${allowed.join(", ")}`);
  };
  const text = (name: string, max: number) => {
    const value = attrs[name];
    if (value !== null && value !== undefined && (typeof value !== "string" || value.length > max)) issues.push(`${path}.attrs.${name} must be text of at most ${max} characters`);
  };
  const int = (name: string, min: number, max: number) => {
    const value = attrs[name];
    if (value !== null && value !== undefined && !(Number.isInteger(value) && (value as number) >= min && (value as number) <= max)) issues.push(`${path}.attrs.${name} must be a whole number from ${min} to ${max}`);
  };

  switch (node.type) {
    case "text":
      if ((node.text ?? "").length > DOCUMENT_LIMITS.textNode) issues.push(`${path} is longer than ${DOCUMENT_LIMITS.textNode} characters`);
      break;
    case "paragraph":
    case "heading":
      oneOf("variant", PARAGRAPH_VARIANTS);
      oneOf("textAlign", TEXT_ALIGNS);
      oneOf("lineSpacing", LINE_SPACINGS);
      int("indent", 0, DOCUMENT_LIMITS.indent);
      if (node.type === "heading") int("level", 1, 3);
      break;
    case "orderedList":
      int("start", 1, 9999);
      break;
    case "table": {
      counts.tables += 1;
      const rows = node.content ?? [];
      if (rows.length > DOCUMENT_LIMITS.tableRows) issues.push(`${path} has more than ${DOCUMENT_LIMITS.tableRows} rows`);
      const columns = Math.max(0, ...rows.map((row) => (row.content ?? []).reduce((sum, cell) => sum + Number(cell.attrs?.colspan ?? 1), 0)));
      if (columns > DOCUMENT_LIMITS.tableColumns) issues.push(`${path} has more than ${DOCUMENT_LIMITS.tableColumns} columns`);
      break;
    }
    case "tableCell":
    case "tableHeader": {
      int("colspan", 1, DOCUMENT_LIMITS.cellSpan);
      int("rowspan", 1, DOCUMENT_LIMITS.cellSpan);
      const widths = attrs.colwidth;
      if (widths !== null && widths !== undefined && !(Array.isArray(widths) && widths.every((width) => Number.isInteger(width) && width >= 10 && width <= 2000))) {
        issues.push(`${path}.attrs.colwidth must be a list of widths in pixels`);
      }
      break;
    }
    case "image":
      counts.images += 1;
      if (typeof attrs.assetId !== "string" || !ASSET_ID_PATTERN.test(attrs.assetId)) issues.push(`${path}.attrs.assetId must be an image in your account`);
      text("alt", DOCUMENT_LIMITS.alt);
      text("caption", DOCUMENT_LIMITS.caption);
      oneOf("width", FIGURE_WIDTHS, false);
      oneOf("align", FIGURE_ALIGNS, false);
      if (typeof attrs.decorative !== "boolean") issues.push(`${path}.attrs.decorative must be true or false`);
      break;
    case "chart": {
      counts.charts += 1;
      const data = chartDataSchema.safeParse({ chartType: attrs.chartType, categories: attrs.categories, series: attrs.series });
      if (!data.success) issues.push(`${path} chart data is invalid: ${z.prettifyError(data.error).replaceAll("\n", " ")}`);
      else issues.push(...chartShapeIssues(data.data).map((message) => `${path}: ${message}`));
      text("title", LIMITS.chartTitle);
      text("caption", DOCUMENT_LIMITS.caption);
      oneOf("width", FIGURE_WIDTHS, false);
      oneOf("align", FIGURE_ALIGNS, false);
      break;
    }
  }

  for (const [index, mark] of (node.marks ?? []).entries()) {
    const markPath = `${path}.marks[${index}]`;
    const markAttrs = mark.attrs ?? {};
    if (mark.type === "link") {
      const href = markAttrs.href;
      if (typeof href !== "string" || href.length > DOCUMENT_LIMITS.href || !ALLOWED_LINK.test(href)) issues.push(`${markPath}: links must start with https://, http:// or mailto:`);
    }
    if (mark.type === "textStyle") {
      if (isSet(markAttrs.color) && !(typeof markAttrs.color === "string" && COLOR.test(markAttrs.color))) issues.push(`${markPath}.color is not a colour`);
      if (isSet(markAttrs.fontFamily) && !FONT_VALUES.has(markAttrs.fontFamily)) issues.push(`${markPath}.fontFamily is not one of the document fonts`);
      if (isSet(markAttrs.fontSize)) {
        const size = /^(\d{1,2}(\.\d)?)pt$/.exec(String(markAttrs.fontSize));
        if (!size || Number(size[1]) < 8 || Number(size[1]) > 72) issues.push(`${markPath}.fontSize must be 8–72 pt`);
      }
    }
    if (mark.type === "highlight" && isSet(markAttrs.color) && !(typeof markAttrs.color === "string" && COLOR.test(markAttrs.color))) {
      issues.push(`${markPath}.color is not a colour`);
    }
  }

  for (const [index, child] of (node.content ?? []).entries()) issues.push(...attributeIssues(child, `${path}.content[${index}]`, counts));
  return issues;
}

export type ContentCheck = { ok: true; content: JSONContent; counts: Counts } | { ok: false; issues: string[] };

/**
 * Checks document content and returns it normalised (ProseMirror's own JSON: unknown attributes dropped, defaults
 * filled in). Fails with readable issues, at most 20.
 */
export function checkContent(input: unknown): ContentCheck {
  let node: ProseMirrorNode;
  try {
    node = ProseMirrorNode.fromJSON(documentProseMirrorSchema(), input);
    node.check();
  } catch (error) {
    return { ok: false, issues: [`content: ${error instanceof Error ? error.message : "is not a document"}`] };
  }
  if (node.type.name !== "doc") return { ok: false, issues: ["content must be a document"] };
  // Plain JSON: ProseMirror's attribute objects have a null prototype, which React can't pass to client components.
  const content = JSON.parse(JSON.stringify(node.toJSON())) as JSONContent;
  const counts: Counts = { images: 0, charts: 0, tables: 0 };
  const issues = attributeIssues(content, "content", counts);
  if (counts.images > DOCUMENT_LIMITS.images) issues.push(`A document can have at most ${DOCUMENT_LIMITS.images} images.`);
  if (counts.charts > DOCUMENT_LIMITS.charts) issues.push(`A document can have at most ${DOCUMENT_LIMITS.charts} charts.`);
  return issues.length ? { ok: false, issues: issues.slice(0, 20) } : { ok: true, content, counts };
}

export type DocumentCheck = { ok: true; doc: z.infer<typeof documentSchema> & { content: JSONContent } } | { ok: false; message: string };

/** The whole document: envelope (zod) and content (ProseMirror + allowlist). */
export function parseDocument(input: unknown): DocumentCheck {
  const envelope = documentSchema.safeParse(input);
  if (!envelope.success) return { ok: false, message: z.prettifyError(envelope.error).slice(0, 500) };
  const content = checkContent(envelope.data.content);
  if (!content.ok) return { ok: false, message: content.issues.join("\n").slice(0, 1500) };
  return { ok: true, doc: { ...envelope.data, content: content.content } };
}
