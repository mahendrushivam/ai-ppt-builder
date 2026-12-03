import { CheckIcon, CircleDashedIcon, MinusIcon, TriangleAlertIcon, XIcon } from "lucide-react";
import { type KeyboardEvent, useRef } from "react";
import { type CaseResult, type EvalRunDetail, isActiveStatus } from "../schema";
import { type CellSummary, modelName, summarizeCell } from "../utils/format";

export type CellKey = { caseId: string; model: string };

function CellContent({ cell }: { cell: CellSummary }) {
  switch (cell.kind) {
    case "pending":
      return (
        <span className="inline-flex items-center gap-1 text-muted-foreground">
          <CircleDashedIcon aria-hidden className="size-3.5" />
          Waiting
        </span>
      );
    case "passed":
      return (
        <span className="inline-flex items-center gap-1">
          <CheckIcon aria-hidden className="size-3.5 text-green-700 dark:text-green-400" />
          {cell.judgeMean === null ? "Passed" : cell.judgeMean.toFixed(1)}
          {cell.reps > 1 && <span className="text-xs text-muted-foreground">({cell.reps}/{cell.reps})</span>}
        </span>
      );
    case "failed":
      return (
        <span className="inline-flex min-w-0 items-center gap-1 text-destructive">
          <XIcon aria-hidden className="size-3.5 shrink-0" />
          <span className="truncate">{cell.reason}</span>
          {cell.reps > 1 && <span className="shrink-0 text-xs">({cell.passedReps}/{cell.reps})</span>}
        </span>
      );
    case "not_run":
      return (
        <span className="inline-flex min-w-0 items-center gap-1 text-muted-foreground">
          <MinusIcon aria-hidden className="size-3.5 shrink-0" />
          <span className="truncate">{cell.reason === "Didn't run" ? "Didn't run" : "Not run"}</span>
        </span>
      );
    case "error":
      return (
        <span className="inline-flex min-w-0 items-center gap-1 text-warning-foreground">
          <TriangleAlertIcon aria-hidden className="size-3.5 shrink-0" />
          <span className="truncate">Error</span>
        </span>
      );
  }
}

/** What a cell says to a screen reader. */
function cellLabel(cell: CellSummary): string {
  switch (cell.kind) {
    case "pending":
      return "waiting";
    case "passed":
      return cell.judgeMean === null ? "passed (checked by rules)" : `passed, judge ${cell.judgeMean.toFixed(1)}`;
    case "failed":
      return `failed, ${cell.reason}`;
    case "not_run":
      return cell.reason === "Didn't run" ? "didn't run" : "not run";
    case "error":
      return `error, ${cell.reason}`;
  }
}

type CaseMatrixProps = {
  detail: EvalRunDetail;
  caseTitles: Record<string, string>;
  modelLabels: Record<string, string>;
  selected: CellKey | null;
  onSelect: (cell: CellKey) => void;
};

/** Cases × models: a tick with the judge's mean, "Passed" for rule-only cases, or the failed check. Arrow keys move between cells. */
export function CaseMatrix({ detail, caseTitles, modelLabels, selected, onSelect }: CaseMatrixProps) {
  const tableRef = useRef<HTMLTableElement>(null);
  const caseIds = detail.config?.caseIds ?? detail.summary?.cases ?? [...new Set(detail.results.map((result) => result.caseId))];
  const models = detail.models;
  const repeats = detail.config?.repeats ?? detail.summary?.repeats ?? 1;
  const byCell = new Map<string, CaseResult[]>();
  for (const result of detail.results) {
    const key = `${result.caseId}|${result.model}`;
    byCell.set(key, [...(byCell.get(key) ?? []), result]);
  }
  const titleOf = (caseId: string) => caseTitles[caseId] ?? detail.results.find((result) => result.caseId === caseId)?.caseTitle ?? "";
  const active = isActiveStatus(detail.status);
  const cellFor = (caseId: string, model: string): CellSummary => {
    const cell = summarizeCell(byCell.get(`${caseId}|${model}`) ?? [], repeats);
    // A run that stopped early leaves cells that will never be filled.
    return cell.kind === "pending" && !active ? { kind: "not_run", reason: "Didn't run" } : cell;
  };
  const current = selected ?? (caseIds[0] && models[0] ? { caseId: caseIds[0], model: models[0] } : null);

  function move(event: KeyboardEvent<HTMLTableSectionElement>) {
    const moves: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    const step = moves[event.key];
    const target = event.target as HTMLElement;
    const row = Number(target.dataset.row);
    const column = Number(target.dataset.column);
    if (!step || Number.isNaN(row) || Number.isNaN(column)) return;
    event.preventDefault();
    const nextRow = Math.min(caseIds.length - 1, Math.max(0, row + step[0]));
    const nextColumn = Math.min(models.length - 1, Math.max(0, column + step[1]));
    onSelect({ caseId: caseIds[nextRow], model: models[nextColumn] });
    tableRef.current?.querySelector<HTMLButtonElement>(`[data-row="${nextRow}"][data-column="${nextColumn}"]`)?.focus();
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <table ref={tableRef} className="w-full table-fixed text-sm">
        <caption className="sr-only">Results by case and model. Select a cell for its checks and the judge&apos;s reasons.</caption>
        <thead className="text-left text-xs text-muted-foreground">
          <tr className="border-b border-border">
            <th scope="col" className="w-[40%] px-3 py-2 font-medium">Case</th>
            {models.map((model) => (
              <th key={model} scope="col" className="truncate px-3 py-2 font-medium">
                {modelName(detail, model, modelLabels)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody onKeyDown={move}>
          {caseIds.map((caseId, row) => (
            <tr key={caseId} className="border-b border-border last:border-0">
              <th scope="row" className="px-3 py-1.5 text-left font-normal">
                <span className="block truncate" title={`${caseId} ${titleOf(caseId)}`}>
                  <span className="font-semibold">{caseId}</span> {titleOf(caseId)}
                </span>
              </th>
              {models.map((model, column) => {
                const isSelected = current?.caseId === caseId && current.model === model;
                return (
                  <td key={model} className="px-1.5 py-1">
                    <button
                      type="button"
                      data-row={row}
                      data-column={column}
                      tabIndex={isSelected ? 0 : -1}
                      aria-pressed={isSelected}
                      aria-label={`${caseId} on ${modelName(detail, model, modelLabels)}: ${cellLabel(cellFor(caseId, model))}`}
                      onClick={() => onSelect({ caseId, model })}
                      title={cellLabel(cellFor(caseId, model))}
                      className={`flex w-full min-w-0 cursor-pointer items-center rounded-md px-1.5 py-1 text-left hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring ${isSelected && selected ? "ring-2 ring-primary" : ""}`}
                    >
                      <CellContent cell={cellFor(caseId, model)} />
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
