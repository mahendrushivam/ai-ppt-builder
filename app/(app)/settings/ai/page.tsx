import type { Metadata } from "next";
import { AiProviderSettings } from "@/features/settings/components/AiProviderSettings";

export const metadata: Metadata = { title: "AI providers and models" };

export default function AiProviderSettingsPage() {
  return <AiProviderSettings />;
}
