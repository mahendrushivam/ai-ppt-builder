import { GitCommitHorizontalIcon } from "lucide-react";
import { Button } from "@/design-system/components/button";
import { type EvalRunListItem, type EvalRunStatus, isActiveStatus } from "../schema";
import { formatRunDate, STATUS_LABELS } from "../utils/format";

const STATUS_CLASSES: Record<EvalRunStatus, string> = {
  queued: "bg-muted text-muted-foreground",
  running: "bg-primary/10 text-primary",
  succeeded: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  failed: "bg-destructive/10 text-destructive dark:bg-destructive/5",
  cancelled: "bg-muted text-muted-foreground",
  interrupted: "bg-warning text-warning-foreground",
};

export function StatusBadge({ status }: { status: EvalRunStatus }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CLASSES[status]}`}>{STATUS_LABELS[status]}</span>;
}

function Progress({ run }: { run: EvalRunListItem }) {
  const { done, total } = run.progress;
  if (!isActiveStatus(run.status) || total === 0) return null;
  const percent = Math.round((done / total) * 100);
  return (
    <span className="flex items-center gap-2">
      <span role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} className="h-1.5 w-20 overflow-hidden rounded-full bg-muted">
        <span className="block h-full rounded-full bg-primary transition-[width]" style={{ width: `${percent}%` }} />
      </span>
      <span className="text-xs text-muted-foreground tabular-nums">
        {done}/{total}
      </span>
    </span>
  );
}

function passedText(run: EvalRunListItem): string {
  if (!run.summary) return "–";
  const passed = run.summary.models.reduce((sum, model) => sum + model.passed, 0);
  const total = run.summary.models.reduce((sum, model) => sum + model.total, 0);
  return `${passed}/${total}`;
}

type RunListProps = {
  runs: EvalRunListItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onCancel: (id: string) => void;
};

/** The runs, newest first: status and progress, who started it, the commit and the mode. Selecting one shows it below. */
export function RunList({ runs, selectedId, onSelect, onCancel }: RunListProps) {
  return (
    <section aria-labelledby="eval-runs-title" className="mt-6">
      <h2 id="eval-runs-title" className="text-sm font-semibold">
        Runs
      </h2>
      <div className="mt-2 max-h-72 overflow-auto rounded-xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-card text-left text-xs text-muted-foreground">
            <tr className="border-b border-border">
              <th scope="col" className="px-3 py-2 font-medium">Started</th>
              <th scope="col" className="px-3 py-2 font-medium">Status</th>
              <th scope="col" className="px-3 py-2 font-medium">Models</th>
              <th scope="col" className="px-3 py-2 font-medium">Cases passed</th>
              <th scope="col" className="px-3 py-2 font-medium">Started by</th>
              <th scope="col" className="px-3 py-2 font-medium">Commit</th>
              <th scope="col" className="px-3 py-2 font-medium">Mode</th>
              <th scope="col" className="px-3 py-2"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {runs.map((run) => {
              const selected = run.id === selectedId;
              return (
                <tr key={run.id} aria-selected={selected} className={`border-b border-border last:border-0 ${selected ? "bg-accent/50" : "hover:bg-accent/30"}`}>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onSelect(run.id)}
                      aria-current={selected ? "true" : undefined}
                      className="cursor-pointer rounded font-medium underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      {formatRunDate(run.createdAt)}
                    </button>
                  </td>
                  <td className="px-3 py-2">
                    <span className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={run.status} />
                      <Progress run={run} />
                    </span>
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">{run.models.length}</td>
                  <td className="px-3 py-2 tabular-nums">{passedText(run)}</td>
                  <td className="px-3 py-2 text-muted-foreground">{run.source === "cli" ? <code className="text-xs">npm run eval</code> : run.mine ? "You" : (run.triggeredBy ?? "A deleted user")}</td>
                  <td className="px-3 py-2">
                    {run.gitSha ? (
                      <span className="inline-flex items-center gap-1 font-mono text-xs text-muted-foreground">
                        <GitCommitHorizontalIcon aria-hidden className="size-3.5" />
                        {run.gitSha.slice(0, 7)}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">–</span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${run.mode === "mock" ? "bg-warning text-warning-foreground" : "bg-muted text-foreground"}`}>{run.mode === "mock" ? "Mock" : "Live"}</span>
                  </td>
                  <td className="px-3 py-2 text-right">
                    {run.mine && isActiveStatus(run.status) && (
                      <Button size="sm" variant="ghost" onClick={() => onCancel(run.id)} aria-label={`Cancel the run started ${formatRunDate(run.createdAt)}`}>
                        Cancel
                      </Button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
