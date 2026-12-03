import type { JSONContent } from "@tiptap/core";
import type { z } from "zod";
import type { documentSchema, documentSettingsSchema } from "./schema";

export type DocSettings = z.infer<typeof documentSettingsSchema>;
/** A document as saved: title, page settings and the ProseMirror content (validated by `documentSchema`). */
export type Doc = Omit<z.infer<typeof documentSchema>, "content"> & { content: JSONContent };

/** What the documents list shows for one document (metadata only, D34). */
export type DocumentSummary = {
  id: string;
  title: string;
  excerpt: string;
  wordCount: number;
  pageEstimate: number;
  stats: DocumentStats;
  preview: JSONContent[];
  version: number;
  createdAt: string;
  updatedAt: string;
  createdBy: { id: string; name: string } | null;
};

export type DocumentStats = { images: number; charts: number; tables: number };
