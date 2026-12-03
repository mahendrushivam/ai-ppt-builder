"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { documentsApi } from "@/services/documents/api";
import { newDocument } from "../utils/create";

/** Creates a blank A4 document on the server and opens it (sidebar and Documents page). */
export function useCreateDocument() {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const create = useCallback(async () => {
    setCreating(true);
    setError(null);
    const document = newDocument();
    const result = await documentsApi.create(document);
    setCreating(false);
    if (result.ok) router.push(`/documents/${document.id}`);
    else setError("message" in result ? result.message : "The document couldn't be created. Try again.");
  }, [router]);
  return { create, creating, error, clearError: () => setError(null) };
}
