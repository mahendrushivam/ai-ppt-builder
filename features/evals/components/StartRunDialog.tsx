import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/design-system/components/button";
import type { EvalRunOptions, EvalRunRequest, EvalTask } from "../schema";

const GROUPS: Array<{ title: string; test: (caseId: string, task: EvalTask) => boolean }> = [
  { title: "Generation", test: (_, task) => task !== "chat" },
  { title: "Chat edits", test: (caseId, task) => task === "chat" && Number(caseId.slice(3)) < 15 },
  { title: "Requests the app can't do", test: (caseId, task) => task === "chat" && Number(caseId.slice(3)) >= 15 },
];

type StartRunDialogProps = {
  options: EvalRunOptions;
  onStart: (request: EvalRunRequest) => Promise<string | null>;
  onClose: () => void;
};

/**
 * "Run an evaluation": models from the server's configuration, cases and repeats. The run is queued and runs in the
 * background with the server's keys (never the user's own), so the user can leave the page.
 */
export function StartRunDialog({ options, onStart, onClose }: StartRunDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const configured = options.models.filter((model) => model.configured);
  const [models, setModels] = useState<string[]>(() => configured.filter((model) => model.note === null).map((model) => model.key));
  const [caseIds, setCaseIds] = useState<string[]>(() => options.cases.map((evalCase) => evalCase.id));
  const [repeats, setRepeats] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const toggle = (list: string[], value: string) => (list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);
  const runs = models.length * caseIds.length * repeats;
  const providers = [...new Set(options.models.map((model) => model.providerLabel))];

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (models.length === 0 || caseIds.length === 0) {
      setError(models.length === 0 ? "Choose at least one model." : "Choose at least one case.");
      return;
    }
    setSubmitting(true);
    setError(null);
    const problem = await onStart({ models, caseIds, repeats });
    setSubmitting(false);
    if (problem) setError(problem);
    else onClose();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="m-auto max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-card p-6 text-card-foreground shadow-xl ring-1 ring-border backdrop:bg-zinc-950/60"
    >
      <form onSubmit={submit} noValidate>
        <h2 id={titleId} className="text-base font-semibold">
          Run an evaluation
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Runs in the background with the server&apos;s provider keys, judged by {options.judge.slice(options.judge.indexOf(":") + 1)} ({options.altJudge.slice(options.altJudge.indexOf(":") + 1)} for its own provider&apos;s models). You can leave this page.
        </p>
        {options.mode === "mock" && (
          <p role="status" className="mt-3 rounded-md bg-warning px-3 py-2 text-sm text-warning-foreground">
            Mock AI (AI_MODE=mock): every model gives the same canned answers, so the run only shows that the pipeline works.
          </p>
        )}

        <fieldset className="mt-4">
          <legend className="text-sm font-semibold">Models</legend>
          <div className="mt-1.5 grid gap-3 sm:grid-cols-3">
            {providers.map((provider) => (
              <div key={provider}>
                <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{provider}</p>
                <ul className="mt-1 space-y-1">
                  {options.models
                    .filter((model) => model.providerLabel === provider)
                    .map((model) => (
                      <li key={model.key}>
                        <label className={`flex items-start gap-2 text-sm ${model.configured ? "cursor-pointer" : "cursor-not-allowed opacity-60"}`}>
                          <input type="checkbox" className="mt-0.5 accent-primary" disabled={!model.configured} checked={models.includes(model.key)} onChange={() => setModels((list) => toggle(list, model.key))} />
                          <span>
                            {model.label}
                            {model.note && <span className="block text-xs text-muted-foreground">{model.note}</span>}
                          </span>
                        </label>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        </fieldset>

        <fieldset className="mt-4">
          <legend className="flex w-full items-center justify-between text-sm font-semibold">
            Cases <span className="text-xs font-normal text-muted-foreground">{caseIds.length} of {options.cases.length}</span>
          </legend>
          <div className="mt-1.5 grid gap-3 sm:grid-cols-3">
            {GROUPS.map((group) => {
              const cases = options.cases.filter((evalCase) => group.test(evalCase.id, evalCase.task));
              const all = cases.every((evalCase) => caseIds.includes(evalCase.id));
              return (
                <div key={group.title}>
                  <label className="flex cursor-pointer items-center gap-2 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                    <input
                      type="checkbox"
                      className="accent-primary"
                      checked={all}
                      onChange={() => setCaseIds((list) => (all ? list.filter((id) => !cases.some((evalCase) => evalCase.id === id)) : [...new Set([...list, ...cases.map((evalCase) => evalCase.id)])]))}
                    />
                    {group.title}
                  </label>
                  <ul className="mt-1 space-y-1">
                    {cases.map((evalCase) => (
                      <li key={evalCase.id}>
                        <label className="flex cursor-pointer items-start gap-2 text-sm">
                          <input type="checkbox" className="mt-0.5 accent-primary" checked={caseIds.includes(evalCase.id)} onChange={() => setCaseIds((list) => toggle(list, evalCase.id))} />
                          <span>
                            <span className="font-medium">{evalCase.id}</span> {evalCase.title}
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="mt-4">
          <legend className="text-sm font-semibold">Repeats</legend>
          <div className="mt-1.5 flex gap-4">
            {[1, 2, 3].map((count) => (
              <label key={count} className="flex cursor-pointer items-center gap-1.5 text-sm">
                <input type="radio" name="repeats" className="accent-primary" checked={repeats === count} onChange={() => setRepeats(count)} />
                {count === 1 ? "Once" : `${count} times`}
              </label>
            ))}
          </div>
        </fieldset>

        <p className="mt-4 text-sm text-muted-foreground">
          {runs} case run{runs === 1 ? "" : "s"}
          {runs > 0 ? ` · roughly ${runs * 2} model calls and ${runs} judge calls` : ""}. Up to {options.limits.maxRunning} evaluations run at once; more wait in a queue. You can have one queued or running at a time.
        </p>
        {error && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {error}
          </p>
        )}

        <div className="sticky -bottom-6 -mx-6 mt-5 -mb-6 flex justify-end gap-2 border-t border-border bg-card px-6 py-3">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? "Starting…" : "Start evaluation"}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
