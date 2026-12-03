import { HomePage } from "@/features/decks/components/HomePage";

export default async function Home({ searchParams }: PageProps<"/">) {
  const { new: startNew } = await searchParams;
  return <HomePage focusPrompt={startNew === "1"} />;
}
