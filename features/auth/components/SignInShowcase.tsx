import { type Block, BlockType, type Slide } from "@/features/deck/types";
import { createBlankSlide } from "@/features/deck/utils/create";
import { SlideRenderer } from "@/features/renderer/components/SlideRenderer";
import { THEMES } from "@/features/themes/utils/themes";

/*
 * The picture on the sign-in panel: real slides drawn by the app's own renderer, fanned out like a
 * deck. No image files: it stays sharp at any size, matches the product exactly, and works offline.
 */

const bullets = (id: string, texts: string[]): Block => ({
  id,
  type: BlockType.Bullets,
  items: texts.map((text, index) => ({ id: `${id}_${index}`, text, level: 0 })),
});

const chartSlide: Slide = {
  ...createBlankSlide("two-column"),
  id: "showcase_chart",
  title: "Q3 priorities by team",
  columns: [
    { id: "c1", heading: null, blocks: [bullets("b1", ["Growth: self-serve onboarding", "Platform: multi-region", "Mobile: offline mode", "Data: usage analytics"])] },
    {
      id: "c2",
      heading: null,
      blocks: [
        {
          id: "chart",
          type: BlockType.Chart,
          chartType: "bar",
          title: "Share of capacity",
          categories: ["Growth", "Platform", "Mobile", "Data"],
          series: [{ name: "Share", values: [35, 30, 20, 15] }],
        },
      ],
    },
  ],
};

const titleSlide: Slide = {
  ...createBlankSlide("title"),
  id: "showcase_title",
  title: "Q3 Product Roadmap",
  subtitle: "Leadership review · July 2026",
};

const tableSlide: Slide = {
  ...createBlankSlide("content"),
  id: "showcase_table",
  title: "Risks & mitigations",
  columns: [
    {
      id: "c3",
      heading: null,
      blocks: [
        {
          id: "table",
          type: BlockType.Table,
          header: ["Risk", "Impact", "Mitigation"],
          rows: [
            ["Multi-region slips", "High", "Phase by region"],
            ["Hiring delays", "Medium", "Contractor bridge"],
            ["Vendor lock-in", "Low", "Export clause"],
          ],
        },
      ],
    },
  ],
};

// All three fit inside their 19rem-tall area (rotation included), so they can't reach the text above.
const CARDS = [
  { slide: tableSlide, theme: THEMES.editorial, className: "right-[-2rem] bottom-[9rem] w-[15rem] rotate-[7deg]" },
  { slide: titleSlide, theme: THEMES.paper, className: "right-[16.5rem] bottom-[5rem] w-[17rem] -rotate-[8deg]" },
  { slide: chartSlide, theme: THEMES.midnight, className: "right-[-1.5rem] bottom-[-2.5rem] w-[22rem] -rotate-[2deg]" },
];

export function SignInShowcase() {
  return (
    // Decorative: the panel's text already says what the product does.
    <div aria-hidden className="pointer-events-none absolute inset-0 select-none">
      {CARDS.map(({ slide, theme, className }) => (
        <div
          key={slide.id}
          className={`absolute overflow-hidden rounded-xl shadow-[0_30px_60px_-12px_rgb(0_0_0/0.55)] ring-1 ring-white/15 ${className}`}
        >
          <SlideRenderer slide={slide} theme={theme} />
        </div>
      ))}
    </div>
  );
}
