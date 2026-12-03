import type { JSONContent } from "@tiptap/core";

/* Test documents shared by the Playwright tests and the WebDriver tests (no test framework imported here). */

export const text = (value: string, marks?: JSONContent["marks"]): JSONContent => ({ type: "text", text: value, ...(marks ? { marks } : {}) });
export const paragraph = (...content: JSONContent[]): JSONContent => ({ type: "paragraph", content });

/** A four-section report with tables, charts, an image and Hindi: about four A4 pages. */
export function report(assetId: string): JSONContent {
  const section = (n: number): JSONContent[] => [
    { type: "heading", attrs: { level: 1 }, content: [text(`${n}. Regional performance`)] },
    paragraph(text("Revenue grew "), text("12% quarter on quarter", [{ type: "bold" }]), text(" to ₹53.3 crore, led by the West region after the pricing change in July. Gross margin held at 64%, and net revenue retention reached 118%.")),
    paragraph(text("तीसरी तिमाही में हर क्षेत्र में राजस्व बढ़ा।")),
    { type: "bulletList", content: ["Usage-based pricing went live.", "Two enterprise accounts signed.", "The East partner finished onboarding."].map((item) => ({ type: "listItem", content: [paragraph(text(item))] })) },
    {
      type: "table",
      content: [
        { type: "tableRow", content: ["Region", "Q2", "Q3"].map((cell) => ({ type: "tableHeader", content: [paragraph(text(cell))] })) },
        { type: "tableRow", content: ["North", "11.8", "13.1"].map((cell) => ({ type: "tableCell", content: [paragraph(text(cell))] })) },
      ],
    },
    { type: "chart", attrs: { chartType: "bar", categories: ["North", "South", "East", "West"], series: [{ name: "FY25", values: [42, 55, 31, 48] }, { name: "FY26", values: [51, 63, 36, 59] }], title: "", width: 100, align: "center", caption: `Figure ${n}. Revenue by region.` } },
  ];
  return {
    type: "doc",
    content: [
      { type: "paragraph", attrs: { variant: "title" }, content: [text("Q3 Business Review")] },
      paragraph(text("Source: "), text("the finance dashboard", [{ type: "link", attrs: { href: "https://example.com/finance" } }]), text(".")),
      ...section(1),
      { type: "image", attrs: { assetId, alt: "A generated test image", decorative: false, caption: "Figure. Workshop (generated).", width: 75, align: "center" } },
      ...section(2),
      ...section(3),
    ],
  };
}

export const REPORT_SETTINGS = { header: { left: "Q3 Business Review", right: "Q3 2026", skipFirstPage: true }, footer: { left: "Confidential", pageNumbers: "n-of-total" } };
