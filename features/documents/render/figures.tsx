"use client";

import type { ComponentType } from "react";
import {
  AreaChart,
  BarChart,
  type ChartProps,
  FunnelChart,
  LineChart,
  PieChart,
  SankeyChart,
  ScatterChart,
  StackedAreaChart,
  StackedBarChart,
  StackedLineChart,
  SunburstChart,
  TreemapChart,
} from "@/design-system/charts";
import type { CHART_TYPES } from "@/features/deck/utils/schema";

type ChartType = (typeof CHART_TYPES)[number];

/** The slide chart components (the same map as SlideChart), drawn from a chart node's data. */
const CHART_COMPONENTS: Record<ChartType, ComponentType<ChartProps>> = {
  bar: BarChart,
  "stacked-bar": StackedBarChart,
  line: LineChart,
  "stacked-line": StackedLineChart,
  area: AreaChart,
  "stacked-area": StackedAreaChart,
  pie: PieChart,
  funnel: FunnelChart,
  treemap: TreemapChart,
  sunburst: SunburstChart,
  sankey: SankeyChart,
  scatter: ScatterChart,
};

/** Chart colours of the document's Report theme. */
export const DOCUMENT_CHART_COLORS = ["#4250d5", "#a5b0f0", "#0891b2", "#f59e0b", "#db2777", "#16a34a"] as const;

export type ChartNodeAttrs = {
  chartType: ChartType;
  categories: string[];
  series: { name: string; values: number[] }[];
  title?: string;
  width?: number;
  align?: string;
  caption?: string;
};

export function ChartFigure({ attrs }: { attrs: ChartNodeAttrs }) {
  const Chart = CHART_COMPONENTS[attrs.chartType] ?? BarChart;
  const label = attrs.title || attrs.caption || `${attrs.chartType} chart`;
  return (
    <figure className="doc-chart" data-chart-figure="" data-align={attrs.align ?? "center"} style={{ width: `${attrs.width ?? 100}%` }}>
      {attrs.title ? <div style={{ font: "600 10pt var(--doc-font-sans)", textAlign: "center", marginBottom: "4pt" }}>{attrs.title}</div> : null}
      <div className="doc-chart-box" role="img" aria-label={label}>
        <Chart data={{ categories: attrs.categories, series: attrs.series }} colors={DOCUMENT_CHART_COLORS} />
      </div>
      {attrs.caption ? <figcaption>{attrs.caption}</figcaption> : null}
    </figure>
  );
}

export type ImageNodeAttrs = { assetId: string | null; alt?: string; decorative?: boolean; width?: number; align?: string; caption?: string };

export function ImageFigure({ attrs, loading = "lazy", src }: { attrs: ImageNodeAttrs; loading?: "lazy" | "eager"; src?: (assetId: string) => string }) {
  return (
    <figure className="doc-image" data-align={attrs.align ?? "center"} style={{ width: `${attrs.width ?? 75}%` }}>
      {attrs.assetId ? (
        // eslint-disable-next-line @next/next/no-img-element -- the user's own asset, served by /api/assets
        <img src={src ? src(attrs.assetId) : `/api/assets/${attrs.assetId}`} alt={attrs.decorative ? "" : (attrs.alt ?? "")} loading={loading} />
      ) : (
        <div style={{ aspectRatio: "3 / 2", background: "#eef0fb", borderRadius: "2pt" }} />
      )}
      {attrs.caption ? <figcaption>{attrs.caption}</figcaption> : null}
    </figure>
  );
}
