import { CheckIcon, CircleDashedIcon, LoaderCircleIcon, MinusIcon, RefreshCwIcon, XIcon } from "lucide-react";
import { useEffect, useState } from "react";
import type { AiRunStatus, AiStep } from "../types";

/*
 * The execution steps of one AI run (M5), shared by the Activity view and the chat's run summary.
 * Status is never shown by color alone: every icon has a text equivalent for screen readers.
 */

type StepState = AiStep["status"] | "fixed" | "waiting";

const STEP_STATE: Record<StepState, { label: string; icon: typeof CheckIcon; className: string }> = {
  running: { label: "In progress", icon: LoaderCircleIcon, className: "animate-spin text-primary motion-reduce:animate-none" },
  succeeded: { label: "Done", icon: CheckIcon, className: "text-green-700 dark:text-green-400" },
  fixed: { label: "Done after an automatic fix", icon: RefreshCwIcon, className: "text-warning-foreground" },
  failed: { label: "Failed", icon: XIcon, className: "text-destructive" },
  skipped: { label: "Skipped", icon: MinusIcon, className: "text-muted-foreground" },
  waiting: { label: "Waiting", icon: CircleDashedIcon, className: "text-muted-foreground/70" },
};

export const RUN_STATUS_LABELS: Record<AiRunStatus, string> = {
  running: "In progress",
  succeeded: "Done",
  partial: "Partly done",
  failed: "Failed",
  cancelled: "Stopped",
};

type RunStepsProps = {
  steps: AiStep[];
  /** Steps the run will take that haven't started, shown as waiting. */
  planned?: string[];
  label: string;
};

/** Steps in the order they started; a step's sub-steps (e.g. the image search of a slide) are indented below it. */
export function RunSteps({ steps, planned = [], label }: RunStepsProps) {
  const topLevel = steps.filter((step) => step.parentSeq === undefined || !steps.some((parent) => parent.seq === step.parentSeq));
  const childrenOf = (seq: number) => steps.filter((step) => step.parentSeq === seq);

  return (
    <ol aria-label={label} className="space-y-2">
      {topLevel.map((step) => {
        const children = childrenOf(step.seq);
        return (
          <li key={step.seq}>
            <StepRow step={step} />
            {children.length > 0 && (
              <ol aria-label={`Steps of ${step.label}`} className="mt-1 ml-6 space-y-1 border-l border-border pl-3">
                {children.map((child) => (
                  <li key={child.seq}>
                    <StepRow step={child} small />
                  </li>
                ))}
              </ol>
            )}
          </li>
        );
      })}
      {planned.map((title) => (
        <li key={title}>
          <StepLine state="waiting" label={title} trailing="waiting" />
        </li>
      ))}
    </ol>
  );
}

function StepRow({ step, small = false }: { step: AiStep; small?: boolean }) {
  const state: StepState = step.status === "succeeded" && (step.attempts ?? 1) > 1 ? "fixed" : step.status;
  // Instant steps (applying a change) don't need a duration.
  const trailing =
    step.status === "running" ? "working…" : step.durationMs !== undefined && step.durationMs >= 100 ? formatDuration(step.durationMs) : undefined;
  return <StepLine state={state} label={step.label} detail={step.detail} trailing={trailing} small={small} />;
}

function StepLine({ state, label, detail, trailing, small = false }: { state: StepState; label: string; detail?: string; trailing?: string; small?: boolean }) {
  const { icon: Icon, className, label: stateLabel } = STEP_STATE[state];
  const detailTone = state === "fixed" ? "text-warning-foreground" : state === "failed" ? "text-destructive" : "text-muted-foreground";
  return (
    <div className={`flex gap-2 ${small ? "text-xs" : "text-sm"}`}>
      <Icon aria-hidden className={`mt-0.5 shrink-0 ${small ? "size-3.5" : "size-4"} ${className}`} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className={`min-w-0 ${state === "running" ? "font-medium" : ""} ${state === "waiting" ? "text-muted-foreground" : ""}`}>
            <span className="sr-only">{stateLabel}: </span>
            {label}
          </span>
          {trailing && <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{trailing}</span>}
        </div>
        {detail && <p className={`mt-0.5 text-xs ${detailTone}`}>{detail}</p>}
      </div>
    </div>
  );
}

/** "0.4 s", "12 s", "1 min 5 s". */
export function formatDuration(ms: number): string {
  if (ms < 10_000) return `${(Math.max(ms, 0) / 1000).toFixed(1)} s`;
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  return seconds % 60 === 0 ? `${minutes} min` : `${minutes} min ${seconds % 60} s`;
}

/** How long a run took, or has been running so far (updated every second while it runs). */
export function useRunDuration(startedAt: string, finishedAt: string | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (finishedAt !== null) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [finishedAt]);
  const end = finishedAt === null ? now : Date.parse(finishedAt);
  return Math.max(0, end - Date.parse(startedAt));
}
