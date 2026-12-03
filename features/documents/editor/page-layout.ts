import type { DocSettings } from "../types";

/*
 * Page geometry: paper, orientation and margins in mm and px. Shared by the editor and the print page; pagination
 * itself is in render/paginate.ts (D43).
 */
const PAPER_MM = { A4: { width: 210, height: 297 }, Letter: { width: 215.9, height: 279.4 } } as const;
export const MARGINS_MM = { normal: 25.4, narrow: 12.7, wide: 50.8 } as const;
export const PX_PER_MM = 96 / 25.4;

export type PageGeometry = { widthMm: number; heightMm: number; marginMm: number; contentWidthPx: number; contentHeightPx: number };

export function pageGeometry(settings: Pick<DocSettings, "pageSize" | "orientation" | "margins">): PageGeometry {
  const paper = PAPER_MM[settings.pageSize];
  const landscape = settings.orientation === "landscape";
  const widthMm = landscape ? paper.height : paper.width;
  const heightMm = landscape ? paper.width : paper.height;
  const marginMm = MARGINS_MM[settings.margins];
  return { widthMm, heightMm, marginMm, contentWidthPx: (widthMm - 2 * marginMm) * PX_PER_MM, contentHeightPx: (heightMm - 2 * marginMm) * PX_PER_MM };
}

