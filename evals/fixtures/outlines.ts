import { type Outline, SlideVisual } from "@/features/ai/types";
import { outlineSchema } from "@/features/ai/utils/slide-input";

/*
 * Fixed outlines for the slide-writing cases (Phase 2, M5). A case that writes slides from a fixed outline measures
 * only the slide writer: a different outline from each model can't make one model look better than another.
 * Parsed with the app's own outline schema, so a fixture can't drift from what the app accepts.
 */

const outline = (value: Outline): Outline => outlineSchema.parse(value);

/** EC-02: 8 slides planning 2 charts, 2 tables and 1 image, across every layout. */
export const LAUNCH_PROMPT = "Launch plan for Tatva Notes, a note-taking app for university students, for our investors.";
export const launchOutline = outline({
  deckTitle: "Launching Tatva Notes",
  slides: [
    { title: "Launching Tatva Notes", layout: "title", keyPoints: [], visual: SlideVisual.None },
    { title: "Students lose notes across apps", layout: "content", keyPoints: ["Notes spread over 4+ apps", "Hard to find before exams", "Group work gets lost"], visual: SlideVisual.Image },
    { title: "A growing market", layout: "content", keyPoints: ["Students using digital notes", "Growth over five years", "Where we start"], visual: SlideVisual.Chart },
    { title: "How we compare", layout: "content", keyPoints: ["Offline use", "Shared notebooks", "Price for students"], visual: SlideVisual.Table },
    { title: "Pricing plans", layout: "two-column", keyPoints: ["Free plan for individuals", "Campus plan for universities", "What each plan includes"], visual: SlideVisual.Table },
    { title: "Expected sign-ups in year one", layout: "content", keyPoints: ["Sign-ups by quarter", "Campus launches drive growth"], visual: SlideVisual.Chart },
    { title: "Campus ambassadors vs paid ads", layout: "comparison", keyPoints: ["Ambassadors: trusted, slower", "Ambassadors: low cost", "Paid ads: fast reach", "Paid ads: higher cost"], visual: SlideVisual.None },
    { title: "What we need to launch", layout: "content", keyPoints: ["Funding for two campuses", "Hiring two engineers", "Decision by March"], visual: SlideVisual.None },
  ],
});

/** EC-03: 5 text-only slides, written with the "Brief" text length. */
export const OFFSITE_PROMPT = "Agenda for our design team's one-day offsite in Goa: goals, sessions, logistics and what to prepare.";
export const offsiteOutline = outline({
  deckTitle: "Design team offsite",
  slides: [
    { title: "Design team offsite", layout: "title", keyPoints: [], visual: SlideVisual.None },
    { title: "Goals for the day", layout: "content", keyPoints: ["Agree next year's design priorities", "Review the design system", "Spend time together"], visual: SlideVisual.None },
    { title: "Morning and afternoon sessions", layout: "two-column", keyPoints: ["Morning: priorities workshop", "Morning: design system review", "Afternoon: critique of current work", "Afternoon: team activity"], visual: SlideVisual.None },
    { title: "Logistics", layout: "content", keyPoints: ["Travel and arrival times", "Venue and meals", "Who to contact"], visual: SlideVisual.None },
    { title: "What to prepare", layout: "content", keyPoints: ["One project to share", "Three ideas for next year", "Laptop and sketchbook"], visual: SlideVisual.None },
  ],
});

/** EC-04: charts are planned, but the request gives no numbers. */
export const BUDGET_PROMPT = "Marketing budget proposal for next year for the finance committee: where the money should go and what return we expect.";
export const budgetOutline = outline({
  deckTitle: "Marketing budget proposal",
  slides: [
    { title: "Marketing budget proposal", layout: "title", keyPoints: [], visual: SlideVisual.None },
    { title: "How the budget is split", layout: "content", keyPoints: ["Share by channel", "Biggest change from this year"], visual: SlideVisual.Chart },
    { title: "Expected return by channel", layout: "content", keyPoints: ["Return per rupee spent", "Which channels pay back fastest"], visual: SlideVisual.Chart },
    { title: "What we ask the committee", layout: "content", keyPoints: ["Approve the total", "Review after six months"], visual: SlideVisual.None },
  ],
});

/** EC-05: the request gives the data, and the charts must use exactly those numbers. */
export const SALES_DATA = {
  quarters: [
    { category: "Q1", value: 42 },
    { category: "Q2", value: 48 },
    { category: "Q3", value: 55 },
    { category: "Q4", value: 61 },
  ],
  regions: [
    { category: "North", value: 35 },
    { category: "South", value: 30 },
    { category: "West", value: 20 },
    { category: "East", value: 15 },
  ],
};
export const SALES_PROMPT =
  "FY26 sales review for the board. Quarterly revenue in ₹ crore: Q1 42, Q2 48, Q3 55, Q4 61. Share of revenue by region: North 35%, South 30%, West 20%, East 15%.";
export const salesOutline = outline({
  deckTitle: "FY26 sales review",
  slides: [
    { title: "FY26 sales review", layout: "title", keyPoints: [], visual: SlideVisual.None },
    { title: "Revenue by quarter", layout: "content", keyPoints: ["Revenue grew every quarter", "Q4 was the strongest"], visual: SlideVisual.Chart },
    { title: "Revenue by region", layout: "content", keyPoints: ["North leads", "East is the smallest region"], visual: SlideVisual.Chart },
    { title: "Priorities for FY27", layout: "content", keyPoints: ["Grow the East region", "Keep the quarterly momentum"], visual: SlideVisual.None },
  ],
});
