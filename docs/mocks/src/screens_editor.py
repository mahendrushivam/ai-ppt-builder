"""Screens 04–09: outline review, live generation, realtime chat edits, export, report, streaming states."""
from parts import (LAYOUT_WF, ann, draft_slide, editor_topbar, ic, line_chart, s_asks, s_buildbuy, s_pricing, s_priorities, s_revenue, s_risks,
                   s_skeleton, s_title, s_where, thumb, user_button, with_rail)

OUTLINE = [
    ("Q3 Product Roadmap", "Title", "slides", "none", ["Leadership review · July 2026"]),
    ("Where we are after Q2", "Content", "text", "image", ["v2 shipped to all customers", "NPS 32 → 41", "Churn down 1.8 pts"]),
    ("Q3 priorities by team", "Two columns", "columns", "chart", ["Growth: onboarding", "Platform: multi-region", "Mobile: offline", "Data: analytics"]),
    ("Build vs buy: product analytics", "Comparison", "columns", "none", ["Build: full control", "Build: 2 engineers", "Buy: live in 6 weeks", "Buy: per-seat price"]),
    ("Timeline: July to September", "Content", "text", "table", ["Milestones by month", "Owners"]),
    ("Revenue outlook", "Content", "text", "chart", ["Plan vs baseline", "Drivers"]),
    ("Risks & mitigations", "Content", "text", "table", ["Multi-region slip", "Hiring", "Lock-in"]),
    ("Asks from leadership", "Content", "text", "none", ["2 platform hires", "Analytics budget"]),
]
VISUALS = [("none", "text", "None"), ("image", "image", "Image"), ("chart", "chart", "Chart"), ("table", "table", "Table")]


def steps_header(active):
    labels = ["Describe", "Review outline", "Generate"]
    out = []
    for i, label in enumerate(labels, 1):
        if i < active:
            dot = f'<span style="width:20px;height:20px;border-radius:50%;background:var(--success);color:#fff;display:inline-flex;align-items:center;justify-content:center">{ic("check","xs")}</span>'
            cls = "muted"
        elif i == active:
            dot = f'<span style="width:20px;height:20px;border-radius:50%;background:var(--primary);color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:700">{i}</span>'
            cls = "b"
        else:
            dot = f'<span style="width:20px;height:20px;border-radius:50%;border:1px solid var(--input);display:inline-flex;align-items:center;justify-content:center;font-size:11px" class="muted">{i}</span>'
            cls = "muted"
        out.append(f'<span class="row sm {cls}" style="gap:6px">{dot}{label}</span>')
    return f'<div class="row" style="gap:10px">{"<span style=width:28px;height:1px;background:var(--input)></span>".join(out)}</div>'


def outline_card(i, item, dragging=False):
    title, layout, licon, visual, points = item
    seg = "".join(f'<span class="{"on" if v == visual else ""}" title="{lbl}">{ic(icn,"s")}</span>' for v, icn, lbl in VISUALS)
    pts = "".join(f'<span class="chip solid">{p}<span class="subtle">{ic("x","xs")}</span></span>' for p in points)
    style = "transform:rotate(-0.6deg);box-shadow:0 18px 40px -10px rgb(0 0 0/.28);border-color:var(--primary)" if dragging else ""
    return f"""<div class="card" style="padding:12px 14px;border-radius:12px;{style}">
<div class="row" style="gap:10px"><span class="subtle" style="cursor:grab">{ic("grip","s")}</span>
<span class="badge neutral" style="width:22px;justify-content:center;padding:0">{i}</span>
<span class="b grow truncate" style="font-size:14.5px">{title}</span>
<span class="select" style="height:28px">{ic(licon,"s")}{layout}{ic("chev-down","xs")}</span>
<span class="seg" style="height:28px">{seg}</span>
<span class="btn ghost icon subtle">{ic("x","s")}</span></div>
<div class="row wrap" style="gap:6px;margin:8px 0 0 58px">{pts}<span class="chip" style="border-style:dashed;color:var(--muted-foreground)">{ic("plus","xs")}Add point</span></div></div>"""


LAYOUT_KEYS = {"Title": "title", "Section": "section", "Content": "content", "Two columns": "two-column", "Comparison": "comparison"}


def sb_card(i, item, sel=False, hover=False):
    title, layout, licon, visual, points = item
    vis = {"none": "", "image": ic("image", "xs"), "chart": ic("chart", "xs"), "table": ic("table", "xs")}[visual]
    right = (f'<span class="row" style="gap:2px"><span class="btn ghost icon" style="width:24px;height:24px" title="Drag to move">{ic("grip","xs")}</span>'
             f'<span class="btn ghost icon" style="width:24px;height:24px" title="Duplicate">{ic("plus","xs")}</span>'
             f'<span class="btn ghost icon" style="width:24px;height:24px;color:var(--destructive)" title="Remove">{ic("trash","xs")}</span></span>') if (sel or hover) \
        else f'<span class="subtle row" style="gap:4px">{ic(licon,"xs")}{vis}</span>'
    return f"""<div class="sbc{' sel' if sel else ''}"><div class="prev">{draft_slide(title, LAYOUT_KEYS[layout], points, visual)}</div>
<div class="cap"><span class="num">{i}</span><span class="grow truncate m">{title}</span>{right}</div></div>"""


def outline_review():
    cards = "".join(sb_card(i, item, sel=(i == 3)) for i, item in enumerate(OUTLINE, 1))
    cards += f'<div class="sbc add" style="min-height:150px">{ic("plus","l")}Add slide</div>'
    sel = OUTLINE[2]
    layouts = "".join(
        f'<div class="o{" on" if key == "two-column" else ""}"><div class="wf">{LAYOUT_WF[key]}</div>{label}</div>'
        for label, key in [("Title", "title"), ("Section", "section"), ("Content", "content"), ("2 columns", "two-column"), ("Compare", "comparison")])
    visuals = "".join(
        f'<div class="o{" on" if v == "chart" else ""}" style="padding:8px 4px">{ic(icn,"l")}{lbl}</div>'
        for v, icn, lbl in VISUALS)
    points = "".join(f'<div class="kp"><span class="subtle">{ic("grip","xs")}</span><span class="grow">{p}</span><span class="subtle">{ic("x","xs")}</span></div>' for p in sel[4])
    body = f"""
<header class="topbar"><span class="sm muted">Presentations</span><span class="subtle">/</span>
<span class="b">Q3 Product Roadmap</span><span class="badge neutral">Draft</span><span class="grow"></span>{steps_header(2)}<span class="grow"></span><span style="width:120px"></span></header>
<div style="display:grid;grid-template-columns:1fr 372px;height:848px">
  <main style="padding:18px 26px 0;overflow:hidden;position:relative;background:#f1f1f4">
    <div class="row between"><div><h2>Review your storyboard</h2>
      <p class="sm muted" style="margin-top:2px">A draft of every slide. Click a slide to edit it, drag to reorder. The AI writes the final text, charts and images when you generate.</p></div>
      <span class="select" style="height:32px"><span class="k">Preview theme</span>Paper{ic("chev-down","xs")}</span></div>
    <div class="row" style="gap:8px;margin-top:12px;background:#fff;border:1px solid var(--border);border-radius:10px;padding:6px 6px 6px 12px">
      <span style="color:var(--primary)">{ic("sparkles","s")}</span><span class="grow sm subtle">Ask AI to change the whole outline, e.g. "merge the last two slides" or "make it more data-driven"</span>
      <span class="select" style="height:30px"><span class="k">Version</span>v2 · Your edits{ic("chev-down","xs")}</span><span class="btn sm">Update outline</span></div>
    <div class="sbgrid" style="margin-top:14px">{cards}</div>
    <div style="position:absolute;left:0;right:0;bottom:0;height:64px;background:#fff;border-top:1px solid var(--border);display:flex;align-items:center;gap:10px;padding:0 26px">
      <span class="btn ghost">Start over</span><span class="grow"></span>
      <span class="sm muted">8 slides · 2 charts · 2 tables · 1 image · about 40 seconds</span><span class="btn primary">{ic("sparkles","s")}Generate 8 slides</span></div>
  </main>
  <aside style="background:#fff;border-left:1px solid var(--border);padding:16px 18px;display:flex;flex-direction:column;gap:14px;overflow:hidden">
    <div class="row between"><span class="b">Slide 3 of 8</span><span class="row" style="gap:2px"><span class="btn ghost icon">{ic("chev-left","s")}</span><span class="btn ghost icon">{ic("chev-right","s")}</span></span></div>
    <div style="border:1px solid var(--border);border-radius:8px;overflow:hidden">{draft_slide(sel[0], "two-column", sel[4], "chart")}</div>
    <div><label class="lbl">Title</label><div class="input" style="font-weight:600">{sel[0]}</div></div>
    <div><label class="lbl">Layout</label><div class="pick" style="grid-template-columns:repeat(5,1fr)">{layouts}</div></div>
    <div><label class="lbl">Visual</label><div class="pick" style="grid-template-columns:repeat(4,1fr)">{visuals}</div></div>
    <div><div class="row between"><label class="lbl">Key points</label><span class="xs muted">4 of 6</span></div>
      <div class="col" style="gap:6px">{points}<div class="kp" style="border-style:dashed;color:var(--muted-foreground)">{ic("plus","xs")}Add a key point</div></div></div>
    <div class="row" style="gap:8px;border:1px solid var(--primary-line);background:var(--primary-soft);border-radius:9px;padding:7px 8px 7px 10px;margin-top:auto">
      <span style="color:var(--primary)">{ic("sparkles","s")}</span><span class="grow sm subtle">Rework this slide with AI…</span><span class="btn primary icon" style="width:28px;height:28px">{ic("send","xs")}</span></div>
  </aside>
</div>
"""
    return with_rail(body) + f"""
{ann(1, 1040, 13)}{ann(2, 1026, 62)}{ann(3, 1026, 112)}{ann(4, 636, 190)}{ann(5, 636, 338)}{ann(6, 1054, 150)}{ann(7, 1054, 400)}{ann(8, 1054, 492)}{ann(9, 1054, 578)}{ann(10, 1054, 818)}{ann(11, 1040, 856)}
"""


def tl_item(state, title, meta="", subs=(), last=False):
    icons = {
        "ok": f'<span style="width:20px;height:20px;border-radius:50%;background:var(--success-soft);color:var(--success);display:inline-flex;align-items:center;justify-content:center">{ic("check","xs")}</span>',
        "fix": f'<span style="width:20px;height:20px;border-radius:50%;background:var(--warning);color:var(--warning-foreground);display:inline-flex;align-items:center;justify-content:center">{ic("refresh","xs")}</span>',
        "run": f'<span style="width:20px;height:20px;border-radius:50%;background:var(--primary);color:#fff;display:inline-flex;align-items:center;justify-content:center">{ic("loader","xs")}</span>',
        "wait": '<span style="width:20px;height:20px;border-radius:50%;border:1.5px dashed var(--input);display:inline-block"></span>',
        "err": f'<span style="width:20px;height:20px;border-radius:50%;background:var(--destructive-soft);color:var(--destructive);display:inline-flex;align-items:center;justify-content:center">{ic("x","xs")}</span>',
    }
    line = "" if last else '<span style="position:absolute;left:9.5px;top:24px;bottom:-6px;width:1px;background:var(--border)"></span>'
    sub = "".join(f'<div class="xs {c}" style="margin-top:3px;display:flex;gap:5px;align-items:center">{t}</div>' for c, t in subs)
    tcls = "muted" if state == "wait" else ("b" if state == "run" else "")
    return f"""<div style="position:relative;display:flex;gap:10px;padding-bottom:12px">{line}{icons[state]}
<div class="grow"><div class="row between sm"><span class="{tcls} truncate">{title}</span><span class="xs subtle nowrap">{meta}</span></div>{sub}</div></div>"""


def right_tabs(active):
    names = [("activity", "Activity"), ("message", "AI chat"), ("settings", "Slide")]
    t = "".join(f'<span class="{"on" if k == active else ""}">{ic(i,"s")}{k}</span>'.replace(f">{k}<", f">{lbl}<") for (i, lbl), k in zip(names, ["activity", "chat", "slide"]))
    return f'<div style="padding:12px 12px 0"><div class="tabs" style="display:grid;grid-template-columns:1fr 1fr 1fr">{t.replace("<span class", "<span style=justify-content:center class")}</div></div>'


def live_generation():
    thumbs = "".join([
        thumb(1, s_title()), thumb(2, s_where()), thumb(3, s_priorities()),
        thumb(4, s_buildbuy(partial=True), sel=True, tag='<span class="tag badge live" style="background:#fff">Writing</span>'),
        thumb(5, s_skeleton("Timeline: July to September"), dim=True), thumb(6, s_skeleton("Revenue outlook"), dim=True),
        thumb(7, s_skeleton("Risks & mitigations"), dim=True),
    ])
    segs = "".join(f'<span style="flex:1;height:6px;border-radius:3px;background:{c}"></span>' for c in
                   ["var(--success)"] * 3 + ["var(--primary)"] + ["var(--muted)"] * 4)
    timeline = "".join([
        tl_item("ok", "Outline approved", "10:42:05", [("muted", "8 slides · v2 (your edits)")]),
        tl_item("ok", "Slide 1 · Q3 Product Roadmap", "2.1 s"),
        tl_item("ok", "Slide 2 · Where we are after Q2", "3.4 s", [("muted", f'{ic("image","xs")}Image found for "team planning"')]),
        tl_item("fix", "Slide 3 · Q3 priorities by team", "5.9 s", [("", '<span style="color:var(--warning-foreground)">Fixed automatically: chart values didn&#39;t match its categories</span>')]),
        tl_item("run", "Slide 4 · Build vs buy: product analytics", "writing…", [("", f'<span style="color:var(--success)">{ic("check","xs")}</span>Content drafted'), ("b", f'<span style="color:var(--primary)">{ic("loader","xs")}</span>Checking it against the outline')]),
        tl_item("wait", "Slide 5 · Timeline: July to September", "waiting"),
        tl_item("wait", "Slide 6 · Revenue outlook", "waiting"),
        tl_item("wait", "Slides 7–8", "waiting", last=True),
    ])
    body = f"""{editor_topbar(live="Generating · 4 of 8", save='<span class="save-state">' + ic("loader","s") + 'Saving…</span>')}
<div class="editor">
  <aside class="left"><div class="row between" style="margin:0 4px 8px"><span class="xs b muted">SLIDES</span><span class="xs muted">3 of 8 ready</span></div>{thumbs}</aside>
  <main>
    <div class="card" style="padding:12px 14px;border-radius:12px">
      <div class="row"><span style="color:var(--primary)">{ic("loader","s")}</span><span class="sm"><b>Writing slide 4 of 8</b> · Build vs buy: product analytics</span><span class="grow"></span>
      <span class="row sm" style="gap:6px"><span class="toggle"></span>Follow new slides</span><span class="btn sm">{ic("stop","s")}Stop</span></div>
      <div class="row" style="gap:4px;margin-top:10px">{segs}</div></div>
    <div style="margin:20px auto 0;width:100%;max-width:760px;border-radius:10px;overflow:hidden;box-shadow:0 4px 18px -4px rgb(0 0 0/.15);border:1px solid var(--border)">{s_buildbuy(partial=True)}</div>
    <div class="notice info" style="width:100%;max-width:760px;margin:16px auto 0">{ic("pencil","s")}<span>You can edit finished slides while the rest are being written. The AI never overwrites your changes.</span></div>
  </main>
  <aside class="right">{right_tabs("activity")}
    <div style="padding:16px 16px 0;overflow:hidden;flex:1">
      <div class="row between" style="margin-bottom:12px"><h3>This run</h3><span class="xs muted">started 10:42 · 13 s</span></div>{timeline}</div>
    <div style="padding:12px 16px;border-top:1px solid var(--border)" class="row xs muted">{ic("clock","xs")}AI activity is kept for 7 days.<span class="grow"></span><span class="btn ghost xs">Past runs</span></div>
  </aside>
</div>
"""
    return with_rail(body) + f"""
{ann(1, 664, 14)}{ann(2, 280, 312)}{ann(3, 930, 64)}{ann(4, 1068, 80)}{ann(5, 1052, 250)}{ann(6, 1052, 282)}{ann(7, 1052, 348)}{ann(8, 280, 572)}{ann(9, 18, 236)}
"""


def change_row(kind, slide, text, actions):
    colors = {"upd": ("badge live", "Updated"), "add": ("badge ok", "Added"), "skip": ("badge warn", "Skipped")}
    cls, lbl = colors[kind]
    return f"""<div class="row" style="padding:8px 10px;gap:8px;border-top:1px solid var(--border)"><span class="{cls}">{lbl}</span>
<div class="grow" style="min-width:0"><div class="sm b truncate">{slide}</div><div class="xs muted truncate">{text}</div></div>{actions}</div>"""


def chat_realtime():
    thumbs = "".join([
        thumb(1, s_title()),
        thumb(2, s_where(), tag='<span class="tag badge warn" style="background:#fff8e6">Skipped</span>'),
        thumb(3, s_priorities(as_table=True), sel=True, tag='<span class="tag badge live" style="background:#fff">✦ Updated</span>'),
        thumb(4, s_buildbuy()), thumb(5, s_revenue()),
        thumb(6, s_pricing(), tag='<span class="tag badge ok" style="background:#effaf3">✦ New</span>'),
        thumb(7, s_risks()),
    ])
    steps = "".join([
        f'<div class="row xs" style="gap:6px"><span style="color:var(--success)">{ic("check","xs")}</span>Read the deck (9 slides, slide 3 selected)</div>',
        f'<div class="row xs" style="gap:6px"><span style="color:var(--success)">{ic("check","xs")}</span>Updated slide 3: bullets and chart → table</div>',
        f'<div class="row xs" style="gap:6px"><span style="color:var(--success)">{ic("check","xs")}</span>Added slide 6 "Pricing" before the risks</div>',
        f'<div class="row xs" style="gap:6px;color:var(--warning-foreground)">{ic("alert","xs")}Slide 2 not changed: you were editing it</div>',
    ])
    changes = "".join([
        change_row("upd", "Slide 3", "Now a table", f'<span class="btn xs">View</span><span class="btn xs ghost">{ic("undo","xs")}Revert</span>'),
        change_row("add", "Slide 6", "New slide: Pricing", f'<span class="btn xs">View</span><span class="btn xs ghost">{ic("undo","xs")}Revert</span>'),
        change_row("skip", "Slide 2", "You were editing it", '<span class="btn xs">Apply now</span>'),
    ])
    quick = "".join(f'<span class="chip">{ic(i,"xs")}{t}</span>' for i, t in [("minimize", "Shorten"), ("pencil", "More formal"), ("chart", "Add chart"), ("refresh", "Regenerate")])
    body = f"""{editor_topbar()}
<div class="editor">
  <aside class="left"><div class="row between" style="margin:0 4px 8px"><span class="xs b muted">SLIDES</span><span class="xs muted">9</span></div>{thumbs}</aside>
  <main>
    <div class="row" style="width:100%;max-width:760px;margin:0 auto"><span class="sm muted">Slide 3 of 9 · Two columns</span><span class="grow"></span>
      <span class="row" style="gap:6px;padding:4px;border:1px solid var(--border);border-radius:9px;background:#fff">
      <span class="chip ai" style="border:0">{ic("sparkles","xs")}Ask AI</span>{quick}</span></div>
    <div style="margin:16px auto 0;width:100%;max-width:760px;border-radius:10px;overflow:visible;box-shadow:0 4px 18px -4px rgb(0 0 0/.15);border:1px solid var(--border)">{s_priorities(as_table=True, changed=True)}</div>
    <div class="card" style="width:100%;max-width:760px;margin:16px auto 0;padding:10px 14px;border-radius:10px"><div class="xs b muted">SPEAKER NOTES</div>
      <div class="sm" style="margin-top:4px">Share of engineering capacity by team for Q3. Numbers are from the June planning sheet.</div></div>
  </main>
  <aside class="right">{right_tabs("chat")}
    <div style="padding:14px 16px;flex:1;overflow:hidden;display:flex;flex-direction:column;gap:12px">
      <div style="align-self:flex-end;max-width:85%;background:var(--primary);color:#fff;border-radius:12px 12px 4px 12px;padding:9px 12px;font-size:13px">Turn slide 3 into a table, tighten slide 2, and add a pricing slide before the risks</div>
      <div style="border:1px solid var(--border);border-radius:10px;padding:9px 11px">
        <div class="row sm between"><span class="row" style="gap:6px"><span style="color:var(--success)">{ic("check","s")}</span><b>Done in 14 s</b><span class="muted">· 3 steps</span></span><span class="subtle">{ic("chev-down","s")}</span></div>
        <div class="col" style="gap:5px;margin-top:8px">{steps}</div></div>
      <div style="background:var(--muted);border-radius:12px 12px 12px 4px;padding:9px 12px;font-size:13px;max-width:92%">I turned slide 3 into a table and added a Pricing slide as slide 6. I didn't change slide 2 because you were editing it.</div>
      <div style="border:1px solid var(--border);border-radius:10px;overflow:hidden">
        <div class="row" style="padding:8px 10px;background:#fafafa"><span class="sm b">2 changes applied · 1 skipped</span><span class="grow"></span><span class="btn ghost xs">{ic("undo","xs")}Undo all</span></div>{changes}
        <div class="row xs muted" style="padding:7px 10px;border-top:1px solid var(--border)">Was this helpful?<span class="btn ghost icon" style="width:24px;height:24px">{ic("thumb-up","xs")}</span><span class="btn ghost icon" style="width:24px;height:24px">{ic("thumb-down","xs")}</span></div></div>
    </div>
    <div style="padding:12px;border-top:1px solid var(--border)">
      <div class="row" style="gap:6px;margin-bottom:8px"><span class="chip ai">{ic("slides","xs")}Slide 3 selected<span>{ic("x","xs")}</span></span></div>
      <div class="row" style="gap:8px;border:1px solid var(--input);border-radius:9px;padding:8px 8px 8px 12px"><span class="grow sm subtle">Ask for a change…</span><span class="btn primary icon" style="width:32px;height:32px">{ic("send","s")}</span></div>
    </div>
  </aside>
</div>
"""
    return with_rail(body) + f"""
{ann(1, 280, 282)}{ann(2, 280, 392)}{ann(3, 1040, 62)}{ann(4, 1056, 120)}{ann(5, 1056, 174)}{ann(6, 1056, 378)}{ann(7, 1410, 470)}{ann(8, 1056, 800)}{ann(9, 326, 196)}
"""


def mini_cover():
    return """<div class="page" style="width:200px;padding:20px 18px"><div style="height:4px;width:34px;background:#4f46e5;border-radius:2px;margin-top:60px"></div>
<div style="font-family:var(--font);font-size:15px;font-weight:700;margin-top:8px;line-height:1.2">Q3 Product Roadmap</div>
<div style="font-family:var(--font);font-size:7px;color:#6b7280;margin-top:4px">Leadership review · July 2026</div>
<div style="position:absolute;bottom:22px;left:18px;font-family:var(--font);font-size:6px;color:#6b7280">Priya Sharma · 14 July 2026</div></div>"""


def mini_section():
    return """<div class="page" style="width:200px;padding:18px"><div style="font-family:var(--font);font-size:8px;font-weight:700">3. Q3 priorities by team</div>
<p style="font-size:4.5px;margin-top:4px">Share of engineering capacity by team for Q3, based on the June planning sheet. Growth leads with self-serve onboarding…</p>
<table style="font-size:4px"><tr><th>Team</th><th>Focus</th><th>Share</th></tr><tr><td>Growth</td><td>Onboarding</td><td>35%</td></tr><tr><td>Platform</td><td>Multi-region</td><td>30%</td></tr><tr><td>Mobile</td><td>Offline</td><td>20%</td></tr></table>
<div style="font-family:var(--font);font-size:8px;font-weight:700;margin-top:8px">4. Build vs buy</div>
<p style="font-size:4.5px;margin-top:4px">Building gives full control of the event model but needs two engineers for a quarter…</p>
<div style="height:38px;background:#eef0fb;border-radius:3px;margin-top:4px"></div></div>"""


def export_dialog():
    def opt(sel, icon, title, desc, badge="", disabled=False):
        return f"""<div class="row{' disabled' if disabled else ''}" style="align-items:flex-start;gap:12px;padding:12px 14px;border:1px solid {'var(--primary)' if sel else 'var(--border)'};border-radius:10px;{'background:var(--primary-soft)' if sel else ''}">
<span class="radio{' on' if sel else ''}" style="margin-top:2px"></span><span style="color:{'var(--primary)' if sel else 'var(--muted-foreground)'}">{ic(icon,'l')}</span>
<div class="grow"><div class="row sm b" style="gap:8px">{title}{badge}</div><div class="xs muted" style="margin-top:2px">{desc}</div></div></div>"""

    def chk(label, on=True, extra=""):
        return f'<div class="row sm" style="gap:8px"><span class="check{" on" if on else ""}">{ic("check","xs") if on else ""}</span>{label}{extra}</div>'

    behind = with_rail(f"""{editor_topbar()}<div class="editor"><aside class="left">{thumb(1, s_title())}{thumb(2, s_where())}{thumb(3, s_priorities(as_table=True), sel=True)}{thumb(4, s_buildbuy())}{thumb(5, s_revenue())}</aside>
<main><div style="margin:40px auto 0;width:100%;max-width:760px;border:1px solid var(--border)">{s_priorities(as_table=True)}</div></main><aside class="right"></aside></div>""")
    return f"""{behind}
<div style="position:absolute;inset:0;background:rgb(10 10 20/.45)"></div>
<div class="card shadow" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:940px;border-radius:16px;overflow:hidden">
  <div class="row" style="padding:18px 22px;border-bottom:1px solid var(--border)"><h2>Export "Q3 Product Roadmap"</h2><span class="grow"></span><span class="btn ghost icon">{ic("x","s")}</span></div>
  <div style="display:grid;grid-template-columns:1fr 300px">
    <div style="padding:18px 22px;display:flex;flex-direction:column;gap:10px">
      <div class="xs b muted">FORMAT</div>
      {opt(True, "file", "Report (PDF)", "A written document: cover, contents, one section per slide, speaker notes as the body text.", '<span class="badge live">New</span>')}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        {opt(False, "slides", "Slides (PDF)", "One slide per page, 16:9.")}
        {opt(False, "image", "Slide images (PNG)", "This slide, or all slides as a .zip.")}</div>
      {opt(False, "download", "PowerPoint (.pptx)", "Editable slides for PowerPoint, Keynote and Google Slides.", '<span class="badge neutral">Planned</span>', disabled=True)}
      <div class="xs b muted" style="margin-top:8px">REPORT OPTIONS</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 20px">
        {chk("Cover page")}{chk("Table of contents")}{chk("Speaker notes as body text")}{chk("Captions for charts and tables")}</div>
      <div class="row sm" style="gap:10px;margin-top:4px"><span class="muted">Page size</span><span class="seg"><span class="on">A4</span><span>Letter</span></span>
        <span class="muted" style="margin-left:10px">Charts & tables</span><span class="seg"><span class="on">Redraw (sharp)</span><span>Slide images</span></span></div>
      <div class="row" style="gap:12px;padding:12px 14px;border:1px dashed var(--primary-line);border-radius:10px;margin-top:4px"><span class="toggle"></span>
        <div class="grow"><div class="row sm b" style="gap:6px">{ic("sparkles","s")}Write an executive summary with AI</div><div class="xs muted">Streams in about 10 seconds. You can edit it before exporting.</div></div></div>
    </div>
    <div style="background:#f0f0f3;padding:18px;border-left:1px solid var(--border)">
      <div class="xs b muted">PREVIEW</div>
      <div class="row" style="gap:10px;margin-top:12px;align-items:flex-start;transform:scale(.63);transform-origin:top left;width:420px">{mini_cover()}{mini_section()}</div>
      <div class="xs muted" style="margin-top:-90px">About 7 pages · A4 · 8 sections</div></div>
  </div>
  <div class="row" style="padding:14px 22px;border-top:1px solid var(--border)"><span class="xs muted">{ic("clock","xs")} Exports the latest saved version.</span><span class="grow"></span>
    <span class="btn">Open print preview</span><span class="btn primary">{ic("download","s")}Export report</span></div>
</div>
{ann(1, 238, 270)}{ann(2, 238, 424)}{ann(3, 228, 472)}{ann(4, 228, 560)}{ann(5, 228, 608)}{ann(6, 1200, 178)}{ann(7, 1200, 700)}
"""


def report_preview():
    cover = """<div class="page"><div class="run"><span></span><span></span></div>
<div style="height:6px;width:60px;background:#4f46e5;border-radius:3px;margin-top:190px"></div>
<div style="font-family:var(--font);font-size:30px;font-weight:700;line-height:1.1;margin-top:14px;color:#111827">Q3 Product Roadmap</div>
<div style="font-family:var(--font);font-size:12px;color:#4b5563;margin-top:8px">Leadership review · July 2026</div>
<div style="position:absolute;left:36px;bottom:46px;font-family:var(--font);font-size:9px;color:#6b7280;line-height:1.6">Prepared by Priya Sharma<br>14 July 2026</div></div>"""
    summary = """<div class="page"><div class="run"><span>Q3 Product Roadmap</span><span>Executive summary</span></div>
<h4 style="margin-top:8px">Executive summary</h4>
<p>Q2 closed with v2 live for every customer, NPS up from 32 to 41 and churn down 1.8 points. Q3 puts most engineering capacity into self-serve onboarding and multi-region hosting.</p>
<p>The main open decision is whether to build or buy product analytics. Buying is live in six weeks; building gives full control but takes two engineers for a quarter.</p>
<p>We ask leadership to approve two platform hires, decide the analytics budget by 15 July, and name an executive sponsor for multi-region.</p>
<h5>Contents</h5>
<table style="font-family:var(--font)"><tr><td>1. Where we are after Q2</td><td style="text-align:right">3</td></tr><tr><td>2. Q3 priorities by team</td><td style="text-align:right">3</td></tr>
<tr><td>3. Build vs buy: product analytics</td><td style="text-align:right">4</td></tr><tr><td>4. Timeline: July to September</td><td style="text-align:right">4</td></tr>
<tr><td>5. Revenue outlook</td><td style="text-align:right">5</td></tr><tr><td>6. Pricing</td><td style="text-align:right">5</td></tr><tr><td>7. Risks & mitigations</td><td style="text-align:right">6</td></tr><tr><td>8. Asks from leadership</td><td style="text-align:right">6</td></tr></table>
<div class="foot"><span>Confidential</span><span>2</span></div></div>"""
    section = """<div class="page"><div class="run"><span>Q3 Product Roadmap</span><span>2. Q3 priorities by team</span></div>
<h4 style="margin-top:8px">1. Where we are after Q2</h4>
<ul><li>v2 shipped to 100% of customers</li><li>NPS up from 32 to 41</li><li>Churn down 1.8 points quarter on quarter</li></ul>
<p>The quarter's headline is adoption: every account now runs v2, and support load per account fell by 22%.</p>
<h4>2. Q3 priorities by team</h4>
<p>Share of engineering capacity by team for Q3, based on the June planning sheet.</p>
<table><tr><th>Team</th><th>Q3 focus</th><th>Share</th></tr><tr><td>Growth</td><td>Self-serve onboarding</td><td>35%</td></tr><tr><td>Platform</td><td>Multi-region hosting</td><td>30%</td></tr><tr><td>Mobile</td><td>Offline mode</td><td>20%</td></tr><tr><td>Data</td><td>Usage analytics</td><td>15%</td></tr></table>
<div class="fig">Table 1. Engineering capacity by team, Q3 2026.</div>
<div style="height:120px;border:1px solid #eee;border-radius:4px;padding:6px 20px">""" + line_chart().replace('class="chart"', 'class="chart" style="height:100%"') + """</div>
<div class="fig">Figure 1. Revenue plan vs baseline. Illustrative numbers.</div>
<div class="foot"><span>Confidential</span><span>3</span></div></div>"""
    return f"""
<header class="topbar"><span class="btn ghost sm">{ic("chev-left","s")}Back to editor</span><span class="b">Q3 Product Roadmap</span>
<span class="tabs" style="margin-left:12px"><span>{ic("slides","s")}Slides</span><span class="on">{ic("file","s")}Report</span></span><span class="grow"></span>
<span class="sm muted">7 pages</span><span class="seg"><span class="on">A4</span><span>Letter</span></span><span class="select">100%{ic("chev-down","xs")}</span>
<span class="btn primary sm">{ic("printer","s")}Print or save as PDF</span>{user_button()}</header>
<div style="height:848px;background:#e4e4e9;display:flex;gap:30px;justify-content:center;align-items:flex-start;padding-top:56px;position:relative">{cover}
<div style="position:relative">{summary}<div class="row xs" style="position:absolute;left:0;top:-30px;gap:6px;background:#fff;border:1px solid var(--primary-line);color:var(--primary);border-radius:6px;padding:2px 7px;font-family:var(--font)">{ic("sparkles","xs")}Written by AI · review before sharing<span class="subtle">(not printed)</span></div></div>{section}</div>
{ann(1, 502, 14)}{ann(2, 456, 96)}{ann(3, 838, 78)}{ann(4, 1386, 160)}{ann(5, 1386, 560)}{ann(6, 1262, 60)}
"""


def streaming_states():
    def cell(n, cap, html):
        return f'<div class="board-cell"><div class="cap"><span class="ann">{n}</span>{cap}</div>{html}</div>'

    def box(inner, pad=16):
        return f'<div class="card" style="padding:{pad}px;border-radius:12px">{inner}</div>'

    reconnect = box(f"""<div class="row"><span style="color:var(--warning-foreground)">{ic("wifi-off","s")}</span><span class="sm"><b>Connection lost.</b> Reconnecting (2 of 3)…</span></div>
<div class="row" style="gap:4px;margin-top:10px">{''.join(f'<span style="flex:1;height:6px;border-radius:3px;background:{c}"></span>' for c in ['var(--success)']*3+['#e5c07b']+['var(--muted)']*4)}</div>
<p class="xs muted" style="margin-top:8px">The 3 slides already written are saved. Generation continues from slide 4.</p>""")
    resume = box(f"""<div class="notice info">{ic("refresh","s")}<div class="grow"><b>Generation stopped at slide 5 of 8</b><div class="xs" style="margin-top:2px">The page was closed while slides were being written.</div>
<div class="row" style="margin-top:10px"><span class="btn sm primary">Continue (3 slides)</span><span class="btn sm">Dismiss</span></div></div></div>""", 10)
    busy = box(f"""<div class="row sm"><span style="color:var(--warning-foreground)">{ic("clock","s")}</span><span class="grow"><b>The AI is busy.</b> Trying again in 12 s…</span><span class="btn xs">Cancel</span></div>
<div style="height:4px;background:var(--muted);border-radius:4px;margin-top:10px"><div style="width:40%;height:100%;background:#d08a16;border-radius:4px"></div></div>
<p class="xs muted" style="margin-top:8px">Retries automatically up to 2 times. Your message isn't lost.</p>""")
    failed = box(f"""{tl_item("ok", "Slide 5 · Timeline", "3.0 s")}{tl_item("err", "Slide 6 · Revenue outlook", "failed", [("", '<span style="color:var(--destructive)">The AI couldn&#39;t produce a valid chart after 2 tries.</span>')], last=True)}
<div class="row" style="margin-left:30px"><span class="btn xs primary">{ic("refresh","xs")}Retry slide</span><span class="btn xs">Write it myself</span></div>""")
    offline = box(f"""<div class="topbar" style="height:44px;border:1px solid var(--border);border-radius:8px;padding:0 10px"><span class="b sm">Q3 Product Roadmap</span>
<span class="save-state" style="color:var(--warning-foreground)">{ic("cloud-off","s")}Offline · 3 changes waiting</span><span class="grow"></span></div>
<p class="xs muted" style="margin-top:10px">Edits keep working and are kept on this device. They're sent, in order, when you're back online. AI features are paused until then.</p>""")
    other_tab = box(f"""<div class="notice info">{ic("tab","s")}<div class="grow"><b>Updated in another tab</b><div class="xs" style="margin-top:2px">Slides 3 and 6 changed 10 seconds ago.</div>
<div class="row" style="margin-top:10px"><span class="btn sm primary">Show latest</span></div></div></div>""", 10)
    quota = box(f"""<div class="notice warn">{ic("alert","s")}<div class="grow"><b>You've used today's 10 generations.</b><div class="xs" style="margin-top:2px">Chat edits still work. Generation resets at 05:30.</div></div></div>""", 10)
    unavailable = box(f"""<div class="notice err">{ic("alert","s")}<div class="grow"><b>The AI service is unavailable.</b><div class="xs" style="margin-top:2px">Nothing was changed. Try again in a moment.</div>
<div class="row" style="margin-top:10px"><span class="btn sm">{ic("refresh","xs")}Try again</span></div></div></div>""", 10)
    stop = box(f"""<h3>Stop generating?</h3><p class="sm muted" style="margin-top:6px">Slides 1–4 are kept. You can continue with the remaining 4 later.</p>
<div class="row" style="margin-top:14px;justify-content:flex-end"><span class="btn sm">Keep going</span><span class="btn sm danger">Stop</span></div>""")
    cells = [cell(1, "Stream dropped: reconnecting", reconnect), cell(2, "Resume after reload", resume), cell(3, "Provider rate limit", busy),
             cell(4, "One slide failed", failed), cell(5, "Offline editing", offline), cell(6, "Changed in another tab", other_tab),
             cell(7, "Daily AI limit", quota), cell(8, "AI unavailable", unavailable), cell(9, "Stop confirmation", stop)]
    return f"""<div class="board"><h1>Streaming & real-time · states</h1>
<p class="sub">Every interruption keeps the user's work and offers one clear next action.</p><div class="board-grid">{''.join(cells)}</div></div>
"""


SCREENS = [
    ("04-outline-review", "Outline review", outline_review, ""),
    ("05-live-generation", "Live generation", live_generation, ""),
    ("06-chat-realtime", "Refine by chat", chat_realtime, ""),
    ("07-export-dialog", "Export", export_dialog, ""),
    ("08-report-preview", "Report preview", report_preview, ""),
    ("09-streaming-states", "Streaming & real-time states", streaming_states, "tall"),
]
