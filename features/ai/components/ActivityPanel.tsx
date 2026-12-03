import { ChevronRightIcon, ClockIcon } from "lucide-react";
import type { ActivityRun } from "../hooks/use-activity-store";
import { useDeckActivity } from "../hooks/use-deck-activity";
import { formatDuration, RUN_STATUS_LABELS, RunSteps, useRunDuration } from "./RunSteps";

/**
 * What the AI did in this presentation, step by step (M5): the latest run live as it happens, and the
 * earlier runs the server kept. Each step shows whether it worked, was fixed automatically, was skipped
 * or failed, and how long it took.
 */
export function ActivityPanel({ deckId }: { deckId: string }) {
  const { runs, isLoadingPast, pastError } = useDeckActivity(deckId);
  const [latest, ...earlier] = runs;

  return (
    <section aria-label="AI activity" className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {latest ? (
          <LatestRun run={latest} />
        ) : isLoadingPast ? (
          <p role="status" className="text-sm text-muted-foreground">
            Loading AI activity…
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            No AI activity yet. When the AI drafts an outline, writes slides or answers in the chat, each step shows up here.
          </p>
        )}

        {earlier.length > 0 && (
          <section aria-labelledby="earlier-runs" className="mt-6 border-t border-border pt-4">
            <h3 id="earlier-runs" className="text-sm font-medium">
              Earlier runs
            </h3>
            <ul className="mt-2 space-y-1">
              {earlier.map((run) => (
                <li key={run.id}>
                  <EarlierRun run={run} />
                </li>
              ))}
            </ul>
          </section>
        )}
        {pastError && <p className="mt-4 text-xs text-muted-foreground">{pastError}</p>}
      </div>

      <p className="flex items-center gap-1.5 border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
        <ClockIcon aria-hidden className="size-3.5" />
        AI activity is kept for 7 days.
      </p>
    </section>
  );
}

function LatestRun({ run }: { run: ActivityRun }) {
  const duration = useRunDuration(run.startedAt, run.finishedAt);
  const isRunning = run.status === "running";
  return (
    <article aria-labelledby={`run-${run.id}`} aria-busy={isRunning || undefined}>
      <header className="mb-3">
        <div className="flex items-baseline justify-between gap-2">
          <h3 id={`run-${run.id}`} className="text-sm font-semibold">
            {isRunning ? "This run" : "Latest run"}
          </h3>
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
            {RUN_STATUS_LABELS[run.status]} · {startTime(run.startedAt)} · {formatDuration(duration)}
          </span>
        </div>
        <p className="mt-0.5 truncate text-xs text-muted-foreground" title={run.title}>
          {run.title}
        </p>
      </header>
      {run.steps.length === 0 && run.planned.length === 0 ? (
        <p className="text-sm text-muted-foreground">{isRunning ? "Starting…" : "No steps were recorded."}</p>
      ) : (
        <RunSteps steps={run.steps} planned={isRunning ? run.planned : []} label="Steps of this run" />
      )}
    </article>
  );
}

function EarlierRun({ run }: { run: ActivityRun }) {
  const end = run.finishedAt ?? run.startedAt;
  return (
    <details className="group rounded-md px-2 py-1.5 open:bg-muted/60 hover:bg-muted/60">
      <summary className="flex cursor-pointer list-none items-start gap-1.5 rounded text-sm focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        <ChevronRightIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
        <span className="min-w-0 flex-1">
          <span className="block truncate" title={run.title}>
            {run.title}
          </span>
          <span className="block text-xs text-muted-foreground">
            {RUN_STATUS_LABELS[run.status]} · {startTime(run.startedAt, true)}
            {run.finishedAt && ` · ${formatDuration(Date.parse(end) - Date.parse(run.startedAt))}`}
            {` · ${run.steps.length} ${run.steps.length === 1 ? "step" : "steps"}`}
          </span>
        </span>
      </summary>
      <div className="mt-2 pb-1 pl-5">
        {run.steps.length === 0 ? (
          <p className="text-xs text-muted-foreground">No steps were recorded.</p>
        ) : (
          <RunSteps steps={run.steps} label={`Steps of ${run.title}`} />
        )}
      </div>
    </details>
  );
}

/** "10:42" today, "Mon 10:42" on another day. */
function startTime(iso: string, withDay = false): string {
  const date = new Date(iso);
  const time = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const isToday = date.toDateString() === new Date().toDateString();
  return withDay && !isToday ? `${date.toLocaleDateString([], { weekday: "short" })} ${time}` : time;
}
