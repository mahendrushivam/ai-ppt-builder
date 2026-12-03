import type { BlockOfType, BlockType, SlideLayout, TextLength, Tone } from "../types";

export type ChartType = BlockOfType<BlockType.Chart>["chartType"];

export const CHART_TYPE_LABELS: Record<ChartType, string> = {
  bar: "Bar",
  "stacked-bar": "Stacked bar",
  line: "Line",
  "stacked-line": "Stacked line",
  area: "Area",
  "stacked-area": "Stacked area",
  pie: "Pie",
  funnel: "Funnel",
  treemap: "Treemap",
  sunburst: "Sunburst",
  sankey: "Sankey",
  scatter: "Scatter",
};

/** Display names for slide layouts, shared by every place that lets the user pick one. */
export const LAYOUT_LABELS: Record<SlideLayout, string> = {
  title: "Title",
  section: "Section header",
  content: "Content",
  "two-column": "Two columns",
  comparison: "Comparison",
};

/** Display names for the brief's tone and text length (the Home prompt, the storyboard and presentation cards). */
export const TONE_LABELS: Record<Tone, string> = {
  neutral: "Neutral",
  formal: "Formal",
  friendly: "Friendly",
  persuasive: "Persuasive",
};

export const TEXT_LENGTH_LABELS: Record<TextLength, string> = {
  brief: "Brief",
  balanced: "Balanced",
  detailed: "Detailed",
};

/** Audiences offered as suggestions; any other text can be typed. */
export const AUDIENCE_SUGGESTIONS = ["Leadership", "Board", "Team", "Clients", "Investors", "New joiners", "Students", "General public"] as const;
