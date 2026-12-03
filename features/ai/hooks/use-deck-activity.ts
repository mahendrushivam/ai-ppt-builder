import { useEffect, useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { fetchPastRuns, type PastRun } from "@/services/ai/api/api";
import { type ActivityRun, useActivityStore } from "./use-activity-store";

type PastRunsState = { status: "loading" } | { status: "loaded"; runs: PastRun[] } | { status: "failed"; message: string };

/**
 * The AI runs of one deck for the Activity view, newest first: the runs started in this tab, live,
 * merged with the ones the server logged (earlier sessions, other tabs). A run known to both is
 * shown live, since this tab received every one of its steps as it happened.
 */
export function useDeckActivity(deckId: string) {
  const live = useActivityStore(useShallow((state) => state.runs.filter((run) => run.deckId === deckId)));
  const [past, setPast] = useState<PastRunsState>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    void fetchPastRuns(deckId, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setPast(result.ok ? { status: "loaded", runs: result.runs } : { status: "failed", message: result.message });
    });
    return () => controller.abort();
  }, [deckId]);

  const runs = useMemo(() => {
    const liveIds = new Set(live.map((run) => run.id));
    const logged = past.status === "loaded" ? past.runs.filter((run) => !liveIds.has(run.id)).map((run) => fromPastRun(deckId, run)) : [];
    return [...live, ...logged].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  }, [live, past, deckId]);

  return {
    runs,
    isLoadingPast: past.status === "loading",
    pastError: past.status === "failed" ? past.message : null,
  };
}

function fromPastRun(deckId: string, run: PastRun): ActivityRun {
  return { id: run.id, deckId, kind: run.kind, status: run.status, title: run.title, startedAt: run.createdAt, finishedAt: run.finishedAt, steps: run.steps, planned: [] };
}
