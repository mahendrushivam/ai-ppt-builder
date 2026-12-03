"use client";

import { FlaskConicalIcon, PlayIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/design-system/components/button";
import { Notice } from "@/design-system/components/notice";
import { useEvalDashboard } from "../hooks/use-eval-dashboard";
import { type EvalRunDetail, type EvalRunListItem, type EvalRunOptions, isActiveStatus } from "../schema";
import { formatRunDate } from "../utils/format";
import { CaseDetail } from "./CaseDetail";
import { type CellKey, CaseMatrix } from "./CaseMatrix";
import { ModelCards } from "./ModelCards";
import { RunList, StatusBadge } from "./RunList";
import { StartRunDialog } from "./StartRunDialog";

type EvalDashboardProps = {
  initialRuns: EvalRunListItem[];
  initialDetail: EvalRunDetail | null;
  options: EvalRunOptions;
  /** The server's default model (AI_DEFAULT_MODEL), marked on its card. */
  defaultModel: string | null;
};

const providerName = (key: string) => key.charAt(0).toUpperCase() + key.slice(1, key.indexOf(":"));

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-0.5 text-xs">{children}</span>;
}

type RunViewProps = { detail: EvalRunDetail; caseTitles: Record<string, string>; modelLabels: Record<string, string>; defaultModel: string | null };

function RunView({ detail, caseTitles, modelLabels, defaultModel }: RunViewProps) {
  const [selected, setSelected] = useState<CellKey | null>(null);
  const cell = selected ?? (detail.results[0] ? { caseId: detail.results[0].caseId, model: detail.results[0].model } : null);
  const caseCount = detail.config?.caseIds.length ?? detail.summary?.cases.length ?? 0;
  const short = (key: string) => key.slice(key.indexOf(":") + 1);
  return (
    <section aria-labelledby="eval-run-title" className="mt-6">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="eval-run-title" className="text-base font-semibold">
          Run of {formatRunDate(detail.createdAt)}
        </h2>
        <StatusBadge status={detail.status} />
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <Chip>
          Judges: {short(detail.judgeModel)} · {short(detail.altJudgeModel)} for {providerName(detail.judgeModel)} outputs
        </Chip>
        <Chip>{caseCount} cases</Chip>
        <Chip>{detail.models.length} models</Chip>
        <Chip>{(detail.config?.repeats ?? detail.summary?.repeats ?? 1) === 1 ? "1 repeat" : `${detail.config?.repeats ?? detail.summary?.repeats} repeats`}</Chip>
        <Chip>{detail.mode === "mock" ? "Mock AI" : "Live providers"}</Chip>
        {detail.gitSha && <Chip>Commit {detail.gitSha.slice(0, 7)}</Chip>}
      </div>
      {detail.mode === "mock" && (
        <p className="mt-3 rounded-md bg-warning px-3 py-2 text-sm text-warning-foreground">
          A mock run: every model gave the same canned answers, so these results only show that the pipeline works, not how good a model is.
        </p>
      )}
      {isActiveStatus(detail.status) && (
        <p role="status" className="mt-3 text-sm text-muted-foreground">
          {detail.status === "queued" ? "Waiting for a free place in the queue…" : `Running: ${detail.progress.done} of ${detail.progress.total} case runs done. Results appear as they arrive.`}
        </p>
      )}
      {detail.error && !isActiveStatus(detail.status) && <p className="mt-3 text-sm text-muted-foreground">{detail.error}</p>}

      <ModelCards detail={detail} defaultModel={defaultModel} />

      {/* Side by side for up to 3 models; with more, the details go under the matrix so its columns stay readable. */}
      <div className={`mt-4 grid items-start gap-4 ${detail.models.length <= 3 ? "lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]" : ""}`}>
        <div>
          <CaseMatrix detail={detail} caseTitles={caseTitles} modelLabels={modelLabels} selected={selected} onSelect={setSelected} />
          <p className="mt-2 text-xs text-muted-foreground">
            A case passes when all its checks pass and each judge score it uses is at least 4 of 5. The number is the judge&apos;s mean score; <em>Passed</em> means the case is checked by rules only. Select a cell for details.
          </p>
        </div>
        {cell && (
          // Stays in view while the matrix scrolls.
          <div className={detail.models.length <= 3 ? "lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto" : ""}>
            <CaseDetail key={`${cell.caseId}|${cell.model}`} detail={detail} caseId={cell.caseId} model={cell.model} caseTitle={caseTitles[cell.caseId] ?? ""} modelLabels={modelLabels} />
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * The Model evaluation page (Phase 2, M6; mock P2-09): every evaluation run, how each model did, case by case, with
 * the checks and the judge's reasons. Signed-in users can start a run, which is queued and runs in the background.
 */
export function EvalDashboard({ initialRuns, initialDetail, options, defaultModel }: EvalDashboardProps) {
  const dashboard = useEvalDashboard({ runs: initialRuns, detail: initialDetail });
  const [starting, setStarting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const caseTitles = Object.fromEntries(options.cases.map((evalCase) => [evalCase.id, evalCase.title]));
  const modelLabels = Object.fromEntries(options.models.map((model) => [model.key, model.label]));
  // One queued or running evaluation per user (the server enforces it too).
  const myActiveRun = dashboard.runs.some((run) => run.mine && isActiveStatus(run.status));

  return (
    <main className="w-full max-w-7xl px-6 pt-7 pb-12 sm:px-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">Model evaluation</h1>
          <p className="mt-0.5 max-w-3xl text-sm text-muted-foreground">
            How each AI model did on {options.cases.length} test presentations and edits, checked by rules and by an AI judge. Use it to choose a model.
          </p>
        </div>
        {options.enabled && (
          <div className="flex shrink-0 flex-col gap-1 sm:items-end">
            <Button variant="primary" onClick={() => setStarting(true)} disabled={myActiveRun} aria-describedby={myActiveRun ? "eval-my-run-note" : undefined}>
              <PlayIcon aria-hidden className="size-4" />
              Run an evaluation
            </Button>
            {myActiveRun && (
              <p id="eval-my-run-note" className="text-xs text-muted-foreground">
                Your evaluation is in progress; start another when it ends.
              </p>
            )}
          </div>
        )}
      </div>

      {(dashboard.loadError || actionError) && (
        <div className="mt-4">
          <Notice tone="error" onDismiss={actionError ? () => setActionError(null) : undefined}>
            {actionError ?? dashboard.loadError}
          </Notice>
        </div>
      )}

      {dashboard.runs.length === 0 ? (
        <div className="mt-10 flex flex-col items-center rounded-xl border border-dashed border-border px-6 py-12 text-center">
          <FlaskConicalIcon aria-hidden className="size-8 text-muted-foreground" />
          <h2 className="mt-3 text-base font-semibold">No evaluation yet</h2>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            {options.enabled ? "Start one with Run an evaluation, or run " : "Run "}
            <code className="rounded bg-muted px-1">npm run eval</code> on the server. The results show here for everyone.
          </p>
        </div>
      ) : (
        <>
          <RunList
            runs={dashboard.runs}
            selectedId={dashboard.selectedId}
            onSelect={dashboard.select}
            onCancel={(id) => void dashboard.cancel(id).then(setActionError)}
          />
          {dashboard.detail ? (
            <RunView key={dashboard.detail.id} detail={dashboard.detail} caseTitles={caseTitles} modelLabels={modelLabels} defaultModel={defaultModel} />
          ) : (
            <p className="mt-6 text-sm text-muted-foreground" role="status">
              Loading the run…
            </p>
          )}
        </>
      )}

      {starting && <StartRunDialog options={options} onStart={dashboard.start} onClose={() => setStarting(false)} />}
    </main>
  );
}
