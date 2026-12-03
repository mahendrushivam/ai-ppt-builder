"""Screens 01–03: sign in, auth states, dashboard."""
from parts import LOGO, RECENTS, ann, draft_slide, ic, s_priorities, s_revenue, s_title, s_where, s_risks, sidebar, user_button, with_sidebar


def sign_in():
    return f"""
<div style="display:grid;grid-template-columns:1fr 1fr;height:900px">
  <section style="background:linear-gradient(150deg,#4250d5 0%,#2d37a6 55%,#1d2470 100%);color:#fff;padding:48px 64px;position:relative;overflow:hidden">
    <div class="logo" style="color:#fff"><span class="mark" style="background:#fff;color:#4250d5">{ic("sparkles","s")}</span>AI Presentation Builder</div>
    <div style="margin-top:120px;max-width:470px">
      <div style="font-size:40px;font-weight:650;line-height:1.12;letter-spacing:-0.02em">Describe it. Review the outline. Watch it build.</div>
      <div style="margin-top:18px;font-size:16px;opacity:.85;line-height:1.55">Decks that stream in slide by slide, refine by chat or by hand, and export as a presentation or a report.</div>
      <div class="col" style="margin-top:34px;gap:14px;font-size:14px">
        <div class="row" style="gap:12px"><span style="width:28px;height:28px;border-radius:8px;background:rgb(255 255 255/.14);display:inline-flex;align-items:center;justify-content:center">{ic("list","s")}</span>Outline first: nothing is written until you approve it</div>
        <div class="row" style="gap:12px"><span style="width:28px;height:28px;border-radius:8px;background:rgb(255 255 255/.14);display:inline-flex;align-items:center;justify-content:center">{ic("activity","s")}</span>Live streaming: every AI step visible as it happens</div>
        <div class="row" style="gap:12px"><span style="width:28px;height:28px;border-radius:8px;background:rgb(255 255 255/.14);display:inline-flex;align-items:center;justify-content:center">{ic("file","s")}</span>Export as slides or as a written report</div>
      </div>
    </div>
    <div style="position:absolute;right:-60px;bottom:-40px;width:460px;transform:rotate(-6deg);border-radius:10px;overflow:hidden;box-shadow:0 30px 60px -10px rgb(0 0 0/.5);opacity:.95">{s_where()}</div>
  </section>

  <section style="display:flex;align-items:center;justify-content:center;background:var(--background)">
    <div class="card shadow" style="width:420px;padding:32px">
      <h1 style="font-size:22px">Welcome back</h1>
      <p class="muted sm" style="margin-top:4px">Sign in to continue to your presentations.</p>
      <div class="tabs" style="margin-top:22px;width:100%;display:grid;grid-template-columns:1fr 1fr"><span class="on" style="justify-content:center">Sign in</span><span style="justify-content:center">Create account</span></div>
      <div style="margin-top:22px"><label class="lbl">Email</label><div class="input">{ic("mail","s")}<span>name@company</span></div></div>
      <div style="margin-top:16px"><label class="lbl">Password</label><div class="input focus"><span>{ic("lock","s")}</span><span class="grow" style="letter-spacing:3px">••••••••••••</span><span class="muted">{ic("eye","s")}</span></div></div>
      <div class="row between" style="margin-top:16px"><span class="row sm"><span class="check on">{ic("check","xs")}</span>Keep me signed in for 7 days</span></div>
      <span class="btn primary block lg" style="margin-top:22px">Sign in</span>
      <div class="row sm muted" style="margin-top:20px;gap:8px;align-items:flex-start">{ic("shield","s")}<span>You stay signed in on this browser with a secure cookie. Sign out any time from the account menu.</span></div>
    </div>
  </section>
</div>
{ann(1, 1302, 306)}{ann(2, 1302, 390)}{ann(3, 1302, 470)}{ann(4, 1302, 513)}{ann(5, 1302, 566)}{ann(6, 1302, 632)}
"""


def auth_card(inner, width=380):
    return f'<div class="card shadow" style="width:{width}px;padding:26px">{inner}</div>'


def auth_states():
    create = auth_card(f"""
<h2>Create your account</h2><p class="muted sm" style="margin-top:2px">Takes 20 seconds. No credit card.</p>
<div style="margin-top:18px"><label class="lbl">Name</label><div class="input">Priya Sharma</div></div>
<div style="margin-top:12px"><label class="lbl">Email</label><div class="input">name@company</div></div>
<div style="margin-top:12px"><label class="lbl">Password</label><div class="input focus"><span class="grow" style="letter-spacing:3px">•••••••••</span>{ic("eye","s")}</div>
<div class="row" style="gap:4px;margin-top:8px"><span style="height:4px;flex:1;border-radius:4px;background:#d08a16"></span><span style="height:4px;flex:1;border-radius:4px;background:#d08a16"></span><span style="height:4px;flex:1;border-radius:4px;background:var(--muted)"></span><span style="height:4px;flex:1;border-radius:4px;background:var(--muted)"></span></div>
<div class="col xs" style="gap:3px;margin-top:8px"><span class="row" style="gap:6px;color:var(--success)">{ic("check","xs")}At least 10 characters</span><span class="row muted" style="gap:6px">{ic("x","xs")}Not a commonly used password</span></div></div>
<span class="btn primary block" style="margin-top:18px">Create account</span>
<p class="xs muted" style="margin-top:12px">AI activity (prompts and AI responses) is kept for 7 days, then deleted. Your presentations are kept until you delete them.</p>""")

    wrong = auth_card(f"""
<h2>Welcome back</h2>
<div class="notice err" style="margin-top:14px">{ic("alert","s")}<span>That email and password don't match. Check them and try again.</span></div>
<div style="margin-top:14px"><label class="lbl">Email</label><div class="input">name@company</div></div>
<div style="margin-top:12px"><label class="lbl">Password</label><div class="input err"><span class="grow" style="letter-spacing:3px">•••••••</span>{ic("eye","s")}</div></div>
<span class="btn primary block" style="margin-top:18px">Sign in</span>""")

    locked = auth_card(f"""
<h2>Welcome back</h2>
<div class="notice warn" style="margin-top:14px">{ic("clock","s")}<span><b>Too many attempts.</b> For your security, sign-in is paused for this email. Try again in <b>14:32</b>.</span></div>
<div style="margin-top:14px"><label class="lbl">Email</label><div class="input">name@company</div></div>
<div style="margin-top:12px"><label class="lbl">Password</label><div class="input disabled"><span class="grow ph">Password</span></div></div>
<span class="btn primary block" disabled style="margin-top:18px">Sign in</span>""")

    loading = auth_card(f"""
<h2>Welcome back</h2>
<div style="margin-top:14px"><label class="lbl">Email</label><div class="input">name@company</div></div>
<div style="margin-top:12px"><label class="lbl">Password</label><div class="input"><span class="grow" style="letter-spacing:3px">••••••••••••</span>{ic("eye","s")}</div></div>
<span class="btn primary block" style="margin-top:18px;opacity:.85">{ic("loader","s")}Signing in…</span>
""")

    expired = f"""<div style="position:relative;width:380px;height:300px;border-radius:14px;overflow:hidden;border:1px solid var(--border)">
<div style="position:absolute;inset:0;background:#fff;filter:blur(1.5px)"><div style="padding:14px">{s_priorities()}</div></div>
<div style="position:absolute;inset:0;background:rgb(0 0 0/.35)"></div>
<div class="card shadow" style="position:absolute;left:30px;right:30px;top:46px;padding:20px">
<h3 style="font-size:15px">Your session has ended</h3><p class="sm muted" style="margin-top:6px">Sign in again to keep working. Your slides are saved, and nothing you typed has been lost.</p>
<div class="row" style="margin-top:16px;justify-content:flex-end"><span class="btn sm">Copy my last message</span><span class="btn sm primary">Sign in again</span></div></div></div>"""

    signout = f"""<div style="position:relative;width:380px;height:300px;border-radius:14px;border:1px solid var(--border);background:#fff;overflow:hidden">
<div style="position:absolute;left:0;bottom:0;height:560px">{sidebar(user_menu=True, recents=3)}</div>
<div style="position:absolute;left:272px;top:20px;right:14px" class="xs muted">Opens from the profile button at the bottom of the sidebar.</div></div>"""

    cells = [("1", "Create account", create), ("2", "Wrong email or password", wrong), ("3", "Rate-limited sign-in", locked),
             ("4", "Submitting", loading), ("5", "Session expired mid-edit", expired), ("6", "Account menu & sign out", signout)]
    grid = "".join(f'<div class="board-cell"><div class="cap"><span class="ann">{n}</span>{c}</div>{h}</div>' for n, c, h in cells)
    return f"""<div class="board" style="min-height:900px"><h1>Login flow · states</h1>
<p class="sub">Email + password, session kept in an HttpOnly cookie. Every state the user can hit.</p>
<div class="board-grid">{grid}</div></div>"""


def deck_card(slide, title, meta, badge=""):
    return f"""<div class="card" style="overflow:hidden;position:relative">
<div style="border-bottom:1px solid var(--border)">{slide}</div>{badge}
<div style="padding:12px 14px"><div class="row between"><span class="b truncate">{title}</span><span class="muted">{ic("more","s")}</span></div>
<div class="xs muted" style="margin-top:2px">{meta}</div></div></div>"""


def title_slide(title, sub):
    return s_title().replace("Q3 Product Roadmap", title).replace("Leadership review · July 2026", sub)


def home():
    live_badge = f"""<div style="position:absolute;right:10px;top:10px;background:#fff;border:1px solid var(--primary-line);box-shadow:0 2px 6px rgb(0 0 0/.1)" class="badge live"><span class="dot pulse" style="width:6px;height:6px"></span>Generating · 5 of 8</div>
<div style="position:absolute;left:0;right:0;top:calc(100% - 74px);height:3px;background:var(--muted)"><div style="width:62%;height:100%;background:var(--primary)"></div></div>"""
    live = ("live", '<span class="dot pulse" style="width:6px;height:6px"></span>Generating 5/8')
    cards = "".join([
        pcard(s_priorities(), "Q3 Product Roadmap", "Writing slide 6 of 8 · just now", [("user", "Leadership"), ("message", "Formal")], live, progress=62),
        pcard(s_revenue(), "Board update · June", "9 slides · Edited 2 hours ago", [("user", "Board"), ("message", "Formal")]),
        pcard(s_risks(), "Vendor risk review", "6 slides · Edited yesterday", [("user", "Procurement"), ("message", "Neutral")]),
    ])
    main = f"""<div style="padding:56px 48px 0;max-width:1000px;margin:0 auto;width:100%">
  <div class="row" style="gap:12px;justify-content:center"><span class="logo"><span class="mark" style="width:34px;height:34px;border-radius:9px">{ic("sparkles")}</span></span>
    <span style="font-size:30px;font-weight:600;letter-spacing:-0.02em">Good afternoon, Priya</span></div>
  <section class="card" style="padding:20px 22px;margin-top:26px;box-shadow:0 6px 24px -10px rgb(0 0 0/.15)">
    <div class="row between"><span class="b">What do you want to present?</span><span class="chip ai">{ic("sparkles","xs")}Sarvam 105B</span></div>
    <div class="ta" style="margin-top:12px;min-height:78px;border-color:var(--primary);outline:2px solid var(--primary);outline-offset:1px">Our Q3 product roadmap for the leadership team: what we shipped in Q2, priorities by team, build vs buy for analytics, revenue outlook, risks and what we need from them<span class="caret"></span></div>
    <div class="row wrap" style="margin-top:12px;gap:8px">
      <span class="select"><span class="k">Slides</span>8{ic("chev-down","xs")}</span>
      <span class="select"><span class="k">Audience</span>Leadership{ic("chev-down","xs")}</span>
      <span class="select"><span class="k">Tone</span>Formal{ic("chev-down","xs")}</span>
      <span class="seg"><span>Brief</span><span class="on">Balanced</span><span>Detailed</span></span>
      <span class="row sm" style="gap:6px;margin-left:2px"><span class="toggle"></span>Images</span>
      <span class="grow"></span><span class="btn primary">{ic("sparkles","s")}Draft outline</span></div>
    <p class="xs muted" style="margin-top:10px">The AI drafts an outline first. You can edit it before any slide is written.</p>
  </section>
  <div class="row wrap" style="margin-top:14px;gap:6px;justify-content:center"><span class="chip">Pitch deck for a food delivery startup</span><span class="chip">Beginner's guide to budgeting</span><span class="chip">Quarterly sales review</span><span class="btn ghost xs">{ic("plus","xs")}Blank presentation</span></div>

  <div class="row between" style="margin:34px 0 12px"><h2 style="font-size:16px">Recent presentations</h2>
    <span class="row sm m" style="gap:4px;color:var(--primary)">View all {len(RECENTS)}{ic("chev-right","s")}</span></div>
  <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px">{cards}</div>
</div>"""
    return with_sidebar(main, active="home", recents=10) + f"""
{ann(1, 270, 18)}{ann(2, 270, 65)}{ann(3, 270, 140)}{ann(4, 270, 247)}{ann(5, 270, 563)}{ann(6, 270, 853)}
{ann(7, 1300, 210)}{ann(8, 1312, 432)}{ann(9, 1312, 560)}"""


STATUS = {
    "live": '<span class="badge live"><span class="dot pulse" style="width:6px;height:6px"></span>Generating 5/8</span>',
    "draft": '<span class="badge neutral">Outline draft</span>',
    "failed": '<span class="badge err">1 slide failed</span>',
    None: '<span class="sm muted">Ready</span>',
}


def list_row(slide, title, kind, slides, edited, hover=False, menu=False):
    menu_html = ""
    if menu:
        menu_html = f"""<div class="menu shadow" style="right:12px;top:44px;min-width:190px">
<div class="mi">{ic("external","s")}Open</div><div class="mi hl">{ic("pencil","s")}Rename</div><div class="mi">{ic("download","s")}Export…</div>
<div class="divider" style="margin:6px 0"></div><div class="mi" style="color:var(--destructive)">{ic("trash","s")}Delete</div></div>"""
    bg = "background:#fafafb;" if hover else ""
    return f"""<div class="row" style="gap:14px;padding:8px 12px;border-radius:10px;position:relative;{bg}">
<div style="width:84px;border-radius:5px;overflow:hidden;border:1px solid var(--border);flex:none">{slide}</div>
<div class="grow"><div class="b truncate">{title}</div><div class="xs muted">{slides if isinstance(slides, str) else f"{slides} slides"} · Paper theme</div></div>
<div style="width:150px">{STATUS[kind]}</div><div class="sm muted" style="width:140px">{edited}</div>
<span class="btn ghost icon {'' if hover else 'subtle'}" style="{'background:#ececef' if menu else ''}">{ic("more","s")}</span>{menu_html}</div>"""


def pcard(slide, title, meta, persona, status="", hover=False, cta="", progress=None):
    chips = "".join(f'<span>{ic(i,"xs")}{t}</span>' for i, t in persona)
    overlay = ""
    if hover:
        overlay = f'<div class="overlay"><span class="btn sm primary">Open</span><span class="btn sm">{ic("play","xs")}Present</span><span class="grow"></span><span class="btn sm icon" style="width:32px">{ic("more","s")}</span></div>'
    bar = f'<div style="position:absolute;left:0;right:0;bottom:0;height:4px;background:var(--muted)"><div style="width:{progress}%;height:100%;background:var(--primary)"></div></div>' if progress else ""
    badge = f'<span class="badge st-badge {status[0]}">{status[1]}</span>' if status else ""
    cta_html = f'<div style="margin-top:10px">{cta}</div>' if cta else ""
    return f"""<div class="pc{' hover' if hover else ''}"><div class="thumb-wrap">{slide}{badge}{overlay}{bar}</div>
<div class="body"><div class="row between"><span class="b truncate" style="font-size:14.5px">{title}</span>{'' if hover else f'<span class="subtle">{ic("more","s")}</span>'}</div>
<div class="xs muted" style="margin-top:2px">{meta}</div><div class="persona">{chips}</div>{cta_html}</div></div>"""


def all_presentations():
    live = ("live", '<span class="dot pulse" style="width:6px;height:6px"></span>Generating 5/8')
    cards = "".join([
        pcard(s_priorities(), "Q3 Product Roadmap", "Writing slide 6 of 8 · just now", [("user", "Leadership"), ("message", "Formal")], live, progress=62),
        pcard(s_revenue(), "Board update · June", "9 slides · Edited 2 hours ago", [("user", "Board"), ("message", "Formal")]),
        pcard(s_risks(), "Vendor risk review", "6 slides · Edited yesterday", [("user", "Procurement"), ("message", "Neutral")], hover=True),
        pcard(title_slide("Onboarding for new hires", "People team · 2026"), "Onboarding for new hires", "11 slides · Edited 3 days ago", [("user", "New joiners"), ("message", "Friendly")]),
        pcard(draft_slide("Hiring plan H2", "content", ["Open roles by team", "Timeline", "Budget"], "table"), "Hiring plan H2", "Outline · 8 slides planned · 4 days ago",
              [("user", "HR leads"), ("message", "Formal")], ("neutral", "Outline draft"),
              cta=f'<span class="btn xs" style="width:100%">Continue outline{ic("chev-right","xs")}</span>'),
        pcard(s_where(), "Pricing experiment results", "7 slides · Edited 6 days ago", [("user", "Product team"), ("message", "Neutral")]),
        pcard(title_slide("Customer interviews", "Synthesis · May"), "Customer interviews synthesis", "10 slides · Edited 12 May", [("user", "Design team"), ("message", "Friendly")]),
        pcard(title_slide("Sales kickoff FY27", "Revenue team"), "Sales kickoff FY27", "7 slides · Edited 2 May", [("user", "Sales"), ("message", "Persuasive")], ("err", "1 slide failed"),
              cta=f'<span class="btn xs" style="width:100%;color:var(--destructive)">{ic("refresh","xs")}Retry slide 4</span>'),
    ])
    main = f"""<div style="padding:26px 40px 0;width:100%">
  <div class="row between"><div><h1>All presentations</h1><p class="sm muted" style="margin-top:2px">{len(RECENTS)} presentations, saved to your account</p></div>
    <span class="btn primary">{ic("plus","s")}New presentation</span></div>
  <div class="row" style="margin-top:16px;gap:10px">
    <div class="input" style="height:34px;width:280px;font-size:13px">{ic("search","s")}<span class="ph">Search by title or content</span><span class="grow"></span><span class="kbd">/</span></div>
    <span class="seg" style="height:34px"><span class="on">All 12</span><span>In progress 3</span><span>Ready 9</span></span>
    <span class="select" style="height:34px"><span class="k">Audience</span>All{ic("chev-down","xs")}</span>
    <span class="grow"></span>
    <span class="select" style="height:34px"><span class="k">Sort</span>Last edited{ic("chev-down","xs")}</span>
    <span class="seg" style="height:34px"><span class="on" title="Cards">{ic("grid","s")}</span><span title="List">{ic("rows","s")}</span></span></div>
  <div class="pgrid" style="margin-top:18px">{cards}</div>
  <div class="row" style="justify-content:center;margin-top:14px"><span class="btn sm">Show 4 more</span></div>
</div>"""
    return with_sidebar(main, active="all", recents=10) + f"""
{ann(1, 188, 141)}{ann(2, 1412, 34)}{ann(3, 272, 102)}{ann(4, 700, 80)}{ann(5, 872, 80)}{ann(6, 1412, 102)}
{ann(7, 272, 160)}{ann(8, 1124, 258)}{ann(9, 272, 358)}{ann(10, 272, 655)}{ann(11, 1412, 655)}{ann(12, 908, 708)}"""
