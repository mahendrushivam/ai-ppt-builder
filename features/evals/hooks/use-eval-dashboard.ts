import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { type EvalRunDetail, evalRunDetailSchema, type EvalRunListItem, evalRunListSchema, type EvalRunRequest, isActiveStatus } from "../schema";

/*
 * The evaluation dashboard's data (Phase 2, M6): the run list and the selected run, refreshed every 2 seconds while
 * a run is queued or running. Every response is validated.
 */

export const POLL_MS = 2000;
const RUNS_URL = "/api/evals/runs";

const errorSchema = z.object({ error: z.union([z.string().max(500), z.object({ message: z.string().max(500) })]) });

async function errorMessage(response: Response, fallback: string): Promise<string> {
  const parsed = errorSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) return fallback;
  return typeof parsed.data.error === "string" ? parsed.data.error : parsed.data.error.message;
}

async function fetchRuns(): Promise<EvalRunListItem[]> {
  const response = await fetch(RUNS_URL, { cache: "no-store" });
  const parsed = evalRunListSchema.safeParse(response.ok ? await response.json() : null);
  if (!parsed.success) throw new Error("The evaluation runs couldn't be loaded.");
  return parsed.data.runs;
}

async function fetchRun(id: string): Promise<EvalRunDetail> {
  const response = await fetch(`${RUNS_URL}/${encodeURIComponent(id)}`, { cache: "no-store" });
  const parsed = evalRunDetailSchema.safeParse(response.ok ? await response.json() : null);
  if (!parsed.success) throw new Error("This evaluation run couldn't be loaded.");
  return parsed.data;
}

export type EvalDashboard = {
  runs: EvalRunListItem[];
  selectedId: string | null;
  detail: EvalRunDetail | null;
  loadError: string | null;
  select: (id: string) => void;
  /** Queues a run; resolves with an error message, or null when it was queued (and selected). */
  start: (request: EvalRunRequest) => Promise<string | null>;
  cancel: (id: string) => Promise<string | null>;
};

export function useEvalDashboard(initial: { runs: EvalRunListItem[]; detail: EvalRunDetail | null }): EvalDashboard {
  const [runs, setRuns] = useState(initial.runs);
  const [selectedId, setSelectedId] = useState<string | null>(initial.detail?.id ?? initial.runs[0]?.id ?? null);
  const [detail, setDetail] = useState<EvalRunDetail | null>(initial.detail);
  const [loadError, setLoadError] = useState<string | null>(null);
  const selectedRef = useRef(selectedId);
  const detailRef = useRef(initial.detail);
  const loading = useRef(new Set<string>());

  const loadDetail = useCallback(async (id: string) => {
    if (loading.current.has(id)) return;
    loading.current.add(id);
    try {
      const run = await fetchRun(id);
      if (selectedRef.current === id) {
        detailRef.current = run;
        setDetail(run);
        setLoadError(null);
      }
    } catch (error) {
      if (selectedRef.current === id) setLoadError(error instanceof Error ? error.message : String(error));
    } finally {
      loading.current.delete(id);
    }
  }, []);

  /** Loads the list again, and the selected run too when the list shows it changed (new results or a new status). */
  const refresh = useCallback(async () => {
    let runs: EvalRunListItem[];
    try {
      runs = await fetchRuns();
      setRuns(runs);
      setLoadError(null);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : String(error));
      return;
    }
    const listed = runs.find((run) => run.id === selectedRef.current);
    const shown = detailRef.current;
    if (listed && (!shown || shown.id !== listed.id || shown.status !== listed.status || shown.progress.done !== listed.progress.done)) await loadDetail(listed.id);
  }, [loadDetail]);

  const select = useCallback(
    (id: string) => {
      setSelectedId(id);
      selectedRef.current = id;
      window.history.replaceState(null, "", `?run=${encodeURIComponent(id)}`);
      void loadDetail(id);
    },
    [loadDetail],
  );

  // While anything is queued or running, poll the list every 2 seconds.
  const anyActive = runs.some((run) => isActiveStatus(run.status));
  useEffect(() => {
    if (!anyActive) return;
    const timer = setInterval(() => void refresh(), POLL_MS);
    return () => clearInterval(timer);
  }, [anyActive, refresh]);

  const start = useCallback(
    async (request: EvalRunRequest) => {
      const response = await fetch(RUNS_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request) }).catch(() => null);
      if (!response) return "The evaluation couldn't be started. Check your connection and try again.";
      if (!response.ok) return errorMessage(response, "The evaluation couldn't be started. Try again.");
      const parsed = z.object({ id: z.uuid() }).safeParse(await response.json().catch(() => null));
      await refresh();
      if (parsed.success) select(parsed.data.id);
      return null;
    },
    [refresh, select],
  );

  const cancel = useCallback(
    async (id: string) => {
      const response = await fetch(`${RUNS_URL}/${encodeURIComponent(id)}/cancel`, { method: "POST" }).catch(() => null);
      if (!response) return "The run couldn't be cancelled. Check your connection and try again.";
      if (!response.ok) return errorMessage(response, "The run couldn't be cancelled.");
      await refresh();
      return null;
    },
    [refresh],
  );

  return { runs, selectedId, detail: detail?.id === selectedId ? detail : null, loadError, select, start, cancel };
}
