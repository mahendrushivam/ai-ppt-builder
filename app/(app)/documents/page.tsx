import type { Metadata } from "next";
import { DocumentsList } from "@/features/documents/components/DocumentsList";

export const metadata: Metadata = { title: "Documents" };

export default function DocumentsPage() {
  return <DocumentsList />;
}
