import { CheckIcon, EyeIcon, EyeOffIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/design-system/components/button";
import { SlideRenderer } from "@/features/renderer/components/SlideRenderer";
import { THEMES } from "@/features/themes/utils/themes";
import { type CaseResult, type EvalRunDetail, JUDGE_DIMENSION_LABELS, JUDGE_DIMENSIONS, JUDGE_PASS_SCORE } from "../schema";
import { formatSeconds, modelName } from "../utils/format";

const RESULT_LABELS: Record<CaseResult["status"], { text: string; className: string }> = {
  passed: { text: "Passed", className: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" },
  failed: { text: "Failed", className: "bg-destructive/10 text-destructive dark:bg-destructive/5" },
  not_run: { text: "Not run", className: "bg-muted text-muted-foreground" },
  error: { text: "Error", className: "bg-warning text-warning-foreground" },
};

function Slides({ result }: { result: CaseResult }) {
  const deck = result.output.deck;
  if (!deck || deck.slides.length === 0) return null;
  const theme = THEMES[deck.themeId];
  return (
    <ol className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-2">
      {deck.slides.map((slide, index) => (
        <li key={slide.id} className="overflow-hidden rounded-md border border-border" aria-label={`Slide ${index + 1}: ${slide.title}`}>
          <SlideRenderer slide={slide} theme={theme} />
        </li>
      ))}
    </ol>
  );
}

function Output({ result }: { result: CaseResult }) {
  const [showSlides, setShowSlides] = useState(false);
  const { outline, deck, reply } = result.output;
  return (
    <div className="space-y-3">
      {outline && (
        <div>
          <h4 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Outline</h4>
          <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-sm">
            {outline.slides.map((slide, index) => (
              <li key={index}>
                {slide.title} <span className="text-xs text-muted-foreground">({slide.layout}{slide.visual !== "none" ? `, ${slide.visual}` : ""})</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      {reply !== undefined && (
        <div>
          <h4 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Reply</h4>
          <p className="mt-1 rounded-md bg-muted px-2.5 py-1.5 text-sm whitespace-pre-wrap">{reply || "(no reply)"}</p>
        </div>
      )}
      {deck && deck.slides.length > 0 && (
        <div>
          <Button size="sm" onClick={() => setShowSlides((shown) => !shown)} aria-expanded={showSlides}>
            {showSlides ? <EyeOffIcon aria-hidden className="size-3.5" /> : <EyeIcon aria-hidden className="size-3.5" />}
            {showSlides ? "Hide the slides" : `View the slides (${deck.slides.length})`}
          </Button>
          {showSlides && <Slides result={result} />}
        </div>
      )}
    </div>
  );
}

function ResultView({ result }: { result: CaseResult }) {
  const judge = result.judge;
  return (
    <div className="space-y-4">
      {result.error && <p className="rounded-md bg-muted px-2.5 py-1.5 text-sm">{result.error}</p>}

      {result.checks.length > 0 && (
        <div>
          <h4 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Checks</h4>
          <ul className="mt-1 space-y-1.5 text-sm">
            {result.checks.map((check) => (
              <li key={check.id} className="flex gap-1.5">
                {check.passed ? <CheckIcon aria-label="Passed" className="mt-0.5 size-4 shrink-0 text-green-700 dark:text-green-400" /> : <XIcon aria-label="Failed" className="mt-0.5 size-4 shrink-0 text-destructive" />}
                <span>
                  {check.label}
                  {check.detail && <span className="block text-xs text-muted-foreground">{check.detail}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {judge && (
        <div>
          <h4 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Judge {judge.model ? `(${judge.model.slice(judge.model.indexOf(":") + 1)})` : ""}
            {judge.status === "judged" && <span className="ml-1 normal-case">· mean {judge.mean.toFixed(1)}</span>}
          </h4>
          {judge.status === "judged" ? (
            <ul className="mt-1 space-y-1.5 text-sm">
              {JUDGE_DIMENSIONS.map((dimension) => {
                const score = judge.scores[dimension];
                const required = judge.required.includes(dimension);
                const low = required && score.score < JUDGE_PASS_SCORE;
                return (
                  <li key={dimension} className="flex gap-2">
                    <span
                      className={`inline-flex h-5 shrink-0 items-center rounded px-1.5 text-xs font-semibold tabular-nums ${low ? "bg-destructive/10 text-destructive dark:bg-destructive/5" : required ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}
                      title={required ? `Required: at least ${JUDGE_PASS_SCORE}` : undefined}
                    >
                      {dimension} · {score.score}
                    </span>
                    <span>
                      <span className="text-xs text-muted-foreground">
                        {JUDGE_DIMENSION_LABELS[dimension]}
                        {required ? ` (needs ${JUDGE_PASS_SCORE})` : ""}
                      </span>
                      <span className="block">{score.reason}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">Not judged: {judge.reason}</p>
          )}
        </div>
      )}

      <Output result={result} />

      <p className="text-xs text-muted-foreground">
        {formatSeconds(result.durationMs)} · {result.callMs.length} model call{result.callMs.length === 1 ? "" : "s"} · tokens {result.usage.inputTokens} in / {result.usage.outputTokens} out
      </p>
    </div>
  );
}

type CaseDetailProps = { detail: EvalRunDetail; caseId: string; model: string; caseTitle: string; modelLabels: Record<string, string> };

/** The selected cell: the request, every check with its result, the judge's score and reason per dimension, and the output. */
export function CaseDetail({ detail, caseId, model, caseTitle, modelLabels }: CaseDetailProps) {
  const results = detail.results.filter((result) => result.caseId === caseId && result.model === model).sort((a, b) => a.rep - b.rep);
  const [rep, setRep] = useState(1);
  const result = results.find((item) => item.rep === rep) ?? results[0];
  const input = result?.input;
  return (
    <section aria-labelledby="eval-case-title" className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-2">
        <h3 id="eval-case-title" className="text-sm font-semibold">
          {caseId} · {caseTitle}
        </h3>
        {result && <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${RESULT_LABELS[result.status].className}`}>{RESULT_LABELS[result.status].text}</span>}
      </div>
      <p className="mt-0.5 text-xs text-muted-foreground">
        {modelName(detail, model, modelLabels)} · {detail.summary?.models.find((item) => item.model === model)?.providerLabel ?? model.slice(0, model.indexOf(":"))}
      </p>

      {results.length > 1 && (
        <div role="group" aria-label="Repeat" className="mt-2 flex gap-1">
          {results.map((item) => (
            <Button key={item.rep} size="sm" variant={item.rep === (result?.rep ?? 1) ? "primary" : "secondary"} aria-pressed={item.rep === result?.rep} onClick={() => setRep(item.rep)}>
              Run {item.rep}
            </Button>
          ))}
        </div>
      )}

      {input && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-xs font-semibold tracking-wide text-muted-foreground uppercase">Request</summary>
          <p className="mt-1 whitespace-pre-wrap">{input.message ?? input.prompt}</p>
        </details>
      )}

      <div className="mt-3">{result ? <ResultView key={`${result.caseId}-${result.model}-${result.rep}`} result={result} /> : <p className="text-sm text-muted-foreground">No result yet.</p>}</div>
    </section>
  );
}
