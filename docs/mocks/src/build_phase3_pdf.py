"""Builds mocks/Phase3-design-mocks.pdf: a cover page, the architecture and plan diagrams, then screens P3-01 … P3-07,
one per page.

    python3 docs/mocks/src/build.py p3      # render the Phase 3 screens first
    mmdc -i docs/mocks/flow/p3-milestones.mmd -o docs/mocks/flow/p3-milestones.png -w 1600 -b white
    mmdc -i docs/mocks/flow/p3-timeline.mmd -o docs/mocks/flow/p3-timeline.png -w 1600 -b white
    python3 docs/mocks/src/build_phase3_pdf.py
"""
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
PAGES = ["png/p3-00a-architecture.png", "flow/p3-milestones.png", "flow/p3-timeline.png",
         "png/p3-01-documents-list.png", "png/p3-02-editor-write.png", "png/p3-03-editor-chart.png",
         "png/p3-04-insert-image.png", "png/p3-05-tables-page-setup.png", "png/p3-06-export-pdf.png", "png/p3-07-states.png"]
INDEX = [("P3-00a", "Documents architecture (diagram)"), ("—", "Milestone dependencies (diagram)"), ("—", "Timeline with two engineers"),
         ("P3-01", "Documents list"), ("P3-02", "Editor: write and style"), ("P3-03", "Editor: charts"),
         ("P3-04", "Editor: insert an image"), ("P3-05", "Editor: tables and page setup"), ("P3-06", "Export PDF"),
         ("P3-07", "States: new, empty, saving, paste, uploads, PDF, keyboard, small screens, links, limits")]


def cover_html():
    rows = "".join(f'<tr><td style="padding:4px 18px 4px 0;font-weight:600;color:#4250d5">{a}</td><td style="padding:4px 0">{b}</td></tr>' for a, b in INDEX)
    return f"""<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="{(ROOT / 'src' / 'mock.css').as_uri()}"></head><body>
<div class="frame" style="background:#fff;padding:90px 110px">
<div class="logo" style="font-size:18px"><span class="mark" style="width:32px;height:32px">✦</span>AI Presentation Builder</div>
<h1 style="font-size:44px;margin-top:40px;letter-spacing:-0.02em">Phase 3 design mocks</h1>
<p style="font-size:20px;color:var(--muted-foreground);margin-top:10px">Documents: a listing, a Word-like editor with styles, images, charts and tables, and PDF export</p>
<p style="margin-top:30px;font-size:15px">Plan: <b>10 · Phase 3 plan</b> (milestones P3-M0 … P3-M7) · Design choices: <b>11 · editor, document model and PDF pipeline</b></p>
<table style="margin-top:18px;font-size:16px;border-collapse:collapse">{rows}</table>
<div style="margin-top:26px;border:1.5px dashed var(--annot);color:var(--annot);border-radius:10px;padding:14px 18px;font-size:15px;max-width:980px;font-weight:600">
Draft for review. Orange numbered circles are design notes, not UI (explained in phase-3/design-mocks.md). Items tagged BACKLOG, LATER or STRETCH
are shown to reserve their place; they are not in the Phase 3 scope. The example document's numbers are illustrative content.</div>
<p style="margin-top:26px;color:var(--muted-foreground);font-size:14px">docs/phase-3 · plan 10 · design 11 · annotations in phase-3/design-mocks.md · tested schema proposal in phase-3/sql</p>
</div></body></html>"""


def main():
    cover_path = ROOT / "html" / "p3-cover.html"
    cover_path.write_text(cover_html())
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        page.goto(cover_path.as_uri())
        page.wait_for_timeout(150)
        cover_png = ROOT / "png" / "p3-cover.png"
        page.query_selector(".frame").screenshot(path=str(cover_png))
        browser.close()
    images = [Image.open(cover_png).convert("RGB")]
    for rel in PAGES:
        image = Image.open(ROOT / rel).convert("RGB")
        if image.width != 1440:  # the mermaid diagrams: scale to the page width on a white page
            height = round(image.height * 1440 / image.width)
            padded = Image.new("RGB", (1440, max(height + 120, 600)), "white")
            padded.paste(image.resize((1440, height)), (0, 60))
            image = padded
        images.append(image)
    images[0].save(ROOT / "Phase3-design-mocks.pdf", save_all=True, append_images=images[1:], resolution=110)
    print(f"wrote Phase3-design-mocks.pdf ({len(images)} pages)")


if __name__ == "__main__":
    main()
