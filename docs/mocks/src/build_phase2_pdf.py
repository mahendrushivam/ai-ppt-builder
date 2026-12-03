"""Builds mocks/Phase2-design-mocks.pdf: a cover page, the time-boxed build (P2-08 + timeline), then the full design
(diagrams and screens P2-01 … P2-07), one per page.

    python3 docs/mocks/src/build.py p2      # render the Phase 2 screens first
    python3 docs/mocks/src/build_phase2_pdf.py
"""
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
PAGES = ["png/p2-08-timebox-build.png", "png/p2-09-eval-dashboard.png", "flow/p2-timebox-timeline.png", "png/p2-00a-architecture.png", "png/p2-00b-eval-pipeline.png", "flow/p2-milestones.png",
         "png/p2-01-home-model-picker.png", "png/p2-02-chat-model-choice.png", "png/p2-03-quality-tab.png",
         "png/p2-04-settings-ai-models.png", "png/p2-05-eval-scorecard.png", "png/p2-06-eval-case-detail.png",
         "png/p2-07-model-and-quality-states.png"]
INDEX = [("P2-08", "Time-boxed build (under 5 h): model chooser, configuration, eval output"), ("P2-09", "Time-boxed build: evaluation dashboard for users"),
         ("—", "Time-boxed build: timeline"),
         ("P2-00a", "AI architecture (diagram)"), ("P2-00b", "Evaluation pipeline (diagram)"), ("—", "Full plan: milestone dependencies (diagram)"),
         ("P2-01", "Home: choose the model"), ("P2-02", "Editor: model choice in chat"), ("P2-03", "Editor: quality check"),
         ("P2-04", "Settings: AI models"), ("P2-05", "Model evaluation: scorecard (internal)"),
         ("P2-06", "Model evaluation: one case across models (internal)"), ("P2-07", "Model choice & quality: states")]
# The first three pages are what the time box builds (06); the rest is the full design (backlog, old-Plan.md).


def cover_html():
    rows = "".join(f'<tr><td style="padding:4px 18px 4px 0;font-weight:600;color:#4250d5">{a}</td><td style="padding:4px 0">{b}</td></tr>' for a, b in INDEX)
    return f"""<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="{(ROOT / 'src' / 'mock.css').as_uri()}"></head><body>
<div class="frame" style="background:#fff;padding:90px 110px">
<div class="logo" style="font-size:18px"><span class="mark" style="width:32px;height:32px">✦</span>AI Presentation Builder</div>
<h1 style="font-size:44px;margin-top:40px;letter-spacing:-0.02em">Phase 2 design mocks</h1>
<p style="font-size:20px;color:var(--muted-foreground);margin-top:10px">Multi-provider AI (Sarvam · Groq · Gemini), model choice, PPT quality check and model evaluation</p>
<p style="margin-top:30px;font-size:15px">Plan: <b>06 · time-boxed build, under 5 hours</b> (first three pages). The remaining pages are the full design, now the backlog (old-Plan.md).</p>
<table style="margin-top:18px;font-size:16px;border-collapse:collapse">{rows}</table>
<div style="margin-top:26px;border:1.5px dashed var(--annot);color:var(--annot);border-radius:10px;padding:14px 18px;font-size:15px;max-width:980px;font-weight:600">
Every score, time and cost shown is an illustrative placeholder: no model has been evaluated yet. The first real scorecard comes from your live `npm run eval` after the time box (06 §8).
Model names are examples from the candidate list; the evaluation decides which model is recommended.</div>
<p style="margin-top:26px;color:var(--muted-foreground);font-size:14px">docs/phase-2 · plan 06 · stack 07 · evaluation 08 · annotations in phase-2/design-mocks.md · 17 Nov 2026</p>
</div></body></html>"""


def main():
    cover_path = ROOT / "html" / "p2-cover.html"
    cover_path.write_text(cover_html())
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        page.goto(cover_path.as_uri())
        page.wait_for_timeout(150)
        cover_png = ROOT / "png" / "p2-cover.png"
        page.query_selector(".frame").screenshot(path=str(cover_png))
        browser.close()
    images = [Image.open(cover_png).convert("RGB")]
    for rel in PAGES:
        image = Image.open(ROOT / rel).convert("RGB")
        if image.width != 1440:  # the mermaid diagram: scale to the page width on a white page
            height = round(image.height * 1440 / image.width)
            padded = Image.new("RGB", (1440, max(height + 120, 600)), "white")
            padded.paste(image.resize((1440, height)), (0, 60))
            image = padded
        images.append(image)
    images[0].save(ROOT / "Phase2-design-mocks.pdf", save_all=True, append_images=images[1:], resolution=110)
    print(f"wrote Phase2-design-mocks.pdf ({len(images)} pages)")


if __name__ == "__main__":
    main()
