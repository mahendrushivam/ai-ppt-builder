import type { Metadata } from "next";
import { DocumentEditorPage } from "@/features/documents/editor/DocumentEditorPage";

export const metadata: Metadata = { title: "Document" };

export default async function DocumentPage({ params }: PageProps<"/documents/[documentId]">) {
  const { documentId } = await params;
  return <DocumentEditorPage documentId={documentId} />;
}
