"""Shared building blocks for the design mocks: icons, app chrome, slides, callouts."""

# Lucide-style icons (24×24, stroke 2) — the app already uses lucide-react.
ICONS = {
    "sparkles": '<path d="M9.9 15.5A2 2 0 0 0 8.5 14l-6.1-1.6a.5.5 0 0 1 0-1L8.5 10A2 2 0 0 0 9.9 8.5l1.6-6.1a.5.5 0 0 1 1 0L14 8.5a2 2 0 0 0 1.5 1.4l6.1 1.6a.5.5 0 0 1 0 1L15.5 14a2 2 0 0 0-1.4 1.5l-1.6 6.1a.5.5 0 0 1-1 0z"/><path d="M20 3v4M22 5h-4"/>',
    "check": '<path d="M20 6 9 17l-5-5"/>',
    "x": '<path d="M18 6 6 18M6 6l12 12"/>',
    "chev-down": '<path d="m6 9 6 6 6-6"/>',
    "chev-right": '<path d="m9 18 6-6-6-6"/>',
    "chev-left": '<path d="m15 18-6-6 6-6"/>',
    "grip": '<circle cx="9" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="18" r="1"/>',
    "undo": '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    "redo": '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
    "download": '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    "user": '<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>',
    "lock": '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    "mail": '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-9 5.7a2 2 0 0 1-2 0L2 7"/>',
    "eye": '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
    "loader": '<path d="M21 12a9 9 0 1 1-6.2-8.6"/>',
    "alert": '<path d="m21.7 18-8-14a2 2 0 0 0-3.5 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3"/><path d="M12 9v4M12 17h.01"/>',
    "cloud": '<path d="M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 1 1 0 9Z"/><path d="m9.5 14 2 2 3.5-3.5"/>',
    "cloud-off": '<path d="m2 2 20 20"/><path d="M5.8 5.8A7 7 0 0 0 9 19h8.5a4.5 4.5 0 0 0 1.3-.2"/><path d="M21.5 15.5A4.5 4.5 0 0 0 17.5 10h-1.8A7 7 0 0 0 9.6 5"/>',
    "file": '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4M16 13H8M16 17H8M10 9H8"/>',
    "slides": '<path d="M2 3h20"/><path d="M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3"/><path d="m7 21 5-5 5 5"/>',
    "image": '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3-3a2 2 0 0 0-2.8 0L6 21"/>',
    "chart": '<path d="M3 3v18h18"/><path d="M18 17V9M13 17V5M8 17v-3"/>',
    "table": '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M12 3v18"/>',
    "text": '<path d="M15 12H3M17 18H3M21 6H3"/>',
    "plus": '<path d="M5 12h14M12 5v14"/>',
    "stop": '<rect x="6" y="6" width="12" height="12" rx="1.5"/>',
    "refresh": '<path d="M3 12a9 9 0 0 1 15.7-6L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.7 6L3 16"/><path d="M8 16H3v5"/>',
    "thumb-up": '<path d="M7 10v12"/><path d="M15 5.9 14 10h5.8a2 2 0 0 1 1.9 2.6l-2.3 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.8a2 2 0 0 0 1.8-1.1L12 2a3.1 3.1 0 0 1 3 3.9Z"/>',
    "thumb-down": '<g transform="rotate(180 12 12)"><path d="M7 10v12"/><path d="M15 5.9 14 10h5.8a2 2 0 0 1 1.9 2.6l-2.3 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.8a2 2 0 0 0 1.8-1.1L12 2a3.1 3.1 0 0 1 3 3.9Z"/></g>',
    "send": '<path d="M14.5 21.7a.5.5 0 0 0 .9 0l6.5-19a.5.5 0 0 0-.6-.6l-19 6.5a.5.5 0 0 0 0 .9l7.9 3.2a2 2 0 0 1 1.1 1.1z"/><path d="m21.9 2.1-11 11"/>',
    "wifi-off": '<path d="M12 20h.01M8.5 16.4a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 5.2-2.7M19 12.9a10 10 0 0 0-2-1.5M2 8.8a15 15 0 0 1 4.2-2.6M22 8.8a15 15 0 0 0-11.3-3.8"/><path d="m2 2 20 20"/>',
    "clock": '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    "logout": '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
    "search": '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    "more": '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    "moon": '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    "layout": '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/>',
    "columns": '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M12 3v18"/>',
    "minimize": '<path d="m14 10 7-7M20 10h-6V4M3 21l7-7M4 14h6v6"/>',
    "message": '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    "activity": '<path d="M22 12h-2.5a2 2 0 0 0-1.9 1.5l-2.4 8.3a.3.3 0 0 1-.5 0L9.2 2.2a.3.3 0 0 0-.5 0L6.4 10.5A2 2 0 0 1 4.5 12H2"/>',
    "printer": '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>',
    "pencil": '<path d="M21.2 6.8a1 1 0 0 0-4-4L3.8 16.2a2 2 0 0 0-.5.8l-1.3 4.4a.5.5 0 0 0 .6.6l4.4-1.3a2 2 0 0 0 .8-.5z"/>',
    "wand": '<path d="m21.6 3.6-1.2-1.2a1.2 1.2 0 0 0-1.8 0L2.4 18.6a1.2 1.2 0 0 0 0 1.8l1.2 1.2a1.2 1.2 0 0 0 1.8 0L21.6 5.4a1.2 1.2 0 0 0 0-1.8M14 7l3 3"/>',
    "settings": '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    "play": '<path d="m6 3 14 9-14 9V3z"/>',
    "shield": '<path d="M20 13c0 5-3.5 7.5-7.7 9a1 1 0 0 1-.7 0C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.2-2.7a1.2 1.2 0 0 1 1.6 0C14.5 3.8 17 5 19 5a1 1 0 0 1 1 1z"/>',
    "list": '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    "book": '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
    "panel": '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/>',
    "home": '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .7-1.5l7-6a2 2 0 0 1 2.6 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    "grid": '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
    "rows": '<rect x="3" y="4" width="6" height="5" rx="1"/><rect x="3" y="15" width="6" height="5" rx="1"/><path d="M13 6h8M13 9h5M13 17h8M13 20h5"/>',
    "updown": '<path d="m7 15 5 5 5-5M7 9l5-5 5 5"/>',
    "trash": '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    "menu": '<path d="M4 12h16M4 6h16M4 18h16"/>',
    "external": '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    "tab": '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M9 3v6"/>',
}


def ic(name, cls=""):
    return f'<svg class="i {cls}" viewBox="0 0 24 24" aria-hidden="true">{ICONS[name]}</svg>'


def ann(n, x, y):
    """Orange numbered design callout at absolute frame coordinates."""
    return f'<div class="ann" style="left:{x}px;top:{y}px">{n}</div>'


def page(title, body, css_href="../src/mock.css", extra_class=""):
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{title}</title>
<link rel="stylesheet" href="{css_href}"></head><body><div class="frame {extra_class}">{body}</div></body></html>"""


LOGO = f'<div class="logo"><span class="mark">{ic("sparkles", "s")}</span>AI Presentation Builder</div>'


def user_button(open_menu=False):
    menu = ""
    if open_menu:
        menu = f"""<div class="menu shadow" style="right:16px;top:48px">
  <div style="padding:8px 10px 10px"><div class="b sm">Priya Sharma</div><div class="xs muted">name@company</div></div>
  <div class="divider" style="margin:2px 0 6px"></div>
  <div class="mi">{ic("user","s")}Account</div>
  <div class="mi">{ic("moon","s")}Appearance<span class="grow"></span><span class="xs muted">System</span></div>
  <div class="divider" style="margin:6px 0"></div>
  <div class="mi hl">{ic("logout","s")}Sign out</div>
</div>"""
    return f'<span class="avatar">PS</span>{menu}'


# ------------------------------------------------------------------ sidebar (Claude-style, collapsible)
RECENTS = [
    # (title, meta html, kind) — kind: live | draft | failed | None
    ("Q3 Product Roadmap", "5/8", "live"),
    ("Board update · June", "", None),
    ("Vendor risk review", "", None),
    ("Onboarding for new hires", "", None),
    ("Hiring plan H2", "Outline", "draft"),
    ("Pricing experiment results", "", None),
    ("Customer interviews synthesis", "", None),
    ("Security review 2026", "", None),
    ("Sales kickoff FY27", "1 failed", "failed"),
    ("Team offsite agenda", "", None),
    ("Market sizing: India SMB", "", None),
    ("Investor update · May", "", None),
]


def recent_item(title, meta="", kind=None, active=False, hover=False):
    lead = {"live": '<span class="dot pulse" style="width:7px;height:7px"></span>',
            "draft": '<span class="dot" style="width:7px;height:7px;background:var(--input)"></span>',
            "failed": '<span class="dot" style="width:7px;height:7px;background:var(--destructive)"></span>'}.get(kind, "")
    color = {"draft": "var(--muted-foreground)", "failed": "var(--destructive)"}.get(kind, "var(--primary)")
    m = f'<span class="meta" style="color:{color}">{meta}</span>' if meta and not hover else ""
    more = f'<span class="subtle">{ic("more","s")}</span>' if hover else ""
    cls = "r" + (" on" if active else "") + (" hover" if hover else "")
    return f'<div class="{cls}">{lead}<span class="tt">{title}</span>{m}{more}</div>'


def sidebar(active="home", active_deck=None, hover_deck=None, recents=8, extra="", user_menu=False, empty=False):
    nav = [("home", "home", "Home", ""), ("all", "grid", "All presentations", "" if empty else str(len(RECENTS)))]
    nav_html = "".join(f'<div class="it{" on" if k == active else ""}">{ic(i,"s")}{t}<span class="cnt">{c}</span></div>' for k, i, t, c in nav)
    nav_html += f'<div class="it">{ic("search","s")}Search<span class="cnt"><span class="kbd">⌘K</span></span></div>'
    if empty:
        rec = '<div class="xs muted" style="padding:6px 8px;line-height:1.5">No presentations yet. Describe one on the Home page and it will show up here.</div>'
    else:
        rec = "".join(recent_item(t, m, k, active=(t == active_deck), hover=(t == hover_deck)) for t, m, k in RECENTS[:recents])
        rec += f'<div class="viewall">{ic("grid","xs")}View all {len(RECENTS)}{ic("chev-right","xs")}</div>'
    menu = ""
    if user_menu:
        menu = f"""<div class="menu shadow" style="left:10px;right:10px;bottom:64px">
  <div style="padding:8px 10px 10px"><div class="b sm">Priya Sharma</div><div class="xs muted">name@company</div></div>
  <div class="divider" style="margin:2px 0 6px"></div>
  <div class="mi">{ic("user","s")}Account</div>
  <div class="mi">{ic("moon","s")}Appearance<span class="grow"></span><span class="xs muted">System</span></div>
  <div class="divider" style="margin:6px 0"></div>
  <div class="mi hl">{ic("logout","s")}Sign out</div></div>"""
    return f"""<nav class="sb" aria-label="Sidebar">
  <div class="sb-head"><div class="logo"><span class="mark">{ic("sparkles","s")}</span>Presentation Builder</div><span class="btn ghost icon" title="Collapse sidebar (⌘\\)">{ic("panel","s")}</span></div>
  <div class="sb-new"><span class="pl">{ic("plus","s")}</span>New presentation</div>
  <div style="margin-top:6px">{nav_html}</div>
  <div class="sb-label"><span>Recents</span></div>
  <div>{rec}</div>
  <div class="sb-foot"><div class="sb-user"><span class="avatar">PS</span><div class="grow" style="min-width:0"><div class="sm b truncate">Priya Sharma</div><div class="xs muted truncate">name@company</div></div><span class="subtle">{ic("updown","s")}</span></div></div>
  {menu}{extra}
</nav>"""


def rail(active=None, tooltip=None):
    items = [("home", "home", "Home"), ("all", "grid", "All presentations"), ("search", "search", "Search")]
    its = "".join(f'<div class="ri{" on" if k == active else ""}" title="{t}">{ic(i,"s")}</div>' for k, i, t in items)
    tip = ""
    if tooltip:
        tip = f'<div class="tip" style="left:64px;top:{tooltip[1]}px">{tooltip[0]}</div>'
    return f"""<nav class="rail" aria-label="Sidebar">
  <div class="ri" title="Expand sidebar (⌘\\)">{ic("panel","s")}</div>
  <div class="ri new" title="New presentation"><span>{ic("plus","s")}</span></div>
  {its}
  <span class="grow"></span><span class="avatar">PS</span>{tip}
</nav>"""


def with_rail(inner, active=None, tooltip=None):
    return f'<div class="shell">{rail(active, tooltip)}<div class="content">{inner}</div></div>'


def with_sidebar(inner, **kw):
    return f'<div class="shell">{sidebar(**kw)}<div class="content">{inner}</div></div>'


def editor_topbar(title="Q3 Product Roadmap", save='<span class="save-state">' + ic("cloud", "s") + "Saved</span>", live=None, right_extra=""):
    live_html = f'<span class="badge live"><span class="dot pulse" style="width:6px;height:6px"></span>{live}</span>' if live else ""
    return f"""<header class="topbar">
  <span class="sm muted">Presentations</span><span class="subtle">/</span>
  <div class="input" style="height:32px;width:230px;border-color:transparent;font-weight:600;font-size:14px;padding:0 6px">{title}</div>
  {live_html}{save}
  <span class="grow"></span>
  <span class="btn ghost icon">{ic("undo","s")}</span><span class="btn ghost icon">{ic("redo","s")}</span>
  {right_extra}
  <span class="select" style="height:32px"><span class="k">Theme</span>Paper{ic("chev-down","xs")}</span>
  <span class="btn sm">{ic("play","xs")}Present</span>
  <span class="btn sm primary">{ic("download","s")}Export</span>
</header>"""


# ------------------------------------------------------------------ slides
def bar_chart(values=(62, 48, 35, 22), labels=("Growth", "Platform", "Mobile", "Data"), colors=("#4f46e5", "#0891b2", "#f59e0b", "#db2777")):
    w, h, base = 400, 230, 195
    gap = w / len(values)
    bars = []
    for i, (v, l, c) in enumerate(zip(values, labels, colors)):
        x = 30 + i * gap
        bh = v * 2.4
        bars.append(f'<rect x="{x}" y="{base-bh}" width="{gap-42}" height="{bh}" rx="4" fill="{c}"/>'
                    f'<text x="{x+(gap-42)/2}" y="{base+18}" font-size="13" text-anchor="middle" fill="#4b5563">{l}</text>'
                    f'<text x="{x+(gap-42)/2}" y="{base-bh-6}" font-size="12" text-anchor="middle" fill="#111827" font-weight="600">{v}%</text>')
    grid = "".join(f'<line x1="20" x2="{w}" y1="{base-k*48}" y2="{base-k*48}" stroke="#e5e7eb"/>' for k in range(0, 4))
    return f'<svg class="chart" viewBox="0 0 {w} {h}" preserveAspectRatio="xMidYMid meet">{grid}{"".join(bars)}</svg>'


def line_chart():
    pts_a = [(40, 170), (130, 150), (220, 128), (310, 96), (390, 70)]
    pts_b = [(40, 185), (130, 176), (220, 160), (310, 140), (390, 122)]
    pa = " ".join(f"{x},{y}" for x, y in pts_a)
    pb = " ".join(f"{x},{y}" for x, y in pts_b)
    grid = "".join(f'<line x1="30" x2="400" y1="{195-k*40}" y2="{195-k*40}" stroke="#e5e7eb"/>' for k in range(5))
    labels = "".join(f'<text x="{x}" y="215" font-size="12" text-anchor="middle" fill="#4b5563">{m}</text>' for (x, _), m in zip(pts_a, ["Q1", "Q2", "Q3", "Q4", "Q1'27"]))
    dots = "".join(f'<circle cx="{x}" cy="{y}" r="4" fill="#4f46e5"/>' for x, y in pts_a)
    return f'''<svg class="chart" viewBox="0 0 420 225">{grid}<polyline points="{pb}" fill="none" stroke="#0891b2" stroke-width="3" stroke-dasharray="6 5"/>
<polyline points="{pa}" fill="none" stroke="#4f46e5" stroke-width="3.5"/>{dots}{labels}
<rect x="44" y="8" width="10" height="10" fill="#4f46e5" rx="2"/><text x="60" y="17" font-size="12" fill="#374151">Plan</text>
<rect x="104" y="8" width="10" height="10" fill="#0891b2" rx="2"/><text x="120" y="17" font-size="12" fill="#374151">Baseline</text></svg>'''


def s_title():
    return '''<div class="slide title-layout"><div class="pad"><div class="accent"></div><div class="t">Q3 Product Roadmap</div>
<div class="st">Leadership review · July 2026</div></div></div>'''


def s_where():
    return '''<div class="slide"><div class="pad"><div class="t">Where we are after Q2</div><div class="cols">
<ul><li>v2 shipped to 100% of customers</li><li>NPS up from 32 to 41</li><li>Churn down 1.8 pts quarter on quarter</li><li>Support tickets per account down 22%</li></ul>
<div class="img"><span class="cap">Team planning · Openverse CC BY</span></div></div></div></div>'''


def s_priorities(as_table=False, changed=False):
    if as_table:
        right = '''<table><tr><th>Team</th><th>Q3 focus</th><th>Share</th></tr>
<tr><td>Growth</td><td>Self-serve onboarding</td><td>35%</td></tr><tr><td>Platform</td><td>Multi-region</td><td>30%</td></tr>
<tr><td>Mobile</td><td>Offline mode</td><td>20%</td></tr><tr><td>Data</td><td>Usage analytics</td><td>15%</td></tr></table>'''
        tag = '<span class="changed-tag">✦ Updated by AI · just now</span>' if changed else ""
        body = f'<div class="cols one"><div class="{"changed" if changed else ""}" style="align-self:start">{tag}{right}</div></div>'
        return f'<div class="slide"><div class="pad"><div class="t">Q3 priorities by team</div>{body}</div></div>'
    return f'''<div class="slide"><div class="pad"><div class="t">Q3 priorities by team</div><div class="cols">
<ul><li>Growth: self-serve onboarding</li><li>Platform: multi-region hosting</li><li>Mobile: offline mode</li><li>Data: usage analytics</li></ul>
<div>{bar_chart((35, 30, 20, 15))}</div></div></div></div>'''


def s_buildbuy(partial=False):
    if partial:
        right = '''<div><div class="ch">Buy</div><ul><li>Live in 6 weeks with vendor SDK</li>
<li>Predictable per-seat pricing<span class="caret"></span></li></ul>
<div class="shimmer ai sk" style="width:80%;margin-top:1.4cqw"></div><div class="shimmer ai sk" style="width:55%"></div></div>'''
    else:
        right = '''<div><div class="ch">Buy</div><ul><li>Live in 6 weeks with vendor SDK</li><li>Predictable per-seat pricing</li><li>Limited custom events</li></ul></div>'''
    return f'''<div class="slide"><div class="pad"><div class="t">Build vs buy: product analytics</div><div class="cols">
<div><div class="ch">Build</div><ul><li>Full control of event model</li><li>2 engineers for one quarter</li><li>Ongoing maintenance cost</li></ul></div>
{right}</div></div></div>'''


def s_revenue():
    return f'''<div class="slide"><div class="pad"><div class="t">Revenue outlook</div><div class="cols one"><div>{line_chart()}</div></div></div></div>'''


def s_pricing(changed=False):
    tag = '<span class="changed-tag">✦ Added by AI</span>' if changed else ""
    return f'''<div class="slide"><div class="pad"><div class="t">Pricing</div><div class="cols {"changed" if changed else ""}">{tag}
<ul><li>Starter stays free up to 3 seats</li><li>Team plan moves to usage-based</li></ul><ul><li>Enterprise adds SSO + audit log</li><li>Annual discount 15%</li></ul></div></div></div>'''


def s_risks():
    return '''<div class="slide"><div class="pad"><div class="t">Risks & mitigations</div><div class="cols one"><table>
<tr><th>Risk</th><th>Impact</th><th>Mitigation</th></tr><tr><td>Multi-region slips</td><td>High</td><td>Phase by region</td></tr>
<tr><td>Hiring delays</td><td>Medium</td><td>Contractor bridge</td></tr><tr><td>Vendor lock-in</td><td>Low</td><td>Export clause</td></tr></table></div></div></div>'''


def s_asks():
    return '''<div class="slide"><div class="pad"><div class="t">Asks from leadership</div><div class="cols one">
<ul><li>Approve 2 platform hires</li><li>Analytics budget decision by 15 July</li><li>Exec sponsor for multi-region</li></ul></div></div></div>'''


def s_skeleton(title=None, ai=False):
    cls = "shimmer ai" if ai else "shimmer"
    t = f'<div class="t" style="color:#9ca3af">{title}</div>' if title else f'<div class="{cls}" style="height:3.4cqw;width:55%"></div>'
    return f'''<div class="slide"><div class="pad">{t}<div class="cols"><div>
<div class="{cls} sk" style="width:90%"></div><div class="{cls} sk" style="width:75%"></div><div class="{cls} sk" style="width:82%"></div></div>
<div class="{cls}" style="height:100%"></div></div></div></div>'''


def thumb(n, slide, sel=False, tag="", dim=False):
    style = ' style="opacity:.55"' if dim else ""
    return f'<div class="thumb {"sel" if sel else ""}"{style}><span class="n">{n}</span><div class="s">{slide}</div>{tag}</div>'


# ------------------------------------------------------------------ draft slide previews (storyboard)
VISUAL_PH = {
    "image": ("image", "Photo", "AI finds a stock photo"),
    "chart": ("chart", "Chart", "AI picks the chart type & data"),
    "table": ("table", "Table", "AI fills rows and columns"),
}


def vis_placeholder(visual):
    icon, label, hint = VISUAL_PH[visual]
    return f'<div class="vis-ph">{ic(icon)}<span>{label}</span><span class="h">{hint}</span></div>'


def draft_slide(title, layout, points, visual="none"):
    """What an outline item will roughly look like, following the renderer's layout rules
    (title/section: no columns · content: 1 column · two-column/comparison: 2 columns)."""
    bullets = lambda pts: "<ul>" + "".join(f"<li>{p}</li>" for p in pts) + "</ul>"
    if layout in ("title", "section"):
        sub = f'<div class="st">{points[0]}</div>' if points else ""
        return f'<div class="slide draft title-layout"><div class="pad"><div class="accent" style="width:10cqw;height:1cqw"></div><div class="t">{title}</div>{sub}</div></div>'
    if layout == "comparison":
        groups = {}
        for p in points:
            head, _, rest = p.partition(":")
            groups.setdefault(head.strip(), []).append(rest.strip() or head)
        cols = "".join(f'<div><div class="ch">{h}</div>{bullets(v)}</div>' for h, v in list(groups.items())[:2])
        return f'<div class="slide draft"><div class="pad"><div class="t">{title}</div><div class="cols">{cols}</div></div></div>'
    if visual != "none":
        body = f'<div class="cols">{bullets(points)}<div>{vis_placeholder(visual)}</div></div>'
    elif layout == "two-column":
        half = (len(points) + 1) // 2
        body = f'<div class="cols">{bullets(points[:half])}{bullets(points[half:])}</div>'
    else:
        body = f'<div class="cols one">{bullets(points)}</div>'
    return f'<div class="slide draft"><div class="pad"><div class="t">{title}</div>{body}</div></div>'


LAYOUT_WF = {
    "title": '<span style="flex:1"></span><i style="width:60%;margin:0 auto;height:5px"></i><i style="width:36%;margin:0 auto"></i><span style="flex:1"></span>',
    "section": '<span style="flex:1"></span><i style="width:50%;height:6px"></i><span style="flex:1"></span>',
    "content": '<i style="width:55%;height:5px"></i><i style="width:80%"></i><i style="width:70%"></i><i style="width:75%"></i>',
    "two-column": '<i style="width:55%;height:5px"></i><div style="display:flex;gap:5px;flex:1"><div style="flex:1;display:flex;flex-direction:column;gap:3px"><i></i><i style="width:80%"></i><i></i></div><div style="flex:1;display:flex;flex-direction:column;gap:3px"><i></i><i style="width:70%"></i><i></i></div></div>',
    "comparison": '<i style="width:55%;height:5px"></i><div style="display:flex;gap:5px;flex:1"><div style="flex:1;border:1px solid #c9cbd6;border-radius:3px;padding:2px;display:flex;flex-direction:column;gap:3px"><i style="width:50%"></i><i></i></div><div style="flex:1;border:1px solid #c9cbd6;border-radius:3px;padding:2px;display:flex;flex-direction:column;gap:3px"><i style="width:50%"></i><i></i></div></div>',
}
