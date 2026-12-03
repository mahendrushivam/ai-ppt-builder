import { BarChart3Icon, ImageIcon, TableIcon } from "lucide-react";
import { type OutlineItem, SlideVisual } from "../types";

/*
 * A draft of one planned slide for the storyboard (M6): the title, the key points and a placeholder for
 * the visual, arranged like the layout. It is always a white page with fixed colours (like a slide in the
 * default theme), so it reads the same in light and dark mode. It shows the plan, not the final slide: the AI writes the text,
 * charts, tables and images when the slides are generated.
 */

export const VISUAL_PLACEHOLDERS: Record<Exclude<SlideVisual, SlideVisual.None>, { label: string; hint: string; icon: typeof ImageIcon }> = {
  [SlideVisual.Image]: { label: "Photo", hint: "AI finds a stock photo", icon: ImageIcon },
  [SlideVisual.Chart]: { label: "Chart", hint: "AI picks the chart type and data", icon: BarChart3Icon },
  [SlideVisual.Table]: { label: "Table", hint: "AI fills the rows and columns", icon: TableIcon },
};

export function OutlineSlidePreview({ item, compact = false }: { item: OutlineItem; compact?: boolean }) {
  const points = item.keyPoints.map((point) => point.trim()).filter((point) => point !== "");
  const text = compact ? "text-[10px]" : "text-xs";
  const title = item.title.trim() || "Untitled slide";

  if (item.layout === "title" || item.layout === "section") {
    return (
      <div aria-hidden className="flex aspect-video flex-col items-center justify-center gap-1.5 rounded-md bg-white px-4 text-center text-neutral-900">
        {item.layout === "title" && <span className="h-0.5 w-6 rounded bg-indigo-600" />}
        <p className={`${compact ? "text-sm" : "text-lg"} line-clamp-2 leading-tight font-semibold`}>{title}</p>
        {points[0] && <p className={`${text} line-clamp-1 text-neutral-500`}>{points[0]}</p>}
      </div>
    );
  }

  const visual = item.visual === SlideVisual.None ? null : <VisualPlaceholder visual={item.visual} compact={compact} />;
  let columns: { heading?: string; points: string[] }[];
  if (item.layout === "comparison") {
    columns = comparisonColumns(points);
  } else if (item.layout === "two-column" && !visual) {
    const half = Math.ceil(points.length / 2);
    columns = [{ points: points.slice(0, half) }, { points: points.slice(half) }];
  } else {
    columns = [{ points }];
  }

  return (
    <div aria-hidden className="flex aspect-video flex-col gap-1.5 overflow-hidden rounded-md bg-white p-3 text-neutral-900">
      <p className={`${compact ? "text-xs" : "text-sm"} line-clamp-1 leading-tight font-semibold`}>{title}</p>
      <div className="flex min-h-0 flex-1 gap-2">
        {columns.map((column, index) => (
          <div key={index} className="min-w-0 flex-1">
            {column.heading && <p className={`${text} mb-0.5 font-semibold text-indigo-700 uppercase`}>{column.heading}</p>}
            <ul className={`${text} space-y-0.5 text-neutral-700`}>
              {column.points.slice(0, 5).map((point, pointIndex) => (
                <li key={pointIndex} className="flex gap-1">
                  <span className="text-indigo-600">•</span>
                  <span className="line-clamp-1">{point}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {visual && <div className="w-[45%] shrink-0">{visual}</div>}
      </div>
    </div>
  );
}

function VisualPlaceholder({ visual, compact }: { visual: Exclude<SlideVisual, SlideVisual.None>; compact: boolean }) {
  const { label, hint, icon: Icon } = VISUAL_PLACEHOLDERS[visual];
  return (
    <div className="flex h-full flex-col items-center justify-center rounded border border-dashed border-indigo-300 bg-indigo-50 px-1 text-center text-indigo-700">
      <Icon className={compact ? "size-4" : "size-5"} />
      <p className={`${compact ? "text-[10px]" : "text-xs"} font-medium`}>{label}</p>
      {!compact && <p className="text-[10px] leading-tight text-indigo-700">{hint}</p>}
    </div>
  );
}

/** "Build: full control" / "Buy: live in 6 weeks" key points become two headed columns. */
function comparisonColumns(points: string[]): { heading?: string; points: string[] }[] {
  const groups = new Map<string, string[]>();
  for (const point of points) {
    const separator = point.indexOf(":");
    if (separator <= 0) continue;
    const heading = point.slice(0, separator).trim();
    groups.set(heading, [...(groups.get(heading) ?? []), point.slice(separator + 1).trim()]);
  }
  if (groups.size >= 2) return [...groups.entries()].slice(0, 2).map(([heading, items]) => ({ heading, points: items }));
  const half = Math.ceil(points.length / 2);
  return [{ points: points.slice(0, half) }, { points: points.slice(half) }];
}
