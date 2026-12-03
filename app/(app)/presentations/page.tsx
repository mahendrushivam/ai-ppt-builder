import type { Metadata } from "next";
import { AllPresentations } from "@/features/decks/components/AllPresentations";

export const metadata: Metadata = { title: "All presentations" };

export default async function PresentationsPage({ searchParams }: PageProps<"/presentations">) {
  const { search } = await searchParams;
  return <AllPresentations focusSearch={search === "1"} />;
}
