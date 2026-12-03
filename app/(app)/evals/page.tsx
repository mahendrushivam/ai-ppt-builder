import type { Metadata } from "next";
import { EvalDashboard } from "@/features/evals/components/EvalDashboard";
import { readJudges } from "@/evals/config";
import { getCurrentUser } from "@/services/auth/current-user";
import { getAiConfig } from "@/services/ai/providers/config";
import { getDb } from "@/services/db/client";
import { evalRunOptions } from "@/services/evals/options";
import { listRunsFor, readRunFor } from "@/services/evals/runs";

export const metadata: Metadata = { title: "Model evaluation" };

/**
 * Model evaluation (Phase 2, M6): every evaluation run, for every signed-in user (the data is synthetic). The latest
 * run is shown unless `?run=` picks another.
 */
export default async function EvalsPage({ searchParams }: PageProps<"/evals">) {
  const user = await getCurrentUser();
  if (!user) return null; // the layout redirects to sign-in
  const db = getDb();
  const { run } = await searchParams;
  const runs = await listRunsFor(db, user.id);
  const selectedId = (typeof run === "string" ? run : null) ?? runs[0]?.id ?? null;
  const detail = selectedId ? await readRunFor(db, selectedId, user.id) : null;

  let judges = { judge: "gemini:gemini-3.8-flash", altJudge: "groq:openai/gpt-oss-120b" };
  let defaultModel: string | null = null;
  try {
    const read = readJudges();
    judges = { judge: read.judge.key, altJudge: read.altJudge.key };
    defaultModel = getAiConfig().defaultModel.key;
  } catch (error) {
    console.error("The evaluation settings are invalid:", error);
  }

  return <EvalDashboard initialRuns={runs} initialDetail={detail} options={evalRunOptions(judges)} defaultModel={defaultModel} />;
}
