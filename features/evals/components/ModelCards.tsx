import { ClockIcon } from "lucide-react";
import type { ModelDelta } from "../compare";
import type { EvalRunDetail, ModelSummary } from "../schema";
import { formatRunDate, formatSeconds, formatTokens, signed } from "../utils/format";

const PROVIDER_BADGES: Record<string, string> = { Sarvam: "Sa", Groq: "G", Gemini: "Ge" };

function Delta({ value, digits = 0, label }: { value: number; digits?: number; label: string }) {
  const tone = value > 0 ? "text-green-700 dark:text-green-400" : value < 0 ? "text-destructive" : "text-muted-foreground";
  return (
    <span className={`text-xs font-medium tabular-nums ${tone}`} title={label}>
      {signed(value, digits)}
      <span className="sr-only"> {label}</span>
    </span>
  );
}

type ModelCardProps = { model: ModelSummary; delta: ModelDelta | undefined; comparedTo: string | null; isDefault: boolean };

function ModelCard({ model, delta, comparedTo, isDefault }: ModelCardProps) {
  const judgedBy = model.judgedBy.map((key) => key.slice(key.indexOf(":") + 1)).join(", ");
  return (
    <article aria-label={`${model.label} (${model.providerLabel})`} className="flex flex-col rounded-xl border border-border bg-card p-4">
      <div className="flex items-start gap-2.5">
        <span aria-hidden className="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-semibold">
          {PROVIDER_BADGES[model.providerLabel] ?? model.providerLabel.slice(0, 2)}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold">{model.label}</h3>
          <p className="truncate text-xs text-muted-foreground">
            {model.providerLabel} · {model.model.slice(model.model.indexOf(":") + 1)}
          </p>
        </div>
        {isDefault && <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">Default</span>}
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-3">
        <div>
          <dt className="text-xs text-muted-foreground">Cases passed</dt>
          <dd className="flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold tabular-nums">{model.passed}</span>
            <span className="text-sm text-muted-foreground">/ {model.total}</span>
            {delta && <Delta value={delta.passed} label={`cases passed compared with the run of ${comparedTo} (${delta.sharedCases} shared cases)`} />}
          </dd>
          {model.notRun > 0 && <dd className="text-xs text-muted-foreground">{model.notRun} not run (quota or no judge)</dd>}
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Judge score (J1–J7)</dt>
          <dd className="flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold tabular-nums">{model.judgeMean === null ? "–" : model.judgeMean.toFixed(1)}</span>
            {delta?.judgeMean !== null && delta?.judgeMean !== undefined && <Delta value={delta.judgeMean} digits={1} label={`judge score compared with the run of ${comparedTo}`} />}
          </dd>
          {model.judgeMean !== null && (
            <dd aria-hidden className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
              <span className="block h-full rounded-full bg-primary" style={{ width: `${((model.judgeMean - 1) / 4) * 100}%` }} />
            </dd>
          )}
        </div>
      </dl>

      <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <ClockIcon aria-hidden className="size-3.5" />
          p95 {formatSeconds(model.p95CallMs)} per call
        </span>
        <span>
          Tokens {formatTokens(model.inputTokens)} / {formatTokens(model.outputTokens)}
        </span>
        {judgedBy && <span>Judged by {judgedBy}</span>}
      </p>
    </article>
  );
}

/** One card per model: cases passed, the judge's mean, p95 time per call, tokens and the judge, with the change since the previous run. */
export function ModelCards({ detail, defaultModel }: { detail: EvalRunDetail; defaultModel: string | null }) {
  const summary = detail.summary;
  if (!summary) return null;
  const comparedTo = detail.comparison ? formatRunDate(detail.comparison.createdAt) : null;
  return (
    <section aria-labelledby="eval-models-title" className="mt-4">
      <h2 id="eval-models-title" className="sr-only">
        Models
      </h2>
      <div className={`grid gap-3 md:grid-cols-2 ${summary.models.length >= 4 ? "xl:grid-cols-4" : "xl:grid-cols-3"}`}>
        {summary.models.map((model) => (
          <ModelCard key={model.model} model={model} delta={detail.comparison?.models[model.model]} comparedTo={comparedTo} isDefault={model.model === defaultModel} />
        ))}
      </div>
      {detail.comparison && (
        <p className="mt-2 text-xs text-muted-foreground">
          Changes (+/−) compare each model with the run of {comparedTo}, on the cases both runs have.
        </p>
      )}
    </section>
  );
}
