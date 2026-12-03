import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { DocumentContent } from "../render/DocumentContent";

// Plan §9 (checked in M7): links in thumbnails, the print page and the PDF open safely and can't run script.
describe("links in rendered documents", () => {
  const withLink = (href: string) => ({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text: "site", marks: [{ type: "link", attrs: { href } }] }] }],
  });

  test("open in a new tab without access to the app (noopener noreferrer)", () => {
    const html = renderToStaticMarkup(<DocumentContent content={withLink("https://example.com/a")} />);
    expect(html).toContain('href="https://example.com/a"');
    expect(html).toMatch(/rel="[^"]*noopener[^"]*"/);
    expect(html).toMatch(/rel="[^"]*noreferrer[^"]*"/);
  });

  test("thumbnails (inside a link to the document) show links as text, not links in a link", () => {
    const html = renderToStaticMarkup(<DocumentContent content={withLink("https://example.com/a")} plainLinks />);
    expect(html).not.toContain("<a");
    expect(html).toContain('<span class="doc-link">site</span>');
  });

  test("a javascript: link that got past validation is not rendered as a link", () => {
    const html = renderToStaticMarkup(<DocumentContent content={withLink("javascript:alert(1)")} />);
    expect(html).not.toContain("javascript:");
    expect(html).toContain("site");
  });
});
