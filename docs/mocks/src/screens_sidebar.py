"""Screen 10: collapsible sidebar — states & behaviour board."""
from parts import RECENTS, ic, rail, recent_item, s_priorities, sidebar


def mini(inner, h=520, bg="var(--background)"):
    return f'<div style="position:relative;width:100%;height:{h}px;border-radius:14px;border:1px solid var(--border);overflow:hidden;background:{bg}">{inner}</div>'


def placeholder(x=260):
    return f"""<div style="position:absolute;left:{x}px;right:0;top:0;bottom:0;padding:40px 24px">
<div class="shimmer" style="height:22px;width:60%;margin:0 auto"></div>
<div class="shimmer" style="height:90px;margin-top:22px;border-radius:10px"></div>
<div class="row" style="gap:10px;margin-top:22px"><div class="shimmer" style="height:80px;flex:1;border-radius:8px"></div><div class="shimmer" style="height:80px;flex:1;border-radius:8px"></div></div></div>"""


def editor_placeholder(x=60):
    return f"""<div style="position:absolute;left:{x}px;right:0;top:0;bottom:0">
<div style="height:44px;background:#fff;border-bottom:1px solid var(--border);display:flex;align-items:center;padding:0 12px;gap:8px" class="sm"><span class="muted">Presentations</span><span class="subtle">/</span><b>Q3 Product Roadmap</b></div>
<div style="display:flex;height:100%"><div style="width:110px;background:#fff;border-right:1px solid var(--border);padding:8px" class="col">
{''.join('<div class="shimmer" style="height:52px;border-radius:5px"></div>' for _ in range(5))}</div>
<div style="flex:1;padding:18px"><div style="border:1px solid var(--border);border-radius:8px;overflow:hidden">{s_priorities()}</div></div></div></div>"""


def sidebar_states():
    expanded = mini(sidebar(active="home", recents=5) + placeholder())

    collapsed = mini(f"""<div style="position:absolute;inset:0;display:flex">{rail(active=None, tooltip=('Expand sidebar <span class="kbd">⌘ \\</span>', 14))}</div>{editor_placeholder()}""")

    item_menu = f"""<div class="menu shadow" style="left:150px;top:330px;min-width:170px">
<div class="mi">{ic("external","s")}Open in new tab</div><div class="mi hl">{ic("pencil","s")}Rename</div><div class="mi">{ic("download","s")}Export…</div>
<div class="divider" style="margin:6px 0"></div><div class="mi" style="color:var(--destructive)">{ic("trash","s")}Delete</div></div>"""
    menu = mini(sidebar(active=None, hover_deck="Vendor risk review", recents=5, extra=item_menu) + placeholder())

    rename_input = '<span class="input focus" style="height:26px;flex:1;padding:0 6px;font-size:13px"><span style="background:rgb(66 80 213/.18)">Board update · June</span></span>'
    rn = sidebar(active=None, recents=5).replace('<span class="tt">Board update · June</span>', rename_input)
    rename = mini(rn + f"""<div style="position:absolute;left:276px;top:250px;right:16px" class="xs muted">Enter saves · Esc cancels.<br>Same rule as the editor title: 1–120 characters.</div>""")

    def legend_row(kind, title, meta, text):
        return f'<div style="display:grid;grid-template-columns:230px 1fr;gap:14px;align-items:center;padding:6px 0"><div class="sb" style="width:auto;height:auto;padding:0;border:0;background:transparent">{recent_item(title, meta, kind)}</div><div class="xs muted">{text}</div></div>'
    status = mini(f"""<div style="padding:22px 20px"><h3>Recents update in real time</h3>
<p class="xs muted" style="margin-top:4px">The sidebar subscribes to the same run events as the editor, so status changes show up without a reload.</p>
<div style="margin-top:16px;background:#f9f9fa;border:1px solid var(--border);border-radius:10px;padding:8px 12px">
{legend_row("live", "Q3 Product Roadmap", "5/8", "Generating now: pulsing dot and slide progress")}
{legend_row("draft", "Hiring plan H2", "Outline", "Outline drafted, no slides generated yet")}
{legend_row("failed", "Sales kickoff FY27", "1 failed", "A slide failed. Opening it shows Retry")}
{legend_row(None, "Board update · June", "", "Ready: no badge, just the title")}</div>
<p class="xs muted" style="margin-top:14px">Order: most recently edited first. The list shows the 10 most recent, then <b>View all</b>.</p></div>""", bg="#fff")

    peek = mini(f"""<div style="position:absolute;inset:0;display:flex">{rail()}</div>{editor_placeholder()}
<div class="scrim" style="left:260px"></div>
<div style="position:absolute;left:0;top:0;bottom:0;z-index:30;box-shadow:8px 0 30px -6px rgb(0 0 0/.3)">{sidebar(active=None, active_deck="Q3 Product Roadmap", recents=5)}</div>""")

    phone_drawer = f"""<div style="position:relative;width:300px;height:500px;margin:10px auto;border-radius:26px;border:8px solid #1f1f23;overflow:hidden;background:var(--background)">
<div style="height:44px;background:#fff;border-bottom:1px solid var(--border);display:flex;align-items:center;gap:10px;padding:0 12px">{ic("menu","s")}<b class="sm">Q3 Product Roadmap</b></div>
<div style="padding:14px"><div style="border:1px solid var(--border);border-radius:6px;overflow:hidden">{s_priorities()}</div></div>
<div class="scrim"></div><div style="position:absolute;left:0;top:0;bottom:0;width:236px;z-index:30;overflow:hidden">
<div style="transform:scale(.9);transform-origin:top left;height:111%">{sidebar(active=None, active_deck="Q3 Product Roadmap", recents=6)}</div></div></div>"""
    phone = mini(phone_drawer, bg="#ececf0")

    empty = mini(sidebar(active="home", empty=True) + f"""<div style="position:absolute;left:260px;right:0;top:0;bottom:0;padding:60px 20px;text-align:center">
<div style="font-size:19px;font-weight:600">Welcome, Priya</div><p class="xs muted" style="margin-top:6px">Describe your first presentation to get started.</p>
<div class="shimmer" style="height:90px;margin-top:20px;border-radius:10px"></div></div>""")

    delete = mini(sidebar(active=None, hover_deck="Vendor risk review", recents=5) + placeholder() + f"""<div class="scrim"></div>
<div class="card shadow" style="position:absolute;left:40px;right:40px;top:150px;padding:20px;z-index:40">
<h3 style="font-size:15px">Delete "Vendor risk review"?</h3><p class="sm muted" style="margin-top:6px">This permanently deletes the presentation and its AI activity. This can't be undone.</p>
<div class="row" style="margin-top:16px;justify-content:flex-end"><span class="btn sm">Cancel</span><span class="btn sm danger">Delete presentation</span></div></div>""")

    cells = [("1", "Expanded: default on Home & All presentations", expanded),
             ("2", "Collapsed rail: default in the editor", collapsed),
             ("3", "Recent item: hover menu", menu),
             ("4", "Inline rename", rename),
             ("5", "Live status in Recents", status),
             ("6", "Editor: expand as overlay (peek)", peek),
             ("7", "Narrow screens (< 1024 px): drawer", phone),
             ("8", "New user: empty Recents", empty),
             ("9", "Delete confirmation", delete)]
    grid = "".join(f'<div class="board-cell"><div class="cap"><span class="ann">{n}</span>{c}</div>{h}</div>' for n, c, h in cells)
    rules = f"""<div class="card" style="margin-top:28px;padding:16px 20px;display:grid;grid-template-columns:repeat(4,1fr);gap:18px" >
<div><div class="sm b">Toggle</div><div class="xs muted" style="margin-top:4px">Panel button or <span class="kbd">⌘ \\</span> / <span class="kbd">Ctrl \\</span>. Remembered per user in a cookie, so the first render is already correct (no flash).</div></div>
<div><div class="sm b">Widths</div><div class="xs muted" style="margin-top:4px">Expanded 260 px · rail 60 px. On Home and All presentations it pushes the content; in the editor it opens as an overlay so the canvas never resizes mid-edit.</div></div>
<div><div class="sm b">Accessibility</div><div class="xs muted" style="margin-top:4px"><code>&lt;nav aria-label="Sidebar"&gt;</code>, toggle has <code>aria-expanded</code>, rail icons have labels and tooltips, Recents is a list of links, and the ⋯ menu opens from the keyboard.</div></div>
<div><div class="sm b">Data</div><div class="xs muted" style="margin-top:4px">Recents = 10 most recently edited decks from <code>GET /api/decks?limit=10</code>. Live status comes from run events, with no polling while the tab is hidden.</div></div></div>"""
    return f"""<div class="board"><h1>Collapsible sidebar · states & behaviour</h1>
<p class="sub">Claude-style navigation: new presentation, Home, All presentations, search, Recents with live status, and the account at the bottom.</p>
<div class="board-grid">{grid}</div>{rules}</div>"""


SCREENS = [("10-sidebar-states", "Sidebar states", sidebar_states, "tall")]
