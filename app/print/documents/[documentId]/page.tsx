import { GeistSansNonVariable } from "geist/font/sans-non-variable";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { PrintDocument } from "@/features/documents/render/PrintDocument";
import { getCurrentUser } from "@/services/auth/current-user";
import { getDb } from "@/services/db/client";
import { getDocument } from "@/services/db/documents-store";
import { verifyPrintToken } from "@/services/pdf/token";

/**
 * The print page (P3-M6): what the PDF worker's Chromium opens (with a print token, D39) and what "Print…" opens in
 * the browser (with the session). Anyone else gets a 404. Its title is the document's, which becomes the PDF's title.
 */
const loadPrintable = cache(async (documentId: string, token: string | null) => {
  const claims = verifyPrintToken(token);
  const userId = claims && claims.documentId === documentId ? claims.userId : ((await getCurrentUser())?.id ?? null);
  if (!userId) return null;
  const stored = await getDocument(getDb(), userId, documentId);
  return stored ? { document: stored.document, token: claims ? token : null } : null;
});

const tokenOf = (query: Record<string, string | string[] | undefined>) => (typeof query.token === "string" ? query.token : null);

export async function generateMetadata({ params, searchParams }: PageProps<"/print/documents/[documentId]">): Promise<Metadata> {
  const printable = await loadPrintable((await params).documentId, tokenOf(await searchParams));
  return { title: { absolute: printable?.document.title ?? "Print" }, robots: { index: false } };
}

export default async function PrintDocumentPage({ params, searchParams }: PageProps<"/print/documents/[documentId]">) {
  const query = await searchParams;
  const printable = await loadPrintable((await params).documentId, tokenOf(query));
  if (!printable) notFound();
  return <PrintDocument document={printable.document} token={printable.token} uiFontFamily={GeistSansNonVariable.style.fontFamily} autoprint={query.autoprint === "1"} />;
}
