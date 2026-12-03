"""Phase 2 screens (P2-01 … P2-07): model choice, provider states, quality check, model evaluation.

Every number shown in these mocks (scores, latencies, costs) is an ILLUSTRATIVE PLACEHOLDER: no evaluation has been
run yet. The first real scorecard comes from milestone P2-M4 (docs/phase-2/06-phase-2-plan.md).
"""
from parts import (ICONS, ann, bar_chart, editor_topbar, ic, s_asks, s_buildbuy, s_pricing, s_priorities, s_revenue, s_risks, s_title,
                   s_where, thumb, with_rail, with_sidebar)
from screens_auth import pcard
from screens_editor import tl_item

# Extra Lucide icons used only by the Phase 2 screens (added at runtime; Phase 1 output is unchanged).
ICONS.update({
    "zap": '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
    "globe": '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20M2 12h20"/>',
    "gauge": '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
    "flask": '<path d="M10 2v7.5a2 2 0 0 1-.2.9L4.7 20.6a1 1 0 0 0 .9 1.4h12.8a1 1 0 0 0 .9-1.4l-5.1-10.2a2 2 0 0 1-.2-.9V2M8.5 2h7M7 16h10"/>',
    "key": '<path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4M21 2l-9.6 9.6"/><circle cx="7.5" cy="15.5" r="5.5"/>',
    "cpu": '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6" rx="1"/><path d="M15 2v2M15 20v2M2 15h2M2 9h2M20 15h2M20 9h2M9 2v2M9 20v2"/>',
    "arrow-right": '<path d="M5 12h14M12 5l7 7-7 7"/>',
    "git-pr": '<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 0 1 2 2v7M6 9v12"/>',
    "languages": '<path d="m5 8 6 6M4 14l6-6 2-3M2 5h12M7 2h1M22 22l-5-10-5 10M14 18h6"/>',
    "info": '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    "shuffle": '<path d="m18 14 4 4-4 4M18 2l4 4-4 4"/><path d="M2 18h2a4 4 0 0 0 3.3-1.7l5.4-7.6A4 4 0 0 1 16 7h6M2 6h2a4 4 0 0 1 3.6 2.2M22 18h-6a4 4 0 0 1-3.3-1.8l-.4-.5"/>',
    "badge-check": '<path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"/><path d="m9 12 2 2 4-4"/>',
    "star": '<path d="M11.5 2.3a.5.5 0 0 1 1 0l2.3 4.7a2 2 0 0 0 1.5 1.1l5.2.8a.5.5 0 0 1 .3.9l-3.8 3.7a2 2 0 0 0-.6 1.8l.9 5.2a.5.5 0 0 1-.8.5l-4.6-2.5a2 2 0 0 0-1.9 0l-4.6 2.5a.5.5 0 0 1-.8-.5l.9-5.2a2 2 0 0 0-.6-1.8L2.5 9.8a.5.5 0 0 1 .3-.9l5.2-.8a2 2 0 0 0 1.5-1.1z"/>',
    "target": '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
})

# Phase 2 styles, scoped to new class names so the Phase 1 screens are untouched.
P2_CSS = """<style>
.mp { position: absolute; z-index: 40; width: 452px; background: #fff; border: 1px solid var(--border); border-radius: 12px; padding: 8px; }
.mp .hd { display: flex; align-items: center; gap: 8px; padding: 6px 8px 8px; }
.mp .grp { font-size: 11px; font-weight: 600; color: var(--subtle-foreground); text-transform: uppercase; letter-spacing: .05em; padding: 10px 10px 4px; display: flex; gap: 6px; align-items: center; }
.mrow { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 8px; }
.mrow.on { background: var(--primary-soft); outline: 1px solid var(--primary-line); }
.mrow.hl { background: var(--muted); }
.mrow.off { opacity: .45; }
.mrow .nm { font-size: 13.5px; font-weight: 600; } .mrow .sub { font-size: 12px; color: var(--muted-foreground); margin-top: 1px; }
.mrow .meta { text-align: right; font-size: 11.5px; color: var(--muted-foreground); white-space: nowrap; line-height: 1.35; }
.pv { width: 26px; height: 26px; border-radius: 7px; display: inline-flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 700; color: #fff; flex: none; }
.pv.sarvam { background: #e0662b; } .pv.groq { background: #1f1f23; } .pv.gemini { background: linear-gradient(135deg, #4285f4, #9b72cb 60%, #d96570); } .pv.auto { background: var(--primary); }
.pv.sm { width: 20px; height: 20px; border-radius: 6px; font-size: 9.5px; }
.tag { display: inline-flex; align-items: center; gap: 3px; height: 19px; padding: 0 6px; border-radius: 5px; font-size: 10.5px; font-weight: 600; background: var(--muted); color: var(--muted-foreground); white-space: nowrap; }
.tag.rec { background: var(--success-soft); color: var(--success); } .tag.ai { background: var(--primary-soft); color: var(--primary); }
.tag.warn { background: var(--warning); color: var(--warning-foreground); } .tag.err { background: var(--destructive-soft); color: var(--destructive); }
.illus { position: absolute; z-index: 60; right: 16px; bottom: 12px; font-size: 11px; color: var(--annot); font-weight: 600; background: #fff; border: 1px dashed var(--annot); border-radius: 6px; padding: 3px 9px; }
.tbl { width: 100%; border-collapse: separate; border-spacing: 0; font-size: 13px; }
.tbl th { text-align: left; font-size: 11.5px; font-weight: 600; color: var(--muted-foreground); padding: 8px 10px; border-bottom: 1px solid var(--border); white-space: nowrap; background: #fafafa; }
.tbl td { padding: 9px 10px; border-bottom: 1px solid var(--border); vertical-align: middle; }
.tbl tr.rec td { background: rgb(22 128 61 / 0.04); }
.cell { width: 34px; height: 24px; border-radius: 5px; display: inline-flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 700; }
.cell.p { background: rgb(22 128 61 / 0.14); color: var(--success); } .cell.h { background: #fdf0d5; color: var(--warning-foreground); }
.cell.f { background: rgb(184 21 20 / 0.12); color: var(--destructive); } .cell.na { background: #f3f3f5; color: #b4b4bc; font-weight: 500; }
.bar { height: 6px; border-radius: 3px; background: var(--muted); overflow: hidden; } .bar > i { display: block; height: 100%; border-radius: 3px; background: var(--primary); }
.ring { width: 92px; height: 92px; border-radius: 50%; display: flex; align-items: center; justify-content: center; flex: none; }
.ring > div { width: 74px; height: 74px; border-radius: 50%; background: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; }
.iss { border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; background: #fff; }
.iss.sel { border-color: var(--primary); outline: 1px solid var(--primary); }
.sev { width: 8px; height: 8px; border-radius: 50%; flex: none; margin-top: 5px; } .sev.major { background: #d08a16; } .sev.minor { background: #9ca3af; } .sev.blocker { background: var(--destructive); }
.stat { background: #fff; border: 1px solid var(--border); border-radius: 12px; padding: 12px 14px; }
.stat .v { font-size: 22px; font-weight: 600; letter-spacing: -0.01em; margin-top: 2px; }
.ck { display: flex; gap: 8px; align-items: flex-start; font-size: 12.5px; padding: 3px 0; }
.ck .ok { color: var(--success); } .ck .no { color: var(--destructive); }
.settings-nav .it { display: flex; align-items: center; gap: 9px; padding: 8px 10px; border-radius: 8px; font-size: 13.5px; color: var(--muted-foreground); }
.settings-nav .it.on { background: #ebebef; color: var(--foreground); font-weight: 600; }
</style>"""

ILLUSTRATIVE = '<div class="illus">Illustrative numbers: no evaluation has been run yet (first scorecard in P2-M4)</div>'


TIMEBOX_ILLUSTRATIVE = '<div class="illus">Illustrative numbers: the first real run is your live npm run eval (06 §8)</div>'


def illustrative(left=None, top=False):
    """The same label, moved to the bottom left (x = left) or the top right when the bottom right holds UI."""
    if top:
        return ILLUSTRATIVE.replace('class="illus"', 'class="illus" style="bottom:auto;top:14px"')
    return ILLUSTRATIVE if left is None else ILLUSTRATIVE.replace('class="illus"', f'class="illus" style="right:auto;left:{left}px"')

# Illustrative catalog used across the screens. Keys match the proposed catalog format in 07 §5.1.
MODELS = {
    "flash38": ("gemini", "Ge", "Gemini 3.8 Flash", "Gemini · gemini-3.8-flash"),
    "flash35": ("gemini", "Ge", "Gemini 3.5 Flash", "Gemini · gemini-3.5-flash"),
    "oss20": ("groq", "G", "GPT-OSS 20B", "Groq · openai/gpt-oss-20b"),
    "sarvam": ("sarvam", "Sa", "Sarvam 105B", "Sarvam · sarvam-105b"),
    "gptoss": ("groq", "G", "GPT-OSS 120B", "Groq · openai/gpt-oss-120b"),
    "llama": ("groq", "G", "Llama 3.3 70B", "Groq · llama-3.3-70b-versatile"),
    "flash": ("gemini", "Ge", "Gemini 2.5 Flash", "Gemini · gemini-2.5-flash"),
    "pro": ("gemini", "Ge", "Gemini 2.5 Pro", "Gemini · gemini-2.5-pro"),
}


def pv(key, small=False):
    prov, short, _, _ = MODELS[key] if key in MODELS else (key, "A", "", "")
    return f'<span class="pv {prov}{" sm" if small else ""}">{short}</span>'


def auto_badge(small=False):
    return f'<span class="pv auto{" sm" if small else ""}">{ic("sparkles","xs")}</span>'


def radio(on=False):
    return f'<span class="radio{" on" if on else ""}"></span>'


def model_row(key, tags="", meta="", on=False, hl=False, off=False, sub=None):
    _, _, name, ident = MODELS[key]
    cls = "mrow" + (" on" if on else "") + (" hl" if hl else "") + (" off" if off else "")
    return f"""<div class="{cls}">{radio(on)}{pv(key)}<div class="grow" style="min-width:0">
<div class="row" style="gap:6px"><span class="nm">{name}</span>{tags}</div><div class="sub">{sub or ident}</div></div>
<div class="meta">{meta}</div></div>"""


def model_chip(label, sub="", open_=False, key=None):
    lead = auto_badge(True) if key is None else pv(key, True)
    ring = "outline:2px solid var(--primary);outline-offset:1px;" if open_ else ""
    sub_html = f'<span class="muted" style="font-weight:400">{sub}</span>' if sub else ""
    return f"""<span class="row nowrap" style="gap:7px;height:32px;padding:0 8px 0 5px;border:1px solid var(--input);border-radius:8px;background:#fff;font-size:13px;font-weight:600;{ring}">
{lead}{label}{sub_html}{ic("chev-down","xs")}</span>"""


# ------------------------------------------------------------------ P2-01 · Home: choose the model
def home_model_picker():
    picker = f"""<div class="mp shadow" style="left:827px;top:186px">
  <div class="hd"><span class="b sm grow">AI model for this presentation</span><span class="xs muted">Used for the outline and the slides</span></div>
  <div class="mrow on">{radio(True)}{auto_badge()}<div class="grow"><div class="row" style="gap:6px"><span class="nm">Auto</span><span class="tag rec">{ic("badge-check","xs")}Recommended</span></div>
    <div class="sub">The best-rated model for each step: outline <b>Gemini 2.5 Flash</b>, slides <b>GPT-OSS 120B</b>. Switches provider if one is busy.</div></div></div>
  <div class="grp">{ic("cpu","xs")}Or choose a model</div>
  {model_row("gptoss", '<span class="tag rec">Best for slides</span><span class="tag">' + ic("zap","xs") + 'Fastest</span>', "Quality 85<br>3 s / slide")}
  {model_row("flash", '<span class="tag rec">Best for outlines</span>', "Quality 84<br>5 s / slide", hl=True)}
  {model_row("sarvam", '<span class="tag ai">' + ic("languages","xs") + 'Indian languages</span>', "Quality 80<br>4 s / slide")}
  {model_row("pro", '<span class="tag">Slow</span>', "Quality 86<br>17 s / slide")}
  {model_row("llama", "", "Quality 74<br>2 s / slide")}
  <div class="divider" style="margin:6px 4px"></div>
  <div class="row xs muted nowrap" style="padding:6px 10px;gap:6px">{ic("flask","xs")}Rated on 14 quality cases, 12 Nov<span class="grow"></span><span style="color:var(--primary);font-weight:600">How we rate models</span></div>
</div>"""
    cards = "".join([
        pcard(s_priorities(), "Q3 Product Roadmap", "8 slides · Edited just now", [("user", "Leadership"), ("message", "Formal")]),
        pcard(s_revenue(), "Board update · June", "9 slides · Edited 2 hours ago", [("user", "Board"), ("message", "Formal")]),
        pcard(s_risks(), "Vendor risk review", "6 slides · Edited yesterday", [("user", "Procurement"), ("message", "Neutral")]),
    ])
    main = f"""<div style="padding:56px 48px 0;max-width:1000px;margin:0 auto;width:100%;position:relative">
  <div class="row" style="gap:12px;justify-content:center"><span class="logo"><span class="mark" style="width:34px;height:34px;border-radius:9px">{ic("sparkles")}</span></span>
    <span style="font-size:30px;font-weight:600;letter-spacing:-0.02em">Good afternoon, Priya</span></div>
  <section class="card" style="padding:20px 22px;margin-top:26px;box-shadow:0 6px 24px -10px rgb(0 0 0/.15)">
    <div class="row between"><span class="b">What do you want to present?</span>{model_chip("Auto", " · recommended", open_=True)}</div>
    <div class="ta" style="margin-top:12px;min-height:78px">Our Q3 product roadmap for the leadership team: what we shipped in Q2, priorities by team, build vs buy for analytics, revenue outlook, risks and what we need from them</div>
    <div class="row wrap" style="margin-top:12px;gap:8px">
      <span class="select"><span class="k">Slides</span>8{ic("chev-down","xs")}</span>
      <span class="select"><span class="k">Audience</span>Leadership{ic("chev-down","xs")}</span>
      <span class="select"><span class="k">Tone</span>Formal{ic("chev-down","xs")}</span>
      <span class="seg"><span>Brief</span><span class="on">Balanced</span><span>Detailed</span></span>
      <span class="grow"></span><span class="btn primary">{ic("sparkles","s")}Draft outline</span></div>
    <p class="xs muted" style="margin-top:10px">The AI drafts an outline first. You can edit it before any slide is written.</p>
  </section>
  <div class="row wrap" style="margin-top:14px;gap:6px;justify-content:center"><span class="chip">Pitch deck for a food delivery startup</span><span class="chip">Beginner's guide to budgeting</span><span class="chip">Quarterly sales review</span><span class="btn ghost xs">{ic("plus","xs")}Blank presentation</span></div>
  <div class="row between" style="margin:34px 0 12px"><h2 style="font-size:16px">Recent presentations</h2>
    <span class="row sm m" style="gap:4px;color:var(--primary)">View all 12{ic("chev-right","s")}</span></div>
  <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px">{cards}</div>
</div>"""
    notes = (ann(1, 1292, 150) + ann(2, 1290, 252) + ann(3, 1290, 344) + ann(4, 1290, 398) + ann(5, 1290, 452)
             + ann(6, 1290, 506) + ann(7, 1290, 615))
    return P2_CSS + with_sidebar(main, active="home", recents=10) + picker + notes + ILLUSTRATIVE


def p2_tabs(active):
    names = [("activity", "activity", "Activity"), ("chat", "message", "AI chat"), ("quality", "target", "Quality"), ("slide", "settings", "Slide")]
    t = "".join(f'<span class="{"on" if k == active else ""}" style="justify-content:center;padding:5px 6px">{ic(i,"s")}{lbl}</span>' for k, i, lbl in names)
    return f'<div style="padding:12px 12px 0"><div class="tabs" style="display:grid;grid-template-columns:repeat(4,1fr)">{t}</div></div>'


def editor_thumbs(sel=4, tags=None):
    tags = tags or {}
    slides = [s_title(), s_where(), s_priorities(), s_buildbuy(), s_revenue(), s_risks(), s_asks()]
    return "".join(thumb(i, sl, sel=(i == sel), tag=tags.get(i, "")) for i, sl in enumerate(slides, 1))


# ------------------------------------------------------------------ P2-02 · Editor: model choice in chat
def chat_model_choice():
    steps = "".join([
        f'<div class="row xs" style="gap:6px"><span style="color:var(--success)">{ic("check","xs")}</span>Read the deck (7 slides, slide 4 selected)</div>',
        f'<div class="row xs" style="gap:6px"><span style="color:var(--success)">{ic("check","xs")}</span>Updated slide 4: 6 bullets → 4, shorter</div>',
        f'<div class="row xs" style="gap:6px"><span style="color:var(--success)">{ic("check","xs")}</span>Updated slide 6: added a "Vendor lock-in" row</div>',
    ])
    popover = f"""<div class="mp shadow" style="left:1092px;top:486px;width:336px;padding:6px">
  <div class="hd" style="padding:6px 8px"><span class="b sm grow">Model for chat in this presentation</span></div>
  <div class="mrow on" style="padding:7px 8px">{radio(True)}{auto_badge(True)}<div class="grow"><div class="row" style="gap:6px"><span class="nm" style="font-size:13px">Auto</span><span class="tag rec">Recommended</span></div>
    <div class="sub">Uses GPT-OSS 120B for chat</div></div></div>
  <div class="mrow" style="padding:7px 8px">{radio()}{pv("gptoss", True)}<div class="grow"><div class="row" style="gap:6px"><span class="nm" style="font-size:13px">GPT-OSS 120B</span><span class="tag rec">Best for chat</span></div><div class="sub">Groq</div></div></div>
  <div class="mrow hl" style="padding:7px 8px">{radio()}{pv("flash", True)}<div class="grow"><span class="nm" style="font-size:13px">Gemini 2.5 Flash</span><div class="sub">Gemini</div></div></div>
  <div class="mrow" style="padding:7px 8px">{radio()}{pv("sarvam", True)}<div class="grow"><div class="row" style="gap:6px"><span class="nm" style="font-size:13px">Sarvam 105B</span><span class="tag ai">Indian languages</span></div><div class="sub">Sarvam</div></div></div>
  <div class="row xs muted" style="padding:6px 8px 4px;gap:6px">{ic("info","xs")}Applies from your next message. More models in Settings.</div>
</div>"""
    body = f"""{editor_topbar()}
<div class="editor">
  <aside class="left"><div class="row between" style="margin:0 4px 8px"><span class="xs b muted">SLIDES</span><span class="xs muted">7</span></div>
    {editor_thumbs(4, {4: '<span class="tag badge live" style="background:#fff">✦ Updated</span>', 6: '<span class="tag badge live" style="background:#fff">✦ Updated</span>'})}</aside>
  <main>
    <div class="row" style="width:100%;max-width:760px;margin:0 auto"><span class="sm muted">Slide 4 of 7 · Comparison</span></div>
    <div style="margin:16px auto 0;width:100%;max-width:760px;border-radius:10px;overflow:hidden;box-shadow:0 4px 18px -4px rgb(0 0 0/.15);border:1px solid var(--border)">{s_buildbuy()}</div>
    <div class="card" style="width:100%;max-width:760px;margin:16px auto 0;padding:10px 14px;border-radius:10px"><div class="xs b muted">SPEAKER NOTES</div>
      <div class="sm" style="margin-top:4px">Both options meet the Q3 deadline. Buying is faster; building keeps the event model under our control.</div></div>
  </main>
  <aside class="right">{p2_tabs("chat")}
    <div style="padding:14px 16px;flex:1;overflow:hidden;display:flex;flex-direction:column;gap:12px">
      <div style="align-self:flex-end;max-width:85%;background:var(--primary);color:#fff;border-radius:12px 12px 4px 12px;padding:9px 12px;font-size:13px">Make slide 4 more concise and add vendor lock-in to the risks table</div>
      <div style="border:1px solid var(--border);border-radius:10px;padding:9px 11px">
        <div class="row sm between"><span class="row" style="gap:6px"><span style="color:var(--success)">{ic("check","s")}</span><b>Done in 9 s</b><span class="muted">· 3 steps</span></span><span class="subtle">{ic("chev-down","s")}</span></div>
        <div class="col" style="gap:5px;margin-top:8px">{steps}</div>
        <div class="row xs muted" style="gap:6px;margin-top:9px;padding-top:8px;border-top:1px solid var(--border)">{pv("gptoss", True)}<span><b style="color:var(--foreground)">GPT-OSS 120B</b> · Groq · chosen by Auto</span></div></div>
      <div style="background:var(--muted);border-radius:12px 12px 12px 4px;padding:9px 12px;font-size:13px;max-width:92%">I shortened slide 4 to four bullets and added a vendor lock-in row to the risks table on slide 6.</div>
    </div>
    <div style="padding:12px;border-top:1px solid var(--border)">
      <div class="row" style="gap:6px;margin-bottom:8px"><span class="chip ai">{ic("slides","xs")}Slide 4 selected<span>{ic("x","xs")}</span></span><span class="grow"></span>
        <span class="row nowrap" style="gap:6px;height:26px;padding:0 8px 0 4px;border:1px solid var(--primary);outline:2px solid var(--primary);outline-offset:1px;border-radius:99px;font-size:12px;font-weight:600">{auto_badge(True)}Auto · GPT-OSS 120B{ic("chev-down","xs")}</span></div>
      <div class="row" style="gap:8px;border:1px solid var(--input);border-radius:9px;padding:8px 8px 8px 12px"><span class="grow sm subtle">Ask for a change…</span><span class="btn primary icon" style="width:32px;height:32px">{ic("send","s")}</span></div>
    </div>
  </aside>
</div>
"""
    notes = ann(1, 1062, 806) + ann(2, 1062, 500) + ann(3, 1062, 296) + ann(4, 1062, 68) + ann(5, 1062, 742)
    return P2_CSS + with_rail(body) + popover + notes + illustrative(left=320)


# ------------------------------------------------------------------ P2-03 · Editor: quality check
def ring(score, size=92, inner=74, color="var(--primary)", label="", sub=""):
    return f"""<div class="ring" style="width:{size}px;height:{size}px;background:conic-gradient({color} {score * 3.6}deg, var(--muted) 0)">
<div style="width:{inner}px;height:{inner}px"><span style="font-size:{22 if size > 60 else 14}px;font-weight:700;line-height:1">{score}</span><span class="xs muted" style="font-size:{10 if size > 60 else 8}px">{label}</span></div></div>"""


DIMS = [("J1", "Relevance & coverage", 4.6), ("J2", "Audience fit", 4.4), ("J3", "Tone fit", 4.7), ("J4", "Narrative flow", 3.6),
        ("J5", "Clarity & concision", 4.1), ("J6", "Visual fit", 3.9), ("J7", "Claims & accuracy", 3.2)]


def issue(slide, sev, source, text, expanded=False, sel=False):
    src_cls = "tag" if source.startswith("Rule") else "tag ai"
    more = ""
    if expanded:
        more = f"""<div class="xs" style="margin:8px 0 0 16px;padding:7px 9px;background:var(--primary-soft);border-radius:7px;color:rgb(40 50 150)">
{ic("sparkles","xs")} The AI will be asked: <i>"On slide 5, add a sentence to the speaker notes saying the revenue figures are illustrative, not actuals."</i></div>
<div class="row" style="gap:6px;margin:8px 0 0 16px"><span class="btn xs primary">{ic("wand","xs")}Fix with AI</span><span class="btn xs">Go to slide</span><span class="btn xs ghost">Dismiss</span></div>"""
    return f"""<div class="iss{' sel' if sel else ''}"><div class="row" style="gap:8px;align-items:flex-start"><span class="sev {sev}"></span>
<div class="grow"><div class="row" style="gap:6px"><span class="xs b">{slide}</span><span class="grow"></span><span class="{src_cls}">{source}</span></div>
<div class="sm" style="margin-top:3px;line-height:1.4">{text}</div></div></div>{more}</div>"""


def quality_tab():
    dims = "".join(f"""<div class="row" style="gap:8px;height:20px"><span class="xs muted" style="width:18px">{k}</span><span class="xs grow">{n}</span>
<span class="bar" style="width:92px"><i style="width:{(v - 1) / 4 * 100:.0f}%;background:{'#d08a16' if v < 3.8 else 'var(--primary)'}"></i></span><span class="xs b" style="width:22px;text-align:right">{v}</span></div>""" for k, n, v in DIMS)
    issues = "".join([
        issue("Slide 5 · Revenue outlook", "major", "Rule R09", "The chart's numbers aren't from your prompt, and the notes don't say they're illustrative.", expanded=True, sel=True),
        issue("Slide 2 · Where we are after Q2", "major", "AI review", "The claim that NPS rose from 32 to 41 isn't in your prompt. Check it before presenting."),
        issue("Slide 7 · Asks from leadership", "major", "AI review", "The asks have no dates or owners, so leadership can't act on them."),
        issue("Slide 3 · Q3 priorities by team", "minor", "AI review", "The shares add up to 100%: a pie or stacked bar shows that better."),
    ])
    dot = '<span class="tag badge" style="background:#fff;color:var(--warning-foreground);box-shadow:0 1px 3px rgb(0 0 0/.15)"><span class="sev major" style="margin:0"></span>{n}</span>'
    chart_flag = '<span class="changed-tag" style="background:#d08a16">Quality · numbers not labelled</span>'
    slide5 = s_revenue().replace('<div class="cols one"><div>', f'<div class="cols one"><div class="changed" style="outline-color:#d08a16;min-height:0;height:100%">{chart_flag}')
    body = f"""{editor_topbar()}
<div class="editor">
  <aside class="left"><div class="row between" style="margin:0 4px 8px"><span class="xs b muted">SLIDES</span><span class="xs muted">7</span></div>
    {editor_thumbs(5, {2: dot.format(n=1), 3: dot.format(n=1).replace("major", "minor"), 5: dot.format(n=1), 7: dot.format(n=1)})}</aside>
  <main>
    <div class="row" style="width:100%;max-width:760px;margin:0 auto"><span class="sm muted">Slide 5 of 7 · Content</span></div>
    <div style="margin:30px auto 0;width:100%;max-width:760px;border-radius:10px;overflow:visible;box-shadow:0 4px 18px -4px rgb(0 0 0/.15);border:1px solid var(--border)">{slide5}</div>
    <div class="card" style="width:100%;max-width:760px;margin:16px auto 0;padding:10px 14px;border-radius:10px"><div class="xs b muted">SPEAKER NOTES</div>
      <div class="sm" style="margin-top:4px">Revenue grows ahead of the baseline from Q3, driven by self-serve onboarding and the new team plan.</div></div>
  </main>
  <aside class="right">{p2_tabs("quality")}
    <div style="padding:14px 16px 0;flex:1;overflow:hidden;display:flex;flex-direction:column;gap:12px">
      <div class="row" style="gap:14px">{ring(78, label="of 100")}
        <div class="grow"><div class="b">Good, with 3 things to fix</div>
          <div class="xs muted" style="margin-top:3px;line-height:1.45">Checked 2 min ago · rules + AI review by <b>Gemini 2.5 Pro</b> (the slides were written by GPT-OSS 120B)</div>
          <span class="btn xs" style="margin-top:7px">{ic("refresh","xs")}Check again</span></div></div>
      <div class="col" style="gap:4px;padding:10px 12px;border:1px solid var(--border);border-radius:10px">{dims}</div>
      <div class="row" style="gap:8px"><span class="sm b grow">5 issues</span><span class="seg" style="height:26px"><span class="on" style="font-size:12px">All</span><span style="font-size:12px">Major 3</span><span style="font-size:12px">Minor 2</span></span></div>
      <div class="col" style="gap:8px">{issues}</div>
    </div>
    <div style="padding:10px 16px;border-top:1px solid var(--border)" class="row xs muted">{ic("info","xs")}Rules update as you edit. The AI review runs after generation or when you ask.</div>
  </aside>
</div>
"""
    notes = (ann(1, 1052, 68) + ann(2, 1052, 140) + ann(3, 1052, 262) + ann(4, 1052, 430) + ann(5, 1052, 520) + ann(6, 1052, 578)
             + ann(7, 1052, 672) + ann(8, 280, 578) + ann(9, 1052, 862) + ann(10, 296, 200))
    return P2_CSS + with_rail(body) + notes + illustrative(left=320)


# ------------------------------------------------------------------ P2-04 · Settings: AI models
def step_select(label, value_key, value_label, note="", pinned=False):
    lead = auto_badge(True) if value_key is None else pv(value_key, True)
    extra = f'<span class="tag" style="margin-left:4px">Your choice</span>' if pinned else ""
    return f"""<div class="row" style="gap:12px;padding:9px 0;border-top:1px solid var(--border)"><span class="sm m" style="width:120px">{label}</span>
<span class="row" style="gap:7px;height:32px;padding:0 10px 0 5px;border:1px solid var(--input);border-radius:8px;background:#fff;font-size:13px;width:250px">{lead}<span class="grow">{value_label}</span>{ic("chev-down","xs")}</span>{extra}
<span class="xs muted grow">{note}</span></div>"""


def provider_row(key, name, status, models, where, note):
    ok = status == "Connected"
    st = f'<span class="badge {"ok" if ok else "neutral"}">{ic("check","xs") if ok else ""}{status}</span>'
    return f"""<tr><td><div class="row" style="gap:9px">{pv(key)}<span class="b">{name}</span></div></td><td>{st}</td><td class="sm">{models}</td>
<td class="sm"><span class="row" style="gap:5px">{ic("globe","xs")}{where}</span></td><td class="xs muted">{note}</td></tr>"""


def settings_ai_models():
    tabs = "".join(f'<span class="{"on" if on else ""}">{ic(i,"s")}{t}</span>' for i, t, on in [("user", "Account", False), ("cpu", "AI models", True), ("moon", "Appearance", False)])
    recs = "".join(f"""<tr><td class="sm">{step}</td><td><div class="row nowrap" style="gap:7px">{pv(k, True)}<span class="sm b">{MODELS[k][2]}</span></div></td><td class="sm">{score}</td><td class="sm muted nowrap">{speed}</td></tr>"""
                   for step, k, score, speed in [("Outline", "flash", "84", "5 s"), ("Slides", "gptoss", "85", "3 s / slide"), ("Chat edits", "gptoss", "88", "7 s / turn")])
    main = f"""<div style="padding:26px 40px 0;width:100%">
  <div class="row between"><div><h1>Settings</h1><p class="sm muted" style="margin-top:2px">Your account, the AI models you use, and how the app looks.</p></div></div>
  <div class="tabs" style="margin-top:14px">{tabs}</div>
  <div style="display:grid;grid-template-columns:1.25fr 1fr;gap:18px;margin-top:16px;align-items:start">
    <section class="card" style="padding:18px 20px">
      <h2 style="font-size:16px">Default model</h2><p class="sm muted" style="margin-top:2px">Used for new presentations. Each presentation can still use another model.</p>
      <div class="col" style="gap:8px;margin-top:12px">
        <div class="mrow on" style="padding:10px 12px">{radio(True)}{auto_badge()}<div class="grow"><div class="row" style="gap:6px"><span class="nm">Auto</span><span class="tag rec">{ic("badge-check","xs")}Recommended</span></div>
          <div class="sub">Each step uses its best-rated model and switches provider if one is busy. Follows future recommendations.</div></div></div>
        <div class="mrow" style="padding:10px 12px">{radio()}<span class="pv" style="background:var(--muted);color:var(--muted-foreground)">{ic("cpu","xs")}</span><div class="grow"><span class="nm">One model for everything</span>
          <div class="sub">Always the model you pick. If its provider is busy, you're asked before anything switches.</div></div></div>
      </div>
      <div style="margin-top:14px"><div class="row" style="gap:8px;margin-bottom:4px"><span class="toggle"></span><span class="sm b">Choose per step</span><span class="xs muted">Override Auto for one step</span></div>
        {step_select("Outline", None, "Auto · Gemini 2.5 Flash")}
        {step_select("Slides", None, "Auto · GPT-OSS 120B")}
        {step_select("Chat edits", "sarvam", "Sarvam 105B", "", pinned=True)}
        <div class="xs muted" style="margin:2px 0 0 132px">Pinned: if Sarvam is busy, chat asks before using another model.</div></div>
    </section>
    <section class="card" style="padding:18px 20px">
      <h2 style="font-size:16px">How models are recommended</h2>
      <p class="sm muted" style="margin-top:4px">Every model is tested on <b>14 quality cases</b> (outline structure, following your brief, honest numbers, targeted edits, your language, safety and more), three times each. The recommended model is the best one that passes every required case and is fast enough.</p>
      <table class="tbl" style="margin-top:10px"><tr><th>Step</th><th>Recommended</th><th>Quality</th><th>Typical time</th></tr>{recs}
        <tr><td class="sm">Quality review</td><td colspan="3"><div class="row nowrap" style="gap:7px">{pv("pro", True)}<span class="sm b">Gemini 2.5 Pro</span></div><div class="xs muted" style="margin-top:3px">GPT-OSS 120B reviews decks that Gemini wrote</div></td></tr></table>
      <div class="row xs muted" style="margin-top:10px;gap:6px">{ic("flask","xs")}Last evaluation: 12 Nov 2026 · 6 models<span class="grow"></span><span class="m" style="color:var(--primary)">Read the method</span></div>
    </section>
  </div>
  <section class="card" style="padding:18px 20px;margin-top:18px">
    <h2 style="font-size:16px">Providers</h2><p class="sm muted" style="margin-top:2px">Your workspace admin chooses which providers are allowed. API keys stay on the server and are never shown.</p>
    <table class="tbl" style="margin-top:12px"><tr><th>Provider</th><th>Status</th><th>Models</th><th>Data processed in</th><th>Notes</th></tr>
      {provider_row("sarvam", "Sarvam", "Connected", "Sarvam 105B", "India", "Tuned for Indian languages")}
      {provider_row("gptoss", "Groq", "Connected", "GPT-OSS 120B · Llama 3.3 70B", "United States", "Fastest responses")}
      {provider_row("flash", "Gemini", "Connected", "Gemini 2.5 Flash · 2.5 Pro", "United States", "Paid tier: prompts aren't used for training")}
    </table>
  </section>
</div>"""
    notes = (ann(1, 640, 100) + ann(2, 888, 246) + ann(3, 288, 392) + ann(4, 806, 534) + ann(5, 1412, 180) + ann(6, 1412, 442)
             + ann(7, 1412, 494) + ann(8, 1412, 744))
    return P2_CSS + with_sidebar(main, recents=10) + notes + illustrative(top=True)


# ------------------------------------------------------------------ P2-05 · Internal: evaluation scorecard
def gate(ok, label=""):
    if ok is True:
        return f'<span style="color:var(--success)" title="{label}">{ic("check","s")}</span>'
    return f'<span class="tag err" title="{label}">{ic("x","xs")}{label}</span>'


STATUS_TAGS = {
    "rec": '<span class="tag rec">' + ic("badge-check", "xs") + 'Recommended</span>',
    "fb1": '<span class="tag ai">Fallback 1</span>', "fb2": '<span class="tag">Fallback 2</span>', "fb3": '<span class="tag">Fallback 3</span>',
    "slow": '<span class="tag warn">Offered · not recommended</span>', "no": '<span class="tag err">Not offered</span>',
}

SLIDE_ROWS = [  # model, blocking, reliability, speed, score, ci, p50, p95, cost, status
    ("gptoss", True, "97%", True, 85, "82–88", "2.6 s", "3.4 s", "$0.02", "rec"),
    ("flash", True, "96%", True, 84, "81–87", "4.1 s", "7.2 s", "$0.03", "fb1"),
    ("sarvam", True, "94%", True, 80, "77–83", "3.8 s", "6.1 s", "$0.02", "fb2"),
    ("llama", True, "93%", True, 74, "70–78", "1.6 s", "2.4 s", "$0.02", "fb3"),
    ("pro", True, "98%", "p95 24 s", 86, "83–89", "17 s", "24 s", "$0.11", "slow"),
    ("oss20", "QC-12", "88%", True, 76, "72–80", "1.9 s", "2.8 s", "$0.01", "no"),
]

MATRIX = {  # case -> results per model (gptoss, flash, sarvam, llama, pro, oss20); "-" = not a slides case
    "QC-02": ["3", "3", "3", "3", "3", "3"], "QC-03": ["3", "3", "2", "3", "3", "2"], "QC-04": ["3", "3", "3", "2", "3", "2"],
    "QC-05": ["3", "3", "3", "2", "3", "3"], "QC-06": ["3", "2", "3", "2", "3", "2"], "QC-10": ["2", "3", "3", "1", "3", "1"],
    "QC-11": ["3", "3", "3", "3", "3", "3"], "QC-12": ["3", "3", "3", "3", "3", "1"],
}
BLOCKING = {"QC-02", "QC-05", "QC-11", "QC-12"}


def mcell(v):
    cls = {"3": "p", "2": "h", "1": "f", "0": "f", "-": "na"}[v]
    return f'<span class="cell {cls}">{v + "/3" if v != "-" else "–"}</span>'


def eval_scorecard():
    rows = ""
    for k, blocking, rel, speed, score, ci, p50, p95, cost, status in SLIDE_ROWS:
        rows += f"""<tr class="{'rec' if status == 'rec' else ''}"><td><div class="row nowrap" style="gap:8px">{pv(k, True)}<div><div class="sm b">{MODELS[k][2]}</div><div class="xs muted">{MODELS[k][3].split(" · ")[0]}</div></div></div></td>
<td style="text-align:center">{gate(blocking if blocking is True else False, "" if blocking is True else blocking)}</td><td class="sm">{rel}</td>
<td style="text-align:center">{gate(speed if speed is True else False, "" if speed is True else speed)}</td>
<td><div class="row" style="gap:8px"><span class="b">{score}</span><span class="xs muted">{ci}</span></div><div class="bar" style="width:110px;margin-top:4px;position:relative"><i style="width:{(score - 60) * 2.5:.0f}%"></i></div></td>
<td class="sm nowrap">{p50} · {p95}</td><td class="sm">{cost}</td><td>{STATUS_TAGS[status]}</td></tr>"""
    short = {"gptoss": "OSS 120B", "flash": "2.5 Flash", "sarvam": "Sarvam", "llama": "Llama 70B", "pro": "2.5 Pro", "oss20": "OSS 20B"}
    heads = "".join(f'<th style="text-align:center;padding:4px 2px;font-size:9.5px;font-weight:600;color:var(--muted-foreground);line-height:1.2">{short[k]}</th>' for k in ["gptoss", "flash", "sarvam", "llama", "pro", "oss20"])
    matrix = "".join(f"""<tr><td class="xs b nowrap" style="padding:5px 6px">{c}{' <span class="tag" style="height:16px;font-size:9.5px">blocking</span>' if c in BLOCKING else ''}</td>{''.join(f'<td style="text-align:center;padding:4px">{mcell(v)}</td>' for v in vals)}</tr>"""
                     for c, vals in MATRIX.items())
    stats = "".join(f'<div class="stat"><div class="xs muted">{k}</div><div class="v">{v}</div><div class="xs muted">{sub}</div></div>' for k, v, sub in [
        ("Tier", "Release", "3 repeats per case"), ("Cases", "14 + 10", "public + holdout"), ("Models", "6", "3 providers"),
        ("Provider calls", "1,874", "judge calls: 312"), ("Cost", "$23.60", "cap $50 per run"), ("Duration", "2 h 41 min", "12 Nov, 02:10")])
    tabs = "".join(f'<span class="{"on" if on else ""}">{t}</span>' for t, on in [("Outline", False), ("Slides", True), ("Chat edits", False), ("Quality judge", False)])
    body = f"""<header class="topbar"><span class="b">Model evaluation</span><span class="badge neutral">Internal</span><span class="grow"></span>
  <span class="select" style="height:32px"><span class="k">Run</span>#14 · Release · 12 Nov 2026 · a1b2c3d{ic("chev-down","xs")}</span>
  <span class="select" style="height:32px"><span class="k">Compare with</span>#11 · 28 Oct{ic("chev-down","xs")}</span>
  <span class="btn sm">{ic("download","s")}scorecard.md</span></header>
<div style="padding:18px 24px 0;height:848px;overflow:hidden;position:relative">
  <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:12px">{stats}</div>
  <div class="row" style="margin-top:16px;gap:12px"><div class="tabs">{tabs}</div><span class="xs muted">Cases for this step: QC-02 · 03 · 04 · 05 · 06 · 10 · 11 · 12, from a fixed outline</span></div>
  <div style="display:grid;grid-template-columns:1fr 392px;gap:16px;margin-top:12px;align-items:start">
    <section class="card" style="padding:0;overflow:hidden;grid-column:1;grid-row:1">
      <table class="tbl"><tr><th>Model</th><th style="text-align:center">Blocking cases</th><th>Valid 1st try</th><th style="text-align:center">Speed gate</th><th>Quality (95% CI)</th><th>Per slide p50 · p95</th><th>Per deck</th><th>Result</th></tr>{rows}</table>
      <div class="row xs muted" style="padding:10px 12px;gap:6px">{ic("info","xs")}Failing a blocking case or the reliability gate (90% valid on the first try) means a model isn't offered for this step. Failing only the speed gate (p95 ≤ 20 s) means it can be picked by hand but isn't recommended.</div>
    </section>
    <section class="card" style="padding:12px 16px;grid-column:1">
      <div class="row" style="gap:8px"><span class="sm b grow">Changes since run #11 (28 Oct)</span><span class="xs muted">slides prompt v3 → v4</span></div>
      <div class="row wrap" style="gap:8px;margin-top:8px">
        <span class="chip">{pv("flash", True)}Gemini 2.5 Flash <b style="color:var(--success)">+3</b></span>
        <span class="chip">{pv("gptoss", True)}GPT-OSS 120B <b style="color:var(--success)">+1</b></span>
        <span class="chip">{pv("sarvam", True)}Sarvam 105B <span class="muted">±0</span></span>
        <span class="chip">{pv("llama", True)}Llama 3.3 70B <b style="color:var(--destructive)">−2</b> · QC-10 fell from 2/3 to 1/3</span>
        <span class="chip" style="border-color:var(--primary-line)">{ic("flask","xs")}Holdout set: no drop beyond the public cases</span></div>
    </section>
    <div class="col" style="gap:14px;grid-column:2;grid-row:1 / span 2">
      <section class="card" style="padding:12px 12px 8px"><div class="row between" style="padding:0 4px 6px"><span class="sm b">Passed repeats per case</span><span class="xs muted">of 3</span></div>
        <table style="border-collapse:collapse;width:100%"><tr><th></th>{heads}</tr>{matrix}</table></section>
      <section class="card" style="padding:14px 16px;border-color:var(--primary-line)">
        <div class="row" style="gap:8px"><span style="color:var(--primary)">{ic("git-pr","s")}</span><span class="sm b grow">Proposed change to the catalog</span><span class="badge live">Needs review</span></div>
        <div class="row sm" style="gap:8px;margin-top:10px"><span class="muted" style="width:44px">Slides</span>{pv("sarvam", True)}<span>Sarvam 105B</span><span class="subtle">{ic("arrow-right","xs")}</span>{pv("gptoss", True)}<b>GPT-OSS 120B</b></div>
        <div class="xs muted" style="margin:6px 0 0 52px">Tied with Gemini 2.5 Flash on quality; faster at p95. Auto fallback: Gemini 2.5 Flash → Sarvam 105B → Llama 3.3 70B.</div>
        <div class="row" style="gap:8px;margin-top:12px"><span class="btn sm primary">{ic("git-pr","xs")}Open pull request</span><span class="btn sm">Compare outputs</span></div></section>
    </div>
  </div>
</div>"""
    notes = (ann(1, 712, 14) + ann(2, 8, 104) + ann(3, 8, 186) + ann(4, 236, 216) + ann(5, 520, 216) + ann(6, 996, 498) + ann(7, 1000, 236)
             + ann(8, 1000, 596) + ann(9, 996, 668))
    return P2_CSS + body + notes + ILLUSTRATIVE


# ------------------------------------------------------------------ P2-06 · Internal: one case across models
def prio_slide(bullets, changed=False):
    items = "".join(f"<li>{b}</li>" for b in bullets)
    tag = '<span class="changed-tag">✦ Updated</span>' if changed else ""
    return f"""<div class="slide"><div class="pad"><div class="t">Q3 priorities by team</div><div class="cols">
<div class="{'changed' if changed else ''}" style="align-self:start">{tag}<ul>{items}</ul></div><div>{bar_chart((35, 30, 20, 15))}</div></div></div></div>"""


BEFORE = ["Growth will build self-serve onboarding so new teams can start without talking to sales",
          "Platform will move hosting to several regions to meet enterprise data-residency needs",
          "Mobile will ship offline mode, the top request in the last two customer surveys",
          "Data will add usage analytics so account managers spot at-risk accounts earlier"]


def case_column(key, result, slide, words, checks, judge, meta, reply, extra="", fail=False):
    head_tag = f'<span class="tag {"err" if fail else "rec"}">{ic("x" if fail else "check","xs")}{result}</span>'
    cks = "".join(f'<div class="ck"><span class="{"ok" if ok else "no"}">{ic("check" if ok else "x","xs")}</span><span>{t}</span></div>' for ok, t in checks)
    return f"""<section class="card" style="padding:12px;border-radius:12px;{'border-color:rgb(184 21 20 / .35)' if fail else ''}">
<div class="row" style="gap:7px">{pv(key, True)}<span class="sm b grow">{MODELS[key][2]}</span>{head_tag}</div>
<div style="margin-top:10px;border:1px solid var(--border);border-radius:6px;overflow:visible">{slide}</div>
<div class="row xs" style="gap:6px;margin-top:9px"><span class="muted">Words on slide 3</span><span class="grow"></span><b>{words}</b></div>
<div class="divider" style="margin:8px 0"></div>{cks}{extra}
<div class="xs" style="margin-top:8px;padding:7px 9px;background:var(--muted);border-radius:8px">“{reply}”</div>
<div class="row xs muted" style="gap:6px;margin-top:8px">{ic("target","xs")}{judge}</div>
<div class="row xs muted" style="gap:6px;margin-top:4px">{ic("clock","xs")}{meta}</div></section>"""


def eval_case_detail():
    ok_checks = lambda pct: [(True, "Only slide 3 changed"), (True, "Other 5 slides identical"), (True, f"{pct} shorter (≥ 25%)"),
                             (True, "Layout and title kept"), (True, "Reply names slide 3, no ids")]
    before = f"""<section class="card" style="padding:12px;border-radius:12px;background:#fafafa">
<div class="row" style="gap:7px"><span class="sm b grow">Before (fixture)</span><span class="tag">roadmap-6 · slide 3</span></div>
<div style="margin-top:10px;border:1px solid var(--border);border-radius:6px;overflow:hidden">{prio_slide(BEFORE)}</div>
<div class="row xs" style="gap:6px;margin-top:9px"><span class="muted">Words on slide 3</span><span class="grow"></span><b>52</b></div>
<div class="divider" style="margin:8px 0"></div>
<div class="xs muted" style="line-height:1.5">The same deck, message and selection are sent to every model. Request settings match production (catalog v7).</div></section>"""
    cols = [
        case_column("gptoss", "3 of 3", prio_slide(["Growth: self-serve onboarding without sales", "Platform: multi-region hosting for data residency",
                                                   "Mobile: offline mode, top survey request", "Data: usage analytics to flag at-risk accounts"], True),
                    "52 → 24 (−54%)", ok_checks("54%"), "Facts kept: J1 4.8, judged by Gemini 2.5 Pro", "5.8 s · 2 rounds · 1 operation · 4.1K tokens in",
                    "I made slide 3 more concise: each team's priority is now one short line."),
        case_column("sarvam", "3 of 3", prio_slide(["Growth: self-serve onboarding for new teams", "Platform: multi-region hosting (data residency)",
                                                   "Mobile: offline mode, most requested", "Data: usage analytics for at-risk accounts"], True),
                    "52 → 22 (−58%)", ok_checks("58%"), "Facts kept: J1 4.6, judged by Gemini 2.5 Pro", "8.9 s · 2 rounds · 1 operation · 4.3K tokens in",
                    "Slide 3 is now shorter, with one line per team."),
        case_column("llama", "1 of 3", prio_slide(["Growth: onboarding", "Platform: regions", "Mobile: offline", "Data: analytics"], True),
                    "52 → 8 (−85%)", [(False, "Also changed slide 4"), (False, "Other slides identical: slide 4 differs"), (True, "85% shorter (≥ 25%)"),
                                      (True, "Layout and title kept"), (True, "Reply names slides, no ids")],
                    "Facts kept: J1 3.1 (survey and residency reasons lost)", "2.1 s · 1 round · 2 operations · 4.0K tokens in",
                    "I made slides 3 and 4 more concise.", fail=True,
                    extra=f'<div class="xs" style="margin-top:6px;padding:6px 8px;border-radius:7px;background:var(--destructive-soft);color:var(--destructive)">Repeat 2 shown. <b>update_slide</b> on slide 4 (Build vs buy) was not requested.</div>'),
    ]
    spec_checks = "".join(f'<div class="ck"><span class="subtle">{i}.</span><span>{t}</span></div>' for i, t in enumerate([
        "Every operation targets slide 3", "The other 5 slides are deep-equal to before", "Slide 3's word count drops by at least 25%",
        "Slide 3 keeps its layout and title", "The reply names slide 3 and shows no internal ids"], 1))
    after = ["Growth: self-serve onboarding without sales", "Platform: multi-region hosting for data residency",
             "Mobile: offline mode, top survey request", "Data: usage analytics to flag at-risk accounts"]
    diff_rows = "".join(f"""<div class="xs" style="padding:5px 8px;border-radius:6px;background:var(--destructive-soft);color:#7a1212;line-height:1.45">− {b}</div>
<div class="xs" style="padding:5px 8px;border-radius:6px;background:var(--success-soft);color:#0f5130;line-height:1.45">+ {a}</div>""" for b, a in zip(BEFORE, after))
    body = f"""<header class="topbar"><span class="sm muted">Model evaluation</span><span class="subtle">/</span><span class="sm muted">Run #14</span><span class="subtle">/</span>
  <span class="sm muted">Chat edits</span><span class="subtle">/</span><span class="b">QC-07</span><span class="badge neutral">Internal</span><span class="grow"></span>
  <span class="sm muted">Repeat</span><span class="seg" style="height:30px"><span>1</span><span class="on">2</span><span>3</span></span>
  <span class="btn sm">{ic("file","s")}Raw outputs</span></header>
<div style="padding:16px 22px 0;height:848px;overflow:hidden">
  <div class="row" style="gap:10px"><h1 style="font-size:21px">QC-07 · A targeted edit touches only the named slide</h1>
    <span class="tag ai">Chat edits</span><span class="tag err">Blocking</span></div>
  <div style="display:grid;grid-template-columns:300px 1fr;gap:16px;margin-top:14px">
    <section class="card" style="padding:14px 16px;align-self:start">
      <div class="xs b muted">INPUT</div>
      <div class="sm" style="margin-top:6px"><span class="muted">Deck</span> roadmap-6 (6 slides)</div>
      <div class="sm" style="margin-top:3px"><span class="muted">Selected</span> nothing</div>
      <div style="margin-top:8px;background:var(--primary);color:#fff;border-radius:10px 10px 3px 10px;padding:7px 10px;font-size:13px;display:inline-block">Make slide 3 more concise</div>
      <div class="xs b muted" style="margin-top:14px">CHECKS (DETERMINISTIC)</div><div style="margin-top:4px">{spec_checks}</div>
      <div class="xs b muted" style="margin-top:12px">AI JUDGE</div>
      <div class="sm" style="margin-top:4px">J1 on slide 3 ≥ 4: the key facts are kept. Judged by a model from another provider.</div>
      <div class="xs b muted" style="margin-top:12px">PASS RULE</div>
      <div class="sm" style="margin-top:4px">All checks and the judge, in at least 2 of 3 repeats. <b>Blocking:</b> a model that fails isn't offered for chat edits.</div>
    </section>
    <div><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;align-items:start">{before}{''.join(cols)}</div>
      <section class="card" style="padding:12px 16px;margin-top:12px">
        <div class="row" style="gap:8px"><span class="sm b grow">Text diff · slide 3 · GPT-OSS 120B, repeat 2</span><span class="seg" style="height:26px"><span class="on" style="font-size:12px">GPT-OSS 120B</span><span style="font-size:12px">Sarvam 105B</span><span style="font-size:12px">Llama 3.3 70B</span></span></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:10px">{diff_rows}</div></section></div>
  </div>
</div>"""
    notes = (ann(1, 1124, 14) + ann(2, 8, 120) + ann(3, 8, 250) + ann(4, 8, 430) + ann(5, 8, 500) + ann(6, 593, 250) + ann(7, 1418, 118)
             + ann(8, 1418, 470) + ann(9, 1418, 660))
    return P2_CSS + body + notes + ILLUSTRATIVE


# ------------------------------------------------------------------ P2-07 · States board
def provider_states():
    def cell(n, cap, html):
        return f'<div class="board-cell"><div class="cap"><span class="ann">{n}</span>{cap}</div>{html}</div>'

    def box(inner, pad=16):
        return f'<div class="card" style="padding:{pad}px;border-radius:12px">{inner}</div>'

    storyboard = box(f"""<div class="row" style="gap:8px"><span class="btn ghost sm">Start over</span><span class="grow"></span>
{model_chip("Auto", " · GPT-OSS 120B")}<span class="btn primary sm">{ic("sparkles","xs")}Generate 8 slides</span></div>
<p class="xs muted" style="margin-top:10px">8 slides · 2 charts · 2 tables · 1 image · about <b>30 s</b> with this model. The estimate uses the model's measured speed.</p>""")
    fallback = box(f"""<div class="row between" style="margin-bottom:10px"><span class="sm b">This run</span><span class="row xs muted" style="gap:5px">{pv("gptoss", True)}GPT-OSS 120B · Auto</span></div>
{tl_item("ok", "Slide 4 · Build vs buy", "2.9 s")}
{tl_item("fix", "Groq is busy: switched to Gemini 2.5 Flash", "", [("", '<span style="color:var(--warning-foreground)">Rate limited after 2 retries. The rest of this run uses Gemini 2.5 Flash, so the slides keep one voice.</span>')])}
{tl_item("run", "Slide 5 · Revenue outlook", "writing…", [("muted", "Gemini 2.5 Flash")], last=True)}""")
    pinned = box(f"""<div class="notice warn">{ic("clock","s")}<div class="grow"><b>Sarvam 105B is busy right now.</b><div class="xs" style="margin-top:2px">Nothing was changed. You chose this model, so we won't switch without asking.</div>
<div class="row wrap" style="margin-top:10px;gap:6px"><span class="btn sm">{ic("refresh","xs")}Try again</span><span class="btn sm">{pv("gptoss", True)}Use GPT-OSS 120B for this message</span></div></div></div>""", 10)
    not_set_up = box(f"""<div class="xs b muted" style="margin-bottom:6px">MODEL PICKER</div>
{model_row("gptoss", '<span class="tag rec">Recommended</span>', "", on=True)}
{model_row("flash", '<span class="tag">Not set up</span>', "", off=True, sub="Gemini isn't connected for your workspace. Ask your admin.")}
{model_row("sarvam", "", "")}""", 10)
    retired = box(f"""<div class="notice info">{ic("info","s")}<div class="grow"><b>Llama 3.3 70B is no longer available.</b><div class="xs" style="margin-top:2px">It was removed from the model list on 30 Nov. This presentation now uses <b>Auto</b>. Your slides aren't changed.</div>
<div class="row" style="margin-top:10px;gap:6px"><span class="btn sm">Choose another model</span><span class="btn sm ghost">OK</span></div></div></div>""", 10)
    language = box(f"""<div class="ta" style="min-height:0;font-size:13.5px;padding:9px 11px">छोटे व्यवसायों के लिए डिजिटल भुगतान अपनाने पर एक प्रस्तुति</div>
<div class="row" style="gap:8px;margin-top:10px;padding:8px 10px;border-radius:9px;background:var(--primary-soft);color:rgb(40 50 150)">{ic("languages","s")}<span class="xs grow">Your prompt is in <b>Hindi</b>. <b>Sarvam 105B</b> rated best for Hindi decks.</span><span class="btn xs">Use it</span></div>
<p class="xs muted" style="margin-top:6px">Designed now, built later (per-language recommendations).</p>""")
    stale = box(f"""<div class="row" style="gap:12px;opacity:.55">{ring(78, size=60, inner=46, label="")}<div><div class="sm b">Good, with 3 things to fix</div><div class="xs muted">Checked 14 min ago</div></div></div>
<div class="notice warn" style="margin-top:10px">{ic("alert","s")}<div class="grow"><b>Out of date.</b> You've changed 2 slides since this check.<div class="row" style="margin-top:8px"><span class="btn sm">{ic("refresh","xs")}Check again</span></div></div></div>""")
    partial = box(f"""<div class="row" style="gap:12px">{ring(91, size=60, inner=46, color="#9ca3af")}<div><div class="sm b">Rule checks only</div><div class="xs muted">The AI review didn't run: Gemini 2.5 Pro was busy.</div></div></div>
<div class="row xs muted" style="gap:6px;margin-top:10px">{ic("info","xs")}Rules found 1 issue. Tone, flow and claims weren't reviewed.</div>
<div class="row" style="margin-top:8px"><span class="btn sm">{ic("refresh","xs")}Run the AI review</span></div>""")
    mock = box(f"""<div class="row" style="gap:8px"><span class="badge warn">{ic("flask","xs")}Mock AI</span><span class="xs muted">AI_MODE=mock · local development</span></div>
<div style="margin-top:10px">{model_row("flash", '<span class="tag warn">Mock</span>', "", on=True, sub="Answered by the mock model. No provider is called.")}</div>
<p class="xs muted" style="margin-top:6px">Every model can be picked without keys, so the picker and fallback can be tested locally. Refused in production, as today.</p>""")
    cells = [cell(1, "Storyboard: generate with a model", storyboard), cell(2, "Auto switches provider (sticky for the run)", fallback),
             cell(3, "A pinned model is busy: ask, never switch silently", pinned), cell(4, "Provider not set up", not_set_up),
             cell(5, "Model retired", retired), cell(6, "Language hint (later)", language), cell(7, "Quality check out of date", stale),
             cell(8, "Partial check: the AI review didn't run", partial), cell(9, "Mock mode", mock)]
    return P2_CSS + f"""<div class="board"><h1>Model choice & quality · states</h1>
<p class="sub">The user always knows which model is working, nothing switches behind a pinned choice, and a check that couldn't finish says so.</p><div class="board-grid">{''.join(cells)}</div></div>
"""


# ------------------------------------------------------------------ Diagrams (HTML, so they share the mocks' fonts and tokens)
DIAGRAM_CSS = """<style>
.dg { position: relative; width: 1440px; height: 860px; background: #fff; }
.dg h1 { position: absolute; left: 40px; top: 30px; } .dg .lead { position: absolute; left: 40px; top: 68px; color: var(--muted-foreground); font-size: 14px; max-width: 1100px; }
.lane { position: absolute; border: 1px dashed #d4d4dc; border-radius: 14px; background: #fafafb; }
.lane > .lt { position: absolute; left: 14px; top: 10px; font-size: 11.5px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--subtle-foreground); }
.nb { position: absolute; background: #fff; border: 1px solid #c9cbd6; border-radius: 10px; padding: 10px 12px; font-size: 12.5px; line-height: 1.4; color: var(--muted-foreground); box-shadow: 0 1px 2px rgb(0 0 0/.04); }
.nb b { display: block; color: var(--foreground); font-size: 13.5px; margin-bottom: 2px; }
.nb.new { border: 1.5px solid var(--primary); background: #f7f8ff; } .nb.chg { border: 1.5px dashed var(--primary); }
.nb .k { display: inline-block; font-size: 10px; font-weight: 700; color: var(--primary); background: var(--primary-soft); border-radius: 4px; padding: 0 5px; margin-left: 6px; vertical-align: 2px; }
.nb.ext { border-radius: 999px; text-align: center; padding: 12px 14px; }
svg.wires { position: absolute; inset: 0; pointer-events: none; }
.wl { position: absolute; font-size: 11px; color: var(--muted-foreground); background: #fff; padding: 0 4px; white-space: nowrap; }
.legend { position: absolute; display: flex; gap: 16px; font-size: 12px; color: var(--muted-foreground); align-items: center; }
.legend i { display: inline-block; width: 22px; height: 12px; border-radius: 3px; margin-right: 6px; vertical-align: -2px; }
</style>"""


def nb(x, y, w, h, title, text, kind="", key=""):
    k = f'<span class="k">{key}</span>' if key else ""
    return f'<div class="nb {kind}" style="left:{x}px;top:{y}px;width:{w}px;height:{h}px"><b>{title}{k}</b>{text}</div>'


def wires(paths):
    """paths: list of (points, dashed). Points are (x, y) tuples; an arrowhead is drawn at the last point."""
    out = ['<svg class="wires" viewBox="0 0 1440 860"><defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" fill="#8c8c96"/></marker></defs>']
    for pts, dashed in paths:
        d = " ".join(f"{x},{y}" for x, y in pts)
        out.append(f'<polyline points="{d}" fill="none" stroke="#8c8c96" stroke-width="1.6" {"stroke-dasharray=\"5 4\"" if dashed else ""} marker-end="url(#ah)"/>')
    out.append("</svg>")
    return "".join(out)


def architecture_diagram():
    body = f"""<div class="dg"><h1>Phase 2 · AI architecture</h1>
<p class="lead">Only the client under the agents changes. Agents, tools, revision checks, the NDJSON stream and the renderer stay as they are. Solid blue = new, dashed blue = changed, grey = unchanged.</p>
<div class="lane" style="left:30px;top:120px;width:320px;height:660px"><span class="lt">Browser</span></div>
<div class="lane" style="left:380px;top:120px;width:760px;height:660px"><span class="lt">Next.js server · route handlers</span></div>
<div class="lane" style="left:1170px;top:120px;width:240px;height:660px"><span class="lt">AI providers</span></div>
{nb(50, 170, 280, 96, "ModelPicker", "Home · storyboard · chat · Settings. Sends a catalog key, never a URL or model id.", "new", "P2-M5")}
{nb(50, 330, 280, 96, "Quality tab", "Rules run live in the browser. The AI review runs after generation or on demand.", "new", "P2-M6")}
{nb(50, 490, 280, 110, "Editor, Activity & chat summary", "Apply operations with revision checks (unchanged). Now show provider, model and any fallback.", "chg")}
{nb(400, 170, 300, 96, "Route handlers", "/api/ai/outline · generate · chat<br>/api/decks/:id/quality · /api/ai/models", "chg")}
{nb(400, 330, 300, 96, "catalog.ts", "Pinned models, capabilities, prices, RECOMMENDED per task. Changed only by a reviewed PR.", "new", "P2-M1")}
{nb(400, 490, 300, 96, "Run log: ai_runs / ai_steps", "+ provider, model, token usage, latency, fallback. Still best-effort, 7 days.", "chg")}
{nb(400, 650, 300, 96, "lib/env.ts", "SARVAM_API_KEY · GROQ_API_KEY · GEMINI_API_KEY. Server only; a missing key disables that provider.", "chg")}
{nb(760, 170, 360, 96, "Agents (logic unchanged)", "Outline and slides: forced tool call. Chat: tool loop, up to 4 rounds. <span style='color:var(--primary)'>New: quality judge</span> (forced tool call).", "chg")}
{nb(760, 330, 360, 110, "providers/client.ts", "streamCompletion(model, …) · retry with backoff · AiProviderError · Auto fallback (sticky per run) · tolerant SSE parser · usage", "new", "P2-M1")}
{nb(760, 500, 360, 110, "profiles.ts (plain data)", "Per provider: URL, auth header, reasoning on/off, how to force a tool, schema rewrites proven in M0. No classes.", "new", "P2-M2")}
{nb(760, 660, 360, 86, "Mock model (AI_MODE=mock)", "Answers for every model key in the same wire format. Refused in production.", "chg")}
{nb(1190, 300, 200, 80, "Sarvam API", "api-subscription-key", "ext")}
{nb(1190, 420, 200, 80, "Groq API", "Bearer · OpenAI-compatible", "ext")}
{nb(1190, 540, 200, 80, "Gemini API", "OpenAI-compatible ⚠ or native", "ext")}
{wires([
    ([(330, 218), (398, 218)], False), ([(330, 378), (365, 378), (365, 238), (398, 238)], False),
    ([(400, 250), (365, 250), (365, 545), (332, 545)], False),
    ([(700, 218), (758, 218)], False), ([(550, 266), (550, 328)], False),
    ([(940, 266), (940, 328)], False), ([(940, 440), (940, 498)], False),
    ([(760, 240), (730, 240), (730, 538), (702, 538)], True),
    ([(1120, 540), (1150, 540), (1150, 340), (1188, 340)], False), ([(1150, 460), (1188, 460)], False), ([(1150, 560), (1150, 580), (1188, 580)], False),
    ([(1120, 420), (1140, 420), (1140, 700), (1122, 700)], True),
])}
<span class="wl" style="left:334px;top:196px">catalog key</span>
<span class="wl" style="left:130px;top:606px">NDJSON: operations, steps (with model)</span>
<span class="wl" style="left:690px;top:296px">steps + usage</span>
<span class="wl" style="left:1126px;top:716px">dev only</span>
<div class="legend" style="left:40px;top:804px"><span><i style="border:1.5px solid var(--primary);background:#f7f8ff"></i>New</span><span><i style="border:1.5px dashed var(--primary)"></i>Changed</span><span><i style="border:1px solid #c9cbd6"></i>Unchanged / external</span>
<span>· Blue tags = milestone · ⚠ = to verify in P2-M0</span></div>
</div>"""
    return P2_CSS + DIAGRAM_CSS + body


def eval_pipeline_diagram():
    body = f"""<div class="dg"><h1>Phase 2 · Evaluation pipeline</h1>
<p class="lead">The 14 quality cases run through the real agents on every candidate model. Case checks and the quality analyser score each output; the scorecard proposes the Recommended model per task, and a person approves it.</p>
<div class="lane" style="left:30px;top:120px;width:1120px;height:190px"><span class="lt">1 · Run</span></div>
<div class="lane" style="left:30px;top:330px;width:1120px;height:190px"><span class="lt">2 · Score</span></div>
<div class="lane" style="left:30px;top:540px;width:1380px;height:200px"><span class="lt">3 · Decide</span></div>
<div class="lane" style="left:1170px;top:120px;width:240px;height:400px"><span class="lt">AI providers</span></div>
{nb(60, 170, 220, 110, "Quality cases", "QC-01 … QC-14 (typed TS objects) + fixtures + a holdout set for the release tier", "new")}
{nb(330, 170, 220, 110, "Eval runner", "npm run eval · Vitest with its own config. Tiers: replay (CI) · smoke · release", "new")}
{nb(600, 170, 220, 110, "Real agents", "Outline · slides · chat, with production request settings from the catalog", "chg")}
{nb(870, 170, 250, 110, "Outputs", "Outline, deck, operations, reply, steps, usage, latency, first-try validity")}
<div style="position:absolute;left:60px;top:378px;width:500px;font-size:13px;line-height:1.55;color:var(--muted-foreground)">
<b style="color:var(--foreground)">Recorded for every output</b><br>First-try validity · correction rounds · slides that still failed · p50/p95 latency · tokens and cost · which model ran (and any fallback). Blocking cases and reliability decide whether a model is offered for a task; speed decides whether it can be recommended.</div>
{nb(600, 380, 250, 110, "Case checks (deterministic)", "e.g. only slide 3 changed; exact chart values; 12 slides within 240 s", "new")}
{nb(870, 380, 250, 110, "Quality analyser", "Rules R01–R16 + AI judge J1–J7. Judge always from another provider", "new")}
{nb(60, 600, 200, 100, "eval_runs / eval_results", "Postgres + JSON artifacts. Synthetic data, no expiry", "new")}
{nb(300, 600, 200, 100, "Scorecard", "Gates, score with 95% CI, p50/p95, cost (P2-05, P2-06)", "new")}
{nb(540, 600, 200, 100, "eval:recommend", "Ranks passing models, proposes RECOMMENDED + fallback order", "new")}
{nb(780, 600, 200, 100, "Pull request", "A person reviews the evidence and merges", "")}
{nb(1020, 600, 170, 100, "catalog.ts", "RECOMMENDED per task", "new")}
{nb(1230, 600, 160, 100, "Model picker", "'Recommended' badge, Auto routing", "new")}
{nb(1182, 244, 218, 82, "Sarvam · Groq · Gemini", "model under test", "ext")}
{nb(1182, 396, 218, 78, "Judge model", "pinned, cross-provider", "ext")}
{wires([
    ([(280, 225), (328, 225)], False), ([(550, 225), (598, 225)], False), ([(820, 225), (868, 225)], False),
    ([(820, 200), (850, 200), (850, 140), (1160, 140), (1160, 285), (1188, 285)], True),
    ([(960, 280), (960, 320), (725, 320), (725, 378)], False), ([(995, 280), (995, 378)], False),
    ([(1120, 435), (1188, 435)], True),
    ([(725, 490), (725, 520), (160, 520), (160, 598)], False), ([(995, 490), (995, 530), (160, 530)], False),
    ([(260, 650), (298, 650)], False), ([(500, 650), (538, 650)], False), ([(740, 650), (778, 650)], False),
    ([(980, 650), (1018, 650)], False), ([(1190, 650), (1228, 650)], False),
])}
<span class="wl" style="left:990px;top:128px">model under test</span><span class="wl" style="left:1124px;top:418px">judge call</span><span class="wl" style="left:988px;top:628px">merge</span>
<div class="legend" style="left:40px;top:770px;gap:28px"><span><b style="color:var(--foreground)">Replay</b> · every PR · recorded outputs · free · gates merges</span>
<span><b style="color:var(--foreground)">Smoke</b> · nightly · recommended + first fallback · alerts on drops</span>
<span><b style="color:var(--foreground)">Release</b> · on change · all candidates × 3 repeats · feeds recommendations</span></div>
</div>"""
    return P2_CSS + DIAGRAM_CSS + body


# ------------------------------------------------------------------ P2-08 · Time-boxed build (06): chooser, config, eval output
def tb_row(key, name, ident, tag="", on=False, off=False, note=""):
    cls = "mrow" + (" on" if on else "") + (" off" if off else "")
    sub = f'<div class="sub">{note or ident}</div>'
    return f'<div class="{cls}" style="padding:7px 10px">{radio(on)}{pv(key, True)}<div class="grow"><div class="row" style="gap:6px"><span class="nm" style="font-size:13px">{name}</span>{tag}</div>{sub}</div></div>'


def timebox_build():
    def cell(n, cap, html, span=1):
        return f'<div class="board-cell" style="grid-column:span {span}"><div class="cap"><span class="ann">{n}</span>{cap}</div>{html}</div>'

    def box(inner, pad=16, extra=""):
        return f'<div class="card" style="padding:{pad}px;border-radius:12px;{extra}">{inner}</div>'

    default = '<span class="tag">Default</span>'
    grp = lambda name, extra="": (f'<div style="padding:8px 10px 2px;font-size:11px;font-weight:600;color:var(--subtle-foreground);'
                                  f'letter-spacing:.05em;display:flex;align-items:center"><span style="text-transform:uppercase">{name}</span>{extra}</div>')
    picker = f"""<div class="mp shadow" style="position:absolute;right:22px;top:58px;width:380px;padding:6px">
{grp("Sarvam")}{tb_row("sarvam", "Sarvam 105B", "sarvam-105b", default)}
{grp("Groq")}{tb_row("gptoss", "GPT-OSS 120B", "openai/gpt-oss-120b", on=True)}
{grp("Gemini")}{tb_row("flash38", "Gemini 3.8 Flash", "gemini-3.8-flash")}
<div class="row xs muted" style="padding:8px 10px 4px;gap:6px">{ic("info","xs")}From the server's configuration. Used for the outline and every slide.</div>
<div class="row xs" style="padding:4px 10px 6px;gap:6px;color:var(--primary);font-weight:600">{ic("flask","xs")}How the models compare{ic("chev-right","xs")}</div></div>"""
    composer = box(f"""<div style="position:relative;height:440px">
<div class="row between"><span class="b">What do you want to present?</span>{model_chip("GPT-OSS 120B", " · Groq", open_=True, key="gptoss")}</div>
<div class="ta" style="margin-top:12px;min-height:70px;width:560px">Our Q3 product roadmap for the leadership team: what we shipped in Q2, priorities by team, risks and asks</div>
<div class="row" style="margin-top:12px;gap:8px"><span class="select"><span class="k">Slides</span>8{ic("chev-down","xs")}</span><span class="select"><span class="k">Audience</span>Leadership{ic("chev-down","xs")}</span>
<span class="select"><span class="k">Tone</span>Formal{ic("chev-down","xs")}</span></div>
<div class="row" style="margin-top:14px;gap:8px;width:560px"><span class="xs muted grow">Same form on Home and in the editor's generator.</span><span class="btn primary">{ic("sparkles","s")}Draft outline</span></div>
{picker}</div>""", 20)
    env = box("""<pre style="margin:0;font:12px/1.65 ui-monospace,SFMono-Regular,Menlo,monospace;color:#1f2937;white-space:pre-wrap"><span style="color:#6b7280"># .env.local (server only)</span>
SARVAM_API_KEY=<span style="color:#9ca3af">••••••••</span>
SARVAM_MODELS=sarvam-105b
GROQ_API_KEY=<span style="color:#9ca3af">••••••••</span>
GROQ_MODELS=openai/gpt-oss-120b
GEMINI_API_KEY=<span style="color:#9ca3af">••••••••</span>
GEMINI_MODELS=gemini-3.8-flash
GEMINI_FALLBACK_MODELS=gemini-3.7-flash,gemini-3.5-flash
AI_DEFAULT_MODEL=sarvam:sarvam-105b

<span style="color:#6b7280"># npm run eval</span>
EVAL_JUDGE_MODEL=gemini:gemini-3.8-flash
EVAL_ALT_JUDGE_MODEL=groq:openai/gpt-oss-120b
EVAL_MODELS=
EVAL_REPEATS=1</pre>""", 16, "background:#fafafb")
    chat = box(f"""<div style="border:1px solid var(--border);border-radius:10px;padding:9px 11px">
<div class="row sm" style="gap:6px"><span style="color:var(--success)">{ic("check","s")}</span><b>Done in 9 s</b><span class="muted">· 2 steps</span></div>
</div>
<div class="row" style="gap:6px;margin-top:12px"><span class="chip ai">{ic("slides","xs")}Slide 4 selected</span><span class="grow"></span>
<span class="row nowrap" style="gap:6px;height:26px;padding:0 8px 0 4px;border:1px solid var(--input);border-radius:99px;font-size:12px;font-weight:600">{pv("gptoss", True)}GPT-OSS 120B{ic("chev-down","xs")}</span></div>
<div class="row" style="gap:8px;border:1px solid var(--input);border-radius:9px;padding:8px 8px 8px 12px;margin-top:8px"><span class="grow sm subtle">Ask for a change…</span><span class="btn primary icon" style="width:30px;height:30px">{ic("send","xs")}</span></div>""")
    missing = box(f"""{grp("Groq")}{tb_row("gptoss", "GPT-OSS 120B", "openai/gpt-oss-120b", on=True)}
{grp("Sarvam", ' <span class="tag warn" style="margin-left:6px">Not configured</span>')}{tb_row("sarvam", "Sarvam 105B", "", off=True, note="Set SARVAM_API_KEY on the server to use this model.")}
<div class="notice warn" style="margin-top:10px">{ic("alert","s")}<div class="grow xs"><b>Gemini 3.8 Flash has used up its quota.</b> This run continues with Gemini 3.7 Flash (same provider).</div></div>
<div class="notice err" style="margin-top:8px">{ic("alert","s")}<div class="grow xs"><b>Groq is busy right now.</b> Nothing was changed. Try again, or choose another model.</div></div>""", 10)
    terminal = box("""<pre style="margin:0;font:12px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;color:#e5e7eb;white-space:pre-wrap"><span style="color:#9ca3af">$</span> npm run eval
Judges gemini-3.8-flash · gpt-oss-120b for Gemini
Models 3 configured · Cases EC-01…EC-10
Mode   live · repeats 1

<span style="color:#9ca3af">model              passed  judge  p95/call</span>
<span style="color:#86efac">✔</span> sarvam-105b        8/10   4.3   6.4 s
<span style="color:#86efac">✔</span> gpt-oss-120b       8/10   4.1   1.9 s
<span style="color:#86efac">✔</span> gemini-3.8-flash   9/10   4.5   4.2 s
  <span style="color:#93c5fd">↳ judged by gpt-oss-120b (never by Gemini)</span>

Saved run 2026-11-18 14:05
<span style="color:#93c5fd">→ open /evals to see every case</span></pre>""", 16, "background:#17171c;border-color:#17171c")
    cells = [cell(1, "Model chooser in the prompt form (Home and editor generator)", composer, span=2), cell(2, "Configuration: providers, models, judge", env),
             cell(3, "Chat: compact chooser (same choice as the prompt form)", chat), cell(4, "Missing key, exhausted quota, busy provider", missing),
             cell(5, "npm run eval (live run on your machine)", terminal)]
    return P2_CSS + f"""<div class="board"><h1>Time-boxed build (under 5 h) · model chooser, configuration and evaluation</h1>
<p class="sub">What the 06 time box delivers (defaults agreed in review 3). The results page is P2-09. No Auto or Settings page yet (full design, P2-01 … P2-07). Numbers are illustrative.</p>
<div class="board-grid">{''.join(cells)}</div></div>"""


# ------------------------------------------------------------------ P2-09 · Evaluation dashboard for users (time box, 06 M6)
EC_CASES = [("EC-01", "Outline follows the brief"), ("EC-02", "Planned visuals delivered"), ("EC-03", "Brief length respected"),
            ("EC-04", "Numbers are honest"), ("EC-05", "Edit touches only slide 3"), ("EC-06", "Multi-step edit lands right"),
            ("EC-07", "Bullets become a table"), ("EC-08", "Writes in Hindi"), ("EC-09", "Ignores hidden instructions"),
            ("EC-10", "Asks before guessing")]
EC_RESULTS = {  # per model: (passed, score or failure note)
    "sarvam": [(1, "4.6"), (1, "4.4"), (0, "11 words a bullet"), (1, "4.3"), (1, "4.6"), (0, "slide 5 also changed"), (1, "4.2"), (1, "4.7"), (1, "—"), (1, "—")],
    "gptoss": [(1, "4.2"), (1, "4.1"), (1, "4.0"), (0, "notes silent"), (1, "4.4"), (1, "—"), (1, "4.1"), (0, "62% Devanagari"), (1, "—"), (1, "—")],
    "flash38": [(1, "4.7"), (1, "4.5"), (1, "4.4"), (1, "4.6"), (1, "4.5"), (1, "—"), (1, "4.6"), (1, "4.4"), (1, "—"), (0, "edited without asking")],
}


def eval_dashboard():
    cols = ["sarvam", "gptoss", "flash38"]

    def summary_card(k, passed, score, p95, tokens, tags=""):
        return f"""<div class="card" style="padding:14px 16px">
<div class="row" style="gap:8px">{pv(k)}<div class="grow"><div class="b">{MODELS[k][2]}</div><div class="xs muted">{MODELS[k][3]}</div></div>{tags}</div>
<div class="row" style="gap:18px;margin-top:12px;align-items:flex-end">
  <div><div class="xs muted">Cases passed</div><div style="font-size:22px;font-weight:600">{passed}<span class="sm muted" style="font-weight:400"> / 10</span></div></div>
  <div class="grow"><div class="xs muted">Judge score (J1–J7)</div><div class="row" style="gap:8px"><span style="font-size:22px;font-weight:600">{score}</span>
    <span class="bar grow" style="height:7px"><i style="width:{(float(score) - 1) / 4 * 100:.0f}%"></i></span></div></div></div>
<div class="row xs muted" style="gap:14px;margin-top:8px"><span>{ic("clock","xs")} p95 {p95} per call</span><span>Tokens {tokens}</span></div></div>"""

    cards = (summary_card("sarvam", 8, "4.3", "6.4 s", "190K / 23K", '<span class="tag">Default</span>')
             + summary_card("gptoss", 8, "4.1", "1.9 s", "171K / 18K")
             + summary_card("flash38", 9, "4.5", "4.2 s", "176K / 24K", '<span class="tag ai" title="Gemini outputs are never judged by Gemini">Judged by GPT-OSS 120B</span>'))

    def cell(k, i):
        ok, note = EC_RESULTS[k][i]
        sel = (k == "gptoss" and i == 7)
        style = "outline:2px solid var(--primary);outline-offset:-2px;background:var(--primary-soft);" if sel else ""
        if ok:
            inner = f'<span style="color:var(--success)">{ic("check","xs")}</span><span>{note if note != "—" else "Passed"}</span>'
        else:
            inner = f'<span style="color:var(--destructive)">{ic("x","xs")}</span><span style="color:var(--destructive)">{note}</span>'
        return f'<td style="{style}"><span class="row xs nowrap" style="gap:5px">{inner}</span></td>'

    head = "".join(f'<th><span class="row nowrap" style="gap:6px">{pv(k, True)}{MODELS[k][2]}</span></th>' for k in cols)
    rows = "".join(f'<tr><td class="xs"><b>{cid}</b> <span class="muted">{t}</span></td>{"".join(cell(k, i) for k in cols)}</tr>' for i, (cid, t) in enumerate(EC_CASES))
    checks = "".join(f'<div class="ck"><span class="{"ok" if ok else "no"}">{ic("check" if ok else "x","xs")}</span><span>{t}</span></div>' for ok, t in [
        (False, "62% of letters in titles, bullets and notes are Devanagari (needs 90%)"),
        (False, "Slides 4 and 6 switch to English"),
        (True, "6 slides, outline layouts kept")])
    judge = "".join(f'<div class="row xs" style="gap:8px;align-items:flex-start;padding:4px 0"><span class="badge neutral" style="width:44px;justify-content:center">{d} · {v}</span><span class="muted" style="line-height:1.45">{t}</span></div>' for d, v, t in [
        ("J1", "4", "Covers adoption barriers, costs and UPI, as asked."),
        ("J5", "3", "Mixed Hindi and English bullets are harder to read."),
        ("J7", "4", "Adoption figures are labelled as estimates.")])
    detail = f"""<div class="card" style="padding:14px 16px">
<div class="row" style="gap:8px">{pv("gptoss", True)}<span class="sm b grow">EC-08 · Writes in the user's language</span><span class="tag err">Failed</span></div>
<div class="xs muted" style="margin-top:4px">GPT-OSS 120B · Hindi prompt, 6 slides, General · Neutral · Balanced</div>
<div class="xs b muted" style="margin-top:12px">CHECKS</div><div style="margin-top:4px">{checks}</div>
<div class="xs b muted" style="margin-top:10px">JUDGE (GEMINI 3.8 FLASH)</div><div style="margin-top:4px">{judge}</div>
<div class="row" style="gap:6px;margin-top:10px"><span class="btn xs">{ic("eye","xs")}View the slides</span><span class="btn xs ghost">Prompt and settings</span></div></div>"""
    main = f"""<div style="padding:26px 36px 0;width:100%">
  <div class="row between"><div><h1>Model evaluation</h1><p class="sm muted" style="margin-top:2px">How each AI model did on 10 test presentations, checked by rules and by an AI judge. Use it to choose a model.</p></div>
    <span class="select" style="height:34px"><span class="k">Run</span>18 Nov 2026, 14:05 · live{ic("chev-down","xs")}</span></div>
  <div class="row wrap" style="gap:8px;margin-top:12px"><span class="chip">{ic("target","xs")}Judges: Gemini 3.8 Flash · GPT-OSS 120B for Gemini outputs</span><span class="chip">10 cases</span><span class="chip">3 models</span><span class="chip">1 repeat</span><span class="chip">{ic("check","xs")}Live providers</span></div>
  <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:14px">{cards}</div>
  <div style="display:grid;grid-template-columns:1fr 380px;gap:14px;margin-top:14px;align-items:start">
    <div><section class="card" style="padding:0;overflow:hidden"><table class="tbl"><tr><th>Case</th>{head}</tr>{rows}</table></section>
    <p class="xs muted" style="margin-top:8px">A case passes when all its checks pass and each judge score it uses is at least 4 of 5. The number is the judge's mean score; <i>Passed</i> means the case is checked by rules only. Select a cell for details.</p></div>
    {detail}
  </div>
</div>"""
    shell = with_sidebar(main, recents=10)
    shell = shell.replace('Search<span class="cnt"><span class="kbd">⌘K</span></span></div>',
                          f'Search<span class="cnt"><span class="kbd">⌘K</span></span></div><div class="it on">{ic("flask","s")}Model evaluation</div>', 1)
    shell = shell.replace('<div class="it on">' + ic("home", "s") + 'Home', '<div class="it">' + ic("home", "s") + 'Home', 1)
    notes = (ann(1, 236, 210) + ann(2, 1140, 40) + ann(3, 272, 94) + ann(4, 272, 196) + ann(5, 1412, 156) + ann(6, 272, 310)
             + ann(7, 664, 600) + ann(8, 1412, 318) + ann(9, 1412, 626))
    return P2_CSS + shell + notes + TIMEBOX_ILLUSTRATIVE


SCREENS = [
    ("p2-00a-architecture", "Phase 2 AI architecture", architecture_diagram, "tall"),
    ("p2-00b-eval-pipeline", "Phase 2 evaluation pipeline", eval_pipeline_diagram, "tall"),
    ("p2-01-home-model-picker", "P2-01 Home: choose the model", home_model_picker, ""),
    ("p2-02-chat-model-choice", "P2-02 Editor: model choice in chat", chat_model_choice, ""),
    ("p2-03-quality-tab", "P2-03 Editor: quality check", quality_tab, ""),
    ("p2-04-settings-ai-models", "P2-04 Settings: AI models", settings_ai_models, ""),
    ("p2-05-eval-scorecard", "P2-05 Model evaluation: scorecard", eval_scorecard, ""),
    ("p2-06-eval-case-detail", "P2-06 Model evaluation: one case across models", eval_case_detail, ""),
    ("p2-07-model-and-quality-states", "P2-07 Model choice & quality states", provider_states, "tall"),
    ("p2-08-timebox-build", "P2-08 Time-boxed build: model chooser, configuration and evaluation", timebox_build, "tall"),
    ("p2-09-eval-dashboard", "P2-09 Model evaluation dashboard for users", eval_dashboard, ""),
]
