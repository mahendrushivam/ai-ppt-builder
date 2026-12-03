"""Phase 3 screens (P3-00 … P3-07): documents — listing, a Word-like editor with images and charts, PDF export.

Same tokens, chrome and conventions as Phases 1–2: orange numbered circles are design notes, not UI. Every number in the
example document (revenue, growth, word counts) is illustrative content, not data.
"""
from parts import ICONS, ann, ic
from screens_phase2 import DIAGRAM_CSS, nb, wires

# Extra Lucide icons used only by the Phase 3 screens (added at runtime; earlier output is unchanged).
ICONS.update({
    "bold": '<path d="M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8"/>',
    "italic": '<path d="M19 4h-9M14 20H5M15 4 9 20"/>',
    "underline": '<path d="M6 4v6a6 6 0 0 0 12 0V4M4 20h16"/>',
    "strike": '<path d="M16 4H9a3 3 0 0 0-2.83 4M14 12a4 4 0 0 1 0 8H6M4 12h16"/>',
    "al-left": '<path d="M15 12H3M17 18H3M21 6H3"/>',
    "al-center": '<path d="M17 12H7M19 18H5M21 6H3"/>',
    "al-right": '<path d="M21 12H9M21 18H7M21 6H3"/>',
    "al-justify": '<path d="M3 12h18M3 18h18M3 6h18"/>',
    "ol": '<path d="M10 12h11M10 18h11M10 6h11M4 10h2M4 6h1v4M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"/>',
    "ul": '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    "checks": '<path d="m3 17 2 2 4-4M3 7l2 2 4-4M13 6h8M13 12h8M13 18h8"/>',
    "indent": '<path d="M21 12H11M21 18H11M21 6H11M3 8l4 4-4 4"/>',
    "outdent": '<path d="M21 12H11M21 18H11M21 6H11M7 8l-4 4 4 4"/>',
    "link": '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    "highlight": '<path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>',
    "fcolor": '<path d="m6 16 6-12 6 12M8 12h8"/>',
    "spacing": '<path d="M11 6h10M11 12h10M11 18h10"/><path d="m3 8 3-3 3 3M3 16l3 3 3-3M6 5v14"/>',
    "pagebreak": '<path d="M3 12h3M9 12h6M18 12h3"/><path d="M5 8V4h14v4M5 16v4h14v-4"/>',
    "hr": '<path d="M5 12h14"/>',
    "file-text": '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z"/><path d="M14 2v4a2 2 0 0 0 2 2h4M10 9H8M16 13H8M16 17H8"/>',
    "copy": '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    "upload": '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
    "zoom-in": '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3M11 8v6M8 11h6"/>',
    "zoom-out": '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3M8 11h6"/>',
    "quote": '<path d="M3 21c3 0 7-1 7-8V5c0-1.25-.76-2-2-2H4c-1.25 0-2 .75-2 1.97V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .01-1 1.03V20c0 1 0 1 1 1zM15 21c3 0 7-1 7-8V5c0-1.25-.76-2-2-2h-4c-1.25 0-2 .75-2 1.97V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z"/>',
    "type": '<path d="M4 7V4h16v3M9 20h6M12 4v16"/>',
    "hash": '<path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18"/>',
    "clipboard": '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>',
    "keyboard": '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M6 8h.01M10 8h.01M14 8h.01M18 8h.01M8 12h.01M12 12h.01M16 12h.01M7 16h10"/>',
    "smartphone": '<rect width="14" height="20" x="5" y="2" rx="2"/><path d="M12 18h.01"/>',
    "palette": '<circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.65-.75 1.65-1.69 0-.44-.18-.84-.44-1.13-.29-.29-.44-.65-.44-1.13a1.64 1.64 0 0 1 1.67-1.67h2c3.05 0 5.55-2.5 5.55-5.55C21.97 6.01 17.46 2 12 2z"/>',
    "maximize": '<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>',
    "caption": '<rect width="18" height="14" x="3" y="5" rx="2"/><path d="M7 15h4M15 15h2M7 11h2M13 11h4"/>',
})

P3_CSS = """<style>
/* ---------- Phase 3: document pages (A4 at 96 dpi = 794 × 1123 px; scaled with CSS zoom) ---------- */
.dp { width: 794px; height: 1123px; background: #fff; position: relative; overflow: hidden; flex: none;
      box-shadow: 0 1px 3px rgb(0 0 0 / .10), 0 10px 30px -12px rgb(0 0 0 / .22); padding: 96px 92px 90px;
      font-family: var(--serif); color: #1f2937; font-size: 14.5px; line-height: 1.62; }
.dp.end { display: flex; flex-direction: column; justify-content: flex-end; padding-bottom: 104px; }
.dp .hdr, .dp .ftr { position: absolute; left: 92px; right: 92px; display: flex; justify-content: space-between; font: 11px var(--font); color: #9ca3af; letter-spacing: .02em; }
.dp .hdr { top: 44px; } .dp .ftr { bottom: 44px; }
.dp .dtitle { font: 700 36px/1.15 var(--font); letter-spacing: -0.02em; color: #111827; }
.dp .dsub { font: 15px var(--font); color: #6b7280; margin: 8px 0 26px; }
.dp .accent { width: 56px; height: 5px; border-radius: 3px; background: #4250d5; margin-bottom: 18px; }
.dp h2 { font: 700 21px/1.3 var(--font); color: #111827; margin: 24px 0 8px; letter-spacing: -0.01em; }
.dp h3 { font: 600 16px/1.35 var(--font); color: #111827; margin: 16px 0 6px; }
.dp p { margin: 0 0 11px; }
.dp ul, .dp ol { padding-left: 24px; margin: 0 0 11px; } .dp li { margin: 2px 0; }
.dp blockquote { border-left: 3px solid #4250d5; padding: 2px 0 2px 14px; color: #374151; font-style: italic; margin: 0 0 11px; }
.dp table.dt { width: 100%; border-collapse: collapse; font: 13px/1.45 var(--font); margin: 6px 0 6px; }
.dp table.dt th { background: #eef0fb; color: #312e81; text-align: left; padding: 7px 10px; font-weight: 600; border: 1px solid #dfe2f5; }
.dp table.dt td { padding: 7px 10px; border: 1px solid #e5e7eb; }
.dp table.dt td.num, .dp table.dt th.num { text-align: right; font-variant-numeric: tabular-nums; }
.dp .cap { font: 12px var(--font); color: #6b7280; margin: 4px 0 14px; }
.dp .cap.c { text-align: center; }
.dp .fig { border-radius: 4px; position: relative; }
.dp .pb { border-top: 1px dashed #c7cbe6; margin: 14px 0; position: relative; }
.dp .pb span { position: absolute; left: 50%; top: -9px; transform: translateX(-50%); background: #fff; padding: 0 8px; font: 10.5px var(--font); color: #8b93e8; }
.dp .sel { background: rgb(66 80 213 / .20); border-radius: 2px; }
.dp .hl { background: #fff3a3; }
.dp .lnk { color: #4250d5; text-decoration: underline; text-underline-offset: 2px; }
.dp .cursor { display: inline-block; width: 1.5px; height: 1.1em; background: #111827; vertical-align: text-bottom; }
.dp .ph { color: #b0b4c3; }
.photo { border-radius: 4px; background: linear-gradient(160deg, #c7d2fe 0%, #a5b4fc 35%, #818cf8 60%, #3730a3 100%); position: relative; overflow: hidden; }
.photo::before { content: ""; position: absolute; left: -10%; right: -10%; bottom: -30%; height: 70%; background: #312e81; border-radius: 50% 50% 0 0; opacity: .55; }
.photo::after { content: ""; position: absolute; right: 18%; top: 16%; width: 60px; height: 60px; border-radius: 50%; background: #fde68a; opacity: .9; }
.photo.warm { background: linear-gradient(160deg, #fed7aa 0%, #fdba74 40%, #f97316 75%, #9a3412 100%); }
.photo.warm::before { background: #7c2d12; }
.photo.teal { background: linear-gradient(160deg, #ccfbf1 0%, #5eead4 40%, #0d9488 75%, #134e4a 100%); }
.photo.teal::before { background: #134e4a; }

/* Selection chrome drawn over page content (editor layers) */
.selbox { outline: 2px solid var(--primary); outline-offset: 3px; position: relative; }
.hnd { position: absolute; width: 10px; height: 10px; background: #fff; border: 2px solid var(--primary); border-radius: 2px; z-index: 3; }
.ftb { position: absolute; z-index: 8; display: flex; align-items: center; gap: 2px; background: #fff; border: 1px solid var(--border); border-radius: 9px; padding: 4px; box-shadow: 0 10px 28px -8px rgb(0 0 0 / .25), 0 2px 6px rgb(0 0 0 / .06); font-family: var(--font); font-size: 12.5px; color: var(--foreground); white-space: nowrap; }
.ftb .b { height: 28px; min-width: 28px; padding: 0 7px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; border-radius: 6px; font-size: 12.5px; }
.ftb .b.on { background: var(--primary-soft); color: var(--primary); font-weight: 600; }
.ftb .sep { width: 1px; height: 18px; background: var(--border); margin: 0 3px; }

/* Editor chrome */
.ed-shell { display: flex; height: 900px; }
.ed-shell > .content { flex: 1; min-width: 0; display: flex; flex-direction: column; position: relative; }
.tb { height: 46px; background: #fff; border-bottom: 1px solid var(--border); display: flex; align-items: center; gap: 1px; padding: 0 12px; flex: none; }
.tb .b { width: 30px; height: 30px; display: inline-flex; align-items: center; justify-content: center; border-radius: 6px; color: #27272a; flex: none; }
.tb .b.on { background: var(--primary-soft); color: var(--primary); }
.tb .b.w { width: auto; padding: 0 8px; gap: 5px; font-size: 13px; font-weight: 500; }
.tb .sep { width: 1px; height: 22px; background: var(--border); margin: 0 6px; flex: none; }
.tb .dd { height: 30px; display: inline-flex; align-items: center; gap: 6px; padding: 0 8px; border: 1px solid var(--border); border-radius: 6px; font-size: 13px; background: #fff; flex: none; justify-content: space-between; }
.tb .dd.open { border-color: var(--primary); outline: 2px solid var(--primary-line); }
.tb .sw { position: relative; } .tb .sw::after { content: ""; position: absolute; left: 7px; right: 7px; bottom: 4px; height: 3px; border-radius: 2px; background: var(--swc, #4250d5); }
.ed-body { flex: 1; min-height: 0; display: flex; position: relative; }
.outline { width: 232px; flex: none; background: #fff; border-right: 1px solid var(--border); padding: 14px 12px; overflow: hidden; display: flex; flex-direction: column; }
.outline .hd { font-size: 12px; font-weight: 600; color: var(--muted-foreground); text-transform: uppercase; letter-spacing: .05em; display: flex; justify-content: space-between; align-items: center; padding: 0 6px 8px; }
.outline .oi { font-size: 13px; padding: 6px 8px; border-radius: 7px; color: var(--foreground); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.outline .oi.l2 { padding-left: 22px; color: var(--muted-foreground); font-size: 12.5px; }
.outline .oi.on { background: var(--primary-soft); color: var(--primary); font-weight: 600; }
.canvas { flex: 1; min-width: 0; background: #ebebf0; position: relative; overflow: hidden; }
.pagegap { position: absolute; left: 0; right: 0; text-align: center; font-size: 11px; color: var(--subtle-foreground); }
.rpanel { width: 352px; flex: none; background: #fff; border-left: 1px solid var(--border); display: flex; flex-direction: column; min-height: 0; }
.rpanel .ph { height: 50px; display: flex; align-items: center; gap: 8px; padding: 0 16px; border-bottom: 1px solid var(--border); font-weight: 600; }
.rpanel .pb { padding: 14px 16px; display: flex; flex-direction: column; gap: 14px; overflow: hidden; }
.rpanel .sec { font-size: 12px; font-weight: 600; color: var(--muted-foreground); margin-bottom: 6px; display: flex; justify-content: space-between; }
.status { height: 30px; flex: none; background: #fff; border-top: 1px solid var(--border); display: flex; align-items: center; gap: 14px; padding: 0 14px; font-size: 12px; color: var(--muted-foreground); }
.doc-rail { width: 60px; flex: none; height: 100%; background: #f9f9fa; border-right: 1px solid var(--border); display: flex; flex-direction: column; align-items: center; padding: 10px 0; gap: 4px; }
.doc-rail .ri { width: 38px; height: 38px; border-radius: 9px; display: flex; align-items: center; justify-content: center; }
.doc-rail .ri.on { background: #ebebef; }
.doc-rail .ri.new span { width: 28px; height: 28px; border-radius: 50%; background: var(--primary); color: #fff; display: inline-flex; align-items: center; justify-content: center; }

/* Menus used by the editor */
.mn { position: absolute; z-index: 30; background: #fff; border: 1px solid var(--border); border-radius: 10px; padding: 6px; box-shadow: 0 16px 40px -10px rgb(0 0 0 / .28), 0 2px 6px rgb(0 0 0 / .06); }
.mn .mi { display: flex; align-items: center; gap: 10px; padding: 7px 10px; border-radius: 6px; font-size: 13px; }
.mn .mi.hl { background: var(--muted); } .mn .mi.on { background: var(--primary-soft); color: var(--primary); }
.mn .kb { margin-left: auto; font-size: 11px; color: var(--subtle-foreground); font-family: var(--font); }
.mn .grp { font-size: 11px; font-weight: 600; color: var(--subtle-foreground); text-transform: uppercase; letter-spacing: .05em; padding: 8px 10px 4px; }

/* Listing */
.dgrid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 18px; }
.dc { background: #fff; border: 1px solid var(--border); border-radius: 14px; overflow: hidden; position: relative; }
.dc .th { height: 196px; background: #f1f1f4; border-bottom: 1px solid var(--border); position: relative; overflow: hidden; display: flex; justify-content: center; padding-top: 16px; }
.dc .th .dp { zoom: .27; box-shadow: 0 4px 18px rgb(0 0 0 / .18); }
.dc .body { padding: 11px 14px 12px; }
.dc.hover { box-shadow: 0 14px 30px -10px rgb(0 0 0 / .25); border-color: #d4d4dc; }
.dc .ov { position: absolute; left: 0; right: 0; top: 0; height: 196px; background: linear-gradient(180deg, rgb(10 10 20 / 0) 35%, rgb(10 10 20 / .55) 100%); display: flex; align-items: flex-end; gap: 6px; padding: 10px; }
.dc .kind { display: inline-flex; align-items: center; gap: 4px; height: 22px; padding: 0 8px; border-radius: 99px; background: var(--muted); font-size: 11.5px; color: var(--muted-foreground); }

/* Template / option tiles */
.tiles { display: grid; gap: 10px; }
.tile { border: 1px solid var(--border); border-radius: 10px; background: #fff; padding: 8px; display: flex; flex-direction: column; gap: 6px; align-items: center; font-size: 12px; }
.tile.on { border-color: var(--primary); outline: 1px solid var(--primary); background: var(--primary-soft); color: var(--primary); font-weight: 600; }
.mini { background: #fff; border: 1px solid #d9dbe6; border-radius: 3px; position: relative; display: flex; flex-direction: column; gap: 4px; padding: 7px 6px; }
.mini i { display: block; height: 3px; border-radius: 2px; background: #cfd2de; }
.mini i.h { height: 5px; background: #8b93e8; width: 60%; }
.tile.on .mini { border-color: #aab1f0; }

/* Dialogs */
.scrim3 { position: absolute; inset: 0; background: rgb(10 10 20 / .42); z-index: 40; }
.dlg { position: absolute; z-index: 45; background: #fff; border-radius: 16px; box-shadow: 0 30px 80px -20px rgb(0 0 0 / .45); display: flex; flex-direction: column; overflow: hidden; }
.dlg .dh { height: 58px; display: flex; align-items: center; gap: 10px; padding: 0 20px; border-bottom: 1px solid var(--border); flex: none; }
.dlg .df { height: 64px; display: flex; align-items: center; gap: 10px; padding: 0 20px; border-top: 1px solid var(--border); flex: none; }
.ptab { display: inline-flex; gap: 4px; border-bottom: 1px solid var(--border); padding: 0 20px; }
.ptab span { padding: 11px 12px; font-size: 13.5px; font-weight: 500; color: var(--muted-foreground); border-bottom: 2px solid transparent; display: inline-flex; gap: 6px; align-items: center; }
.ptab span.on { color: var(--primary); border-color: var(--primary); font-weight: 600; }
.imgres { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
.imgres .r { aspect-ratio: 4 / 3; border-radius: 8px; position: relative; overflow: hidden; }
.imgres .r.on { outline: 3px solid var(--primary); outline-offset: 2px; }
.imgres .r .ck { position: absolute; right: 6px; top: 6px; width: 22px; height: 22px; border-radius: 50%; background: var(--primary); color: #fff; display: flex; align-items: center; justify-content: center; }

/* States board cells */
.cellcard { background: #fff; border: 1px solid var(--border); border-radius: 14px; padding: 16px; position: relative; min-height: 250px; }
.savepill { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; height: 28px; padding: 0 10px; border-radius: 99px; border: 1px solid var(--border); background: #fff; }
.progress3 { height: 6px; border-radius: 3px; background: var(--muted); overflow: hidden; } .progress3 i { display: block; height: 100%; background: var(--primary); border-radius: 3px; }
.kbdrow { display: flex; justify-content: space-between; align-items: center; font-size: 12.5px; padding: 5px 0; border-bottom: 1px solid #f1f1f3; }
.kbdrow:last-child { border-bottom: 0; }
.backlog { display: inline-flex; align-items: center; height: 18px; padding: 0 6px; border-radius: 5px; font-size: 10px; font-weight: 700; letter-spacing: .02em; color: var(--annot); border: 1px dashed var(--annot); background: #fff; }
</style>"""


# ------------------------------------------------------------------ example document (illustrative content)
DOC_TITLE = "Q3 Business Review"


def bars_svg(w=610, h=260, compact=False):
    """Grouped bar chart: revenue by region, FY25 vs FY26 (₹ crore, illustrative)."""
    cats = ["North", "South", "East", "West"]
    a = [42, 55, 31, 48]
    b = [51, 63, 36, 59]
    base, top = h - 38, 34
    scale = (base - top) / 70
    gw = (w - 70) / len(cats)
    grid = "".join(f'<line x1="46" x2="{w-8}" y1="{base - k*20*scale:.1f}" y2="{base - k*20*scale:.1f}" stroke="#e5e7eb"/>'
                   f'<text x="38" y="{base - k*20*scale + 4:.1f}" font-size="11" text-anchor="end" fill="#6b7280">{k*20}</text>' for k in range(4))
    bars = []
    for i, (c, va, vb) in enumerate(zip(cats, a, b)):
        x0 = 60 + i * gw
        bw = gw * 0.3
        bars.append(f'<rect x="{x0+gw*0.12:.1f}" y="{base-va*scale:.1f}" width="{bw:.1f}" height="{va*scale:.1f}" rx="3" fill="#a5b0f0"/>'
                    f'<rect x="{x0+gw*0.12+bw+4:.1f}" y="{base-vb*scale:.1f}" width="{bw:.1f}" height="{vb*scale:.1f}" rx="3" fill="#4250d5"/>'
                    f'<text x="{x0+gw*0.12+bw+2:.1f}" y="{base+18}" font-size="12" text-anchor="middle" fill="#4b5563">{c}</text>'
                    + ("" if compact else f'<text x="{x0+gw*0.12+bw*1.5+4:.1f}" y="{base-vb*scale-6:.1f}" font-size="11" text-anchor="middle" fill="#111827" font-weight="600">{vb}</text>'))
    legend = ('<rect x="60" y="6" width="11" height="11" rx="2" fill="#a5b0f0"/><text x="76" y="16" font-size="12" fill="#374151">FY25</text>'
              '<rect x="122" y="6" width="11" height="11" rx="2" fill="#4250d5"/><text x="138" y="16" font-size="12" fill="#374151">FY26</text>')
    return f'<svg viewBox="0 0 {w} {h}" width="100%" style="display:block;font-family:Geist,Noto Sans CJK SC,sans-serif">{grid}{"".join(bars)}{legend}</svg>'


def region_table(selected=False):
    sel = ' style="background:rgb(66 80 213 / .14);outline:2px solid var(--primary);outline-offset:-2px"' if selected else ""
    sel2 = ' style="background:rgb(66 80 213 / .14)"' if selected else ""
    return f"""<table class="dt"><tr><th>Region</th><th class="num">Q2 (₹ cr)</th><th class="num">Q3 (₹ cr)</th><th class="num">Change</th><th>Comment</th></tr>
<tr><td>North</td><td class="num">11.8</td><td class="num">13.1</td><td class="num">+11%</td><td>Two new enterprise accounts</td></tr>
<tr><td>South</td><td class="num">14.9</td><td class="num"{sel}>16.4</td><td class="num"{sel2}>+10%</td><td>Renewals ahead of plan</td></tr>
<tr><td>East</td><td class="num">8.2</td><td class="num">8.6</td><td class="num">+5%</td><td>Channel partner ramping</td></tr>
<tr><td>West</td><td class="num">13.0</td><td class="num">15.2</td><td class="num">+17%</td><td>Pricing change landed</td></tr></table>"""


def hdr(left=DOC_TITLE, right="Q3 2026"):
    return f'<div class="hdr"><span>{left}</span><span>{right}</span></div>'


def ftr(n, total=4):
    return f'<div class="ftr"><span>Confidential</span><span>Page {n} of {total}</span></div>'


def page1(selection=False, heading_cursor=False):
    s1 = '<span class="sel">Revenue grew 12% quarter on quarter to ₹53.3 crore</span>' if selection else "Revenue grew 12% quarter on quarter to ₹53.3 crore"
    h1 = '1. Executive summary<span class="cursor"></span>' if heading_cursor else "1. Executive summary"
    end = "" if heading_cursor else '<span class="cursor"></span>'
    return f"""<div class="dp">{ftr(1)}
<div class="accent"></div><div class="dtitle">{DOC_TITLE}</div>
<div class="dsub">Leadership review · prepared by Priya Sharma · 14 October 2026</div>
<h2>{h1}</h2>
<p>{s1}, led by the West region after the pricing change in July. Gross margin held at 64%, and net revenue retention
reached 118% as renewals in the South came in ahead of plan.</p>
<p>Two risks need a decision this quarter: the <span class="hl">East channel partner is ramping slower than planned</span>, and the
multi-region hosting launch depends on two platform hires that are still open. Section 4 proposes owners and dates.</p>
<blockquote>“Q3 is the first quarter where every region grew. The task for Q4 is to keep that without adding headcount.”</blockquote>
<h2>2. Revenue by region</h2>
<p>Every region grew in Q3. West grew fastest after the pricing change; East grew least while its channel partner is
still onboarding. Figures are in ₹ crore and exclude one-off services.</p>
{region_table()}
<div class="cap">Table 1. Revenue by region, Q2 vs Q3 2026.</div>
<h3>2.1 What changed since Q2</h3>
<ul><li>Usage-based pricing on the Team plan went live on 1 July.</li><li>Two enterprise accounts signed in the North.</li>
<li>The East partner finished onboarding in September{end}</li></ul>
</div>"""


def page1_bottom():
    return f"""<div class="dp end">{ftr(1)}
<p>Every region grew in Q3. West grew fastest after the pricing change; East grew least while its channel partner is
still onboarding. Figures are in ₹ crore and exclude one-off services.</p>
{region_table()}
<div class="cap">Table 1. Revenue by region, Q2 vs Q3 2026.</div>
<h3>2.1 What changed since Q2</h3>
<ul><li>Usage-based pricing on the Team plan went live on 1 July.</li><li>Two enterprise accounts signed in the North.</li>
<li>The East partner finished onboarding in September.</li></ul>
</div>"""


def page2(chart_selected=False):
    chart = f'<div class="fig" style="margin:6px 0 0">{bars_svg()}</div>'
    if chart_selected:
        handles = "".join(f'<span class="hnd" style="{p}"></span>' for p in (
            "left:-9px;top:-9px", "right:-9px;top:-9px", "left:-9px;bottom:-9px", "right:-9px;bottom:-9px",
            "left:calc(50% - 5px);top:-9px", "left:calc(50% - 5px);bottom:-9px", "left:-9px;top:calc(50% - 5px)", "right:-9px;top:calc(50% - 5px)"))
        chart = f'<div class="fig selbox" style="margin:6px 0 0">{bars_svg()}{handles}</div>'
    return f"""<div class="dp">{hdr()}{ftr(2)}
<h2 style="margin-top:0">3. Outlook for Q4</h2>
<p>We expect every region to grow again in Q4, with West and South ahead. The plan assumes no new headcount outside
platform, and the East partner reaching full pipeline by November.</p>
{chart}
<div class="cap c">Figure 1. Revenue by region, FY25 vs FY26 plan (₹ crore).</div>
<h2>4. Risks and next steps</h2>
<ol><li><b style="font-family:var(--font)">Multi-region hosting:</b> approve two platform hires by 31 October (owner: CTO).</li>
<li><b style="font-family:var(--font)">East channel:</b> weekly pipeline review with the partner until it reaches plan.</li>
<li><b style="font-family:var(--font)">Pricing:</b> extend usage-based pricing to the Business plan in January.</li></ol>
</div>"""


def page3():
    return f"""<div class="dp">{hdr()}{ftr(3)}
<h2 style="margin-top:0">5. Customer highlights</h2>
<div class="photo" style="height:230px;margin:6px 0 0"></div><div class="cap c">Figure 2. Customer workshop in Pune. Photo: Openverse, CC BY 2.0.</div>
<p>Three customers moved to annual plans after the workshop series. Their feedback shaped the Q4 onboarding work.</p>
<h3>5.1 Quotes</h3><blockquote>“Setup took an afternoon instead of a week.” — Operations lead, logistics customer</blockquote>
<p>Support tickets per account fell by 22% over the quarter.</p></div>"""


def page4():
    return f"""<div class="dp">{hdr()}{ftr(4)}
<h2 style="margin-top:0">Appendix A. Method</h2>
<p>Revenue excludes one-off services. Regions follow the sales territory of the account owner. Changes are
quarter on quarter unless stated.</p><h2>Appendix B. Glossary</h2>
<table class="dt"><tr><th>Term</th><th>Meaning</th></tr><tr><td>NRR</td><td>Net revenue retention</td></tr><tr><td>ARR</td><td>Annual recurring revenue</td></tr></table></div>"""


# ------------------------------------------------------------------ chrome
def doc_rail(active="docs"):
    items = [("home", "home", "Home"), ("all", "grid", "All presentations"), ("docs", "file-text", "Documents"), ("search", "search", "Search")]
    its = "".join(f'<div class="ri{" on" if k == active else ""}" title="{t}">{ic(i, "s")}</div>' for k, i, t in items)
    return f"""<nav class="doc-rail"><div class="ri">{ic("panel", "s")}</div><div class="ri new"><span>{ic("plus", "s")}</span></div>{its}
<span class="grow"></span><span class="avatar">PS</span></nav>"""


DOC_RECENTS = [("file-text", "Q3 Business Review", ""), ("slides", "Q3 Product Roadmap", "live"), ("file-text", "Vendor onboarding policy", ""),
               ("slides", "Board update · June", ""), ("file-text", "Meeting notes · 7 Oct", ""), ("file-text", "Pricing proposal (draft)", ""),
               ("slides", "Vendor risk review", ""), ("file-text", "Hiring plan H2", ""), ("slides", "Onboarding for new hires", "")]


def doc_sidebar(active="docs", active_item=None, new_menu=False):
    nav = [("home", "home", "Home", ""), ("all", "slides", "Presentations", "12"), ("docs", "file-text", "Documents", "8")]
    nav_html = "".join(f'<div class="it{" on" if k == active else ""}">{ic(i, "s")}{t}<span class="cnt">{c}</span></div>' for k, i, t, c in nav)
    nav_html += f'<div class="it">{ic("search", "s")}Search<span class="cnt"><span class="kbd">⌘K</span></span></div>'
    rec = ""
    for icon, title, kind in DOC_RECENTS:
        lead = '<span class="dot pulse" style="width:7px;height:7px"></span>' if kind == "live" else ""
        rec += f'<div class="r{" on" if title == active_item else ""}"><span class="subtle">{ic(icon, "xs")}</span><span class="tt">{title}</span>{lead}</div>'
    menu = ""
    if new_menu:
        menu = f"""<div class="mn" style="left:14px;top:92px;width:232px">
<div class="mi">{ic("slides", "s")}New presentation<span class="kb">⌘⇧P</span></div>
<div class="mi hl">{ic("file-text", "s")}New document<span class="kb">⌘⇧D</span></div>
<div style="height:1px;background:var(--border);margin:5px 2px"></div>
<div class="mi">{ic("copy", "s")}Document from a template…</div></div>"""
    return f"""<nav class="sb" aria-label="Sidebar">
  <div class="sb-head"><div class="logo"><span class="mark">{ic("sparkles", "s")}</span>AI Workspace</div><span class="btn ghost icon">{ic("panel", "s")}</span></div>
  <div class="sb-new"><span class="pl">{ic("plus", "s")}</span>New<span class="grow"></span><span class="subtle">{ic("chev-down", "s")}</span></div>
  <div style="margin-top:6px">{nav_html}</div>
  <div class="sb-label"><span>Recents</span></div>
  <div>{rec}</div>
  <div class="sb-foot"><div class="sb-user"><span class="avatar">PS</span><div class="grow" style="min-width:0"><div class="sm b truncate">Priya Sharma</div><div class="xs muted truncate">name@company</div></div><span class="subtle">{ic("updown", "s")}</span></div></div>
  {menu}
</nav>"""


def doc_topbar(save_html=None, right=""):
    save_html = save_html or f'<span class="save-state">{ic("cloud", "s")}Saved</span>'
    return f"""<header class="topbar">
  <span class="sm muted">Documents</span><span class="subtle">/</span>
  <div class="input" style="height:32px;width:230px;border-color:transparent;font-weight:600;font-size:14px;padding:0 6px">{DOC_TITLE}</div>
  {save_html}
  <span class="grow"></span>
  <span class="btn ghost icon">{ic("undo", "s")}</span><span class="btn ghost icon">{ic("redo", "s")}</span>
  {right}
  <span class="btn sm">{ic("settings", "xs")}Page setup</span>
  <span class="btn sm primary">{ic("download", "s")}Export PDF</span>
</header>"""


def toolbar(style="Heading 2", font="Geist", size="21", on=(), style_open=False):
    def b(key, icon, extra=""):
        return f'<span class="b{" on" if key in on else ""}{extra}">{ic(icon, "s")}</span>'
    return f"""<div class="tb">
  <span class="dd{" open" if style_open else ""}" style="width:132px">{style}{ic("chev-down", "xs")}</span>
  <span class="dd" style="width:118px;margin-left:6px"><span style="font-family:var(--font)">{font}</span>{ic("chev-down", "xs")}</span>
  <span class="dd" style="width:58px;margin-left:6px">{size}{ic("chev-down", "xs")}</span><span class="sep"></span>
  {b("bold", "bold")}{b("italic", "italic")}{b("underline", "underline")}{b("strike", "strike")}
  <span class="b sw" style="--swc:#c2410c">{ic("fcolor", "s")}</span><span class="b sw" style="--swc:#facc15">{ic("highlight", "s")}</span><span class="sep"></span>
  {b("left", "al-left")}{b("center", "al-center")}{b("right", "al-right")}{b("justify", "al-justify")}
  <span class="b" title="Line spacing">{ic("spacing", "s")}</span><span class="sep"></span>
  {b("ul", "ul")}{b("ol", "ol")}{b("checks", "checks")}{b("outdent", "outdent")}{b("indent", "indent")}<span class="sep"></span>
  {b("link", "link")}
  <span class="b w">{ic("image", "s")}Image</span><span class="b w">{ic("chart", "s")}Chart</span><span class="b w">{ic("table", "s")}Table</span>
  <span class="b" title="Page break (Ctrl+Enter)">{ic("pagebreak", "s")}</span>
  <span class="b">{ic("more", "s")}</span>
  <span class="grow"></span>
  <span class="b w" style="color:var(--muted-foreground)">{ic("search", "s")}Find</span>
</div>"""


def outline_pane(active="1. Executive summary"):
    items = [(DOC_TITLE, 0), ("1. Executive summary", 1), ("2. Revenue by region", 1), ("2.1 What changed since Q2", 2),
             ("3. Outlook for Q4", 1), ("4. Risks and next steps", 1), ("5. Customer highlights", 1), ("5.1 Quotes", 2),
             ("Appendix A. Method", 1), ("Appendix B. Glossary", 1)]
    rows = "".join(f'<div class="oi{" l2" if lvl == 2 else ""}{" on" if t == active else ""}"{" style=\"font-weight:600\"" if lvl == 0 and t != active else ""}>{t}</div>' for t, lvl in items)
    return f"""<aside class="outline"><div class="hd"><span>Outline</span><span class="btn ghost icon" style="width:24px;height:24px">{ic("chev-left", "xs")}</span></div>
{rows}
<span class="grow"></span>
<div style="border-top:1px solid var(--border);padding:12px 6px 0" class="xs muted">
<div class="row between"><span>Pages</span><b style="color:var(--foreground)">4</b></div>
<div class="row between" style="margin-top:4px"><span>Words</span><b style="color:var(--foreground)">1,284</b></div>
<div class="row between" style="margin-top:4px"><span>Reading time</span><b style="color:var(--foreground)">6 min</b></div>
<div class="row between" style="margin-top:4px"><span>Page</span><b style="color:var(--foreground)">A4 · Portrait</b></div></div>
</aside>"""


def statusbar(page=1, zoom="100%"):
    return f"""<div class="status"><span>Page {page} of 4</span><span>1,284 words</span><span>{ic("check", "xs")} Spelling: browser</span>
<span class="grow"></span><span>A4 · margins Normal</span>
<span class="row" style="gap:6px">{ic("zoom-out", "xs")}<span style="width:80px;height:4px;background:var(--muted);border-radius:2px;position:relative;display:inline-block"><i style="position:absolute;left:0;top:0;bottom:0;width:50%;background:var(--primary);border-radius:2px"></i></span>{ic("zoom-in", "xs")}<b style="color:var(--foreground);width:36px">{zoom}</b></span>
<span class="chip" style="height:22px">{ic("maximize", "xs")}Fit width</span></div>"""


def editor_frame(canvas, toolbar_html, outline=True, rpanel="", save_html=None, page=1, zoom="100%", overlay=""):
    body = f'{outline_pane() if outline else ""}<div class="canvas">{canvas}</div>{rpanel}'
    return f"""<div class="ed-shell">{doc_rail()}<div class="content">{doc_topbar(save_html)}{toolbar_html}
<div class="ed-body">{body}</div>{statusbar(page, zoom)}{overlay}</div></div>"""


# ------------------------------------------------------------------ P3-01 documents list
def thumb_page(kind):
    if kind == "review":
        return page1()
    if kind == "policy":
        return f"""<div class="dp"><div class="accent" style="background:#0d9488"></div><div class="dtitle">Vendor onboarding policy</div><div class="dsub">Procurement · version 3 · effective 1 November 2026</div>
<h2>1. Purpose</h2><p>This policy sets out how new vendors are assessed, approved and onboarded, and who is responsible at each step.</p>
<h2>2. Scope</h2><p>It applies to every vendor that processes customer data or receives more than ₹10 lakh a year.</p>
<table class="dt"><tr><th>Tier</th><th>Review</th><th>Approver</th></tr><tr><td>1</td><td>Full security review</td><td>CISO</td></tr><tr><td>2</td><td>Questionnaire</td><td>Procurement</td></tr></table></div>"""
    if kind == "notes":
        return """<div class="dp"><div class="dtitle" style="font-size:30px">Meeting notes · 7 Oct</div><div class="dsub">Weekly product sync · 9 attendees</div>
<h3>Decisions</h3><ul><li>Ship the onboarding checklist behind a flag on 14 Oct.</li><li>Move pricing page test to next sprint.</li></ul>
<h3>Action items</h3><ul><li>☐ Anil: share churn cohort by Friday</li><li>☐ Meera: draft FAQ for usage-based pricing</li><li>☑ Priya: book leadership review</li></ul>
<h3>Notes</h3><p>The team discussed the East partner ramp and agreed to review the pipeline weekly until it reaches plan.</p></div>"""
    if kind == "pricing":
        return f"""<div class="dp"><div class="accent" style="background:#c2410c"></div><div class="dtitle">Pricing proposal</div><div class="dsub">Draft for discussion · Growth team</div>
<h2>Summary</h2><p>Extend usage-based pricing from the Team plan to the Business plan in January, with a cap for predictability.</p>
<div class="fig">{bars_svg(compact=True)}</div><div class="cap c">Figure 1. Revenue impact by region (illustrative).</div></div>"""
    if kind == "hiring":
        return """<div class="dp"><div class="dtitle">Hiring plan H2</div><div class="dsub">People team · for budget approval</div>
<h2>Open roles</h2><table class="dt"><tr><th>Team</th><th>Role</th><th>Start</th></tr><tr><td>Platform</td><td>Senior engineer ×2</td><td>Nov</td></tr><tr><td>Sales</td><td>AE, East</td><td>Dec</td></tr><tr><td>Support</td><td>Lead</td><td>Jan</td></tr></table>
<h2>Budget</h2><p>The plan adds ₹2.1 crore of annual cost, 60% of it in platform engineering.</p></div>"""
    if kind == "brief":
        return """<div class="dp"><div class="dtitle">Customer workshop brief</div><div class="dsub">Pune · 21 November</div>
<div class="photo warm" style="height:260px;margin:6px 0 12px"></div><p>Half-day workshop for three logistics customers on the new onboarding flow.</p></div>"""
    if kind == "blank":
        return """<div class="dp"><div class="dtitle ph">Untitled document</div><p class="ph" style="margin-top:14px">Start writing, or paste from Word or Google Docs…</p></div>"""
    return """<div class="dp"><div class="dtitle">Security review 2026</div><div class="dsub">Annual review · InfoSec</div>
<h2>Findings</h2><ol><li>Rotate service keys every 90 days.</li><li>Enforce SSO for all admin users.</li></ol><div class="photo teal" style="height:200px"></div></div>"""


def dcard(kind, title, meta, chips, hover=False, menu=False, badge=""):
    chip_html = "".join(f'<span class="kind">{ic(i, "xs")}{t}</span>' for i, t in chips)
    ov = ""
    if hover:
        ov = f'<div class="ov"><span class="btn sm primary">Open</span><span class="btn sm">{ic("download", "xs")}PDF</span><span class="grow"></span><span class="btn sm icon" style="width:32px">{ic("more", "s")}</span></div>'
    m = ""
    if menu:
        m = f"""<div class="mn" style="right:10px;top:236px;width:200px">
<div class="mi">{ic("external", "s")}Open</div><div class="mi">{ic("pencil", "s")}Rename</div><div class="mi hl">{ic("copy", "s")}Duplicate</div>
<div class="mi">{ic("download", "s")}Download PDF</div><div style="height:1px;background:var(--border);margin:5px 2px"></div>
<div class="mi" style="color:var(--destructive)">{ic("trash", "s")}Delete…</div></div>"""
    b = f'<span class="badge {badge[0]}" style="position:absolute;right:10px;top:10px;box-shadow:0 2px 6px rgb(0 0 0/.12)">{badge[1]}</span>' if badge else ""
    return f"""<div class="dc{' hover' if hover else ''}"><div class="th">{thumb_page(kind)}</div>{b}{ov}
<div class="body"><div class="row between"><span class="b truncate" style="font-size:14.5px">{title}</span><span class="subtle">{ic("more", "s")}</span></div>
<div class="xs muted" style="margin-top:2px">{meta}</div><div class="row wrap" style="gap:6px;margin-top:8px">{chip_html}</div></div>{m}</div>"""


def documents_list():
    cards = "".join([
        dcard("review", "Q3 Business Review", "4 pages · 1,284 words · 5 min ago", [("user", "You"), ("chart", "1 chart")]),
        dcard("policy", "Vendor onboarding policy", "9 pages · 3,902 words · 2 hours ago", [("user", "Anil Rao"), ("table", "4 tables")]),
        dcard("notes", "Meeting notes · 7 Oct", "1 page · 214 words · yesterday", [("user", "You")], hover=True),
        dcard("pricing", "Pricing proposal (draft)", "3 pages · 960 words · 3 days ago", [("user", "You"), ("chart", "2 charts")]),
        dcard("hiring", "Hiring plan H2", "2 pages · 610 words · 5 days ago", [("user", "Meera Iyer")]),
        dcard("brief", "Customer workshop brief", "2 pages · 480 words · 9 Oct", [("user", "You"), ("image", "3 images")]),
        dcard("security", "Security review 2026", "6 pages · 2,210 words · 2 Oct", [("user", "You"), ("image", "1 image")]),
        dcard("blank", "Untitled document", "Empty · Created 1 Oct", [("user", "You")], badge=("neutral", "Empty")),
    ])
    main = f"""<div style="padding:24px 36px 0;width:100%">
  <div class="row between"><div><h1>Documents</h1><p class="sm muted" style="margin-top:2px">8 documents, saved to your account</p></div>
    <div class="row"><span class="btn">{ic("upload", "s")}Import .docx<span class="backlog" style="margin-left:4px">BACKLOG</span></span><span class="btn primary">{ic("plus", "s")}New document</span></div></div>
  <div class="row" style="margin-top:14px;gap:10px">
    <div class="input" style="height:34px;width:300px;font-size:13px">{ic("search", "s")}<span class="ph">Search titles and text</span><span class="grow"></span><span class="kbd">/</span></div>
    <span class="seg" style="height:34px"><span class="on">All 8</span><span>Owned by me 6</span><span>Shared<span class="backlog" style="margin-left:5px">LATER</span></span></span>
    <span class="select" style="height:34px"><span class="k">Contains</span>Any{ic("chev-down", "xs")}</span>
    <span class="grow"></span>
    <span class="select" style="height:34px"><span class="k">Sort</span>Last edited{ic("chev-down", "xs")}</span>
    <span class="seg" style="height:34px"><span class="on">{ic("grid", "s")}</span><span>{ic("rows", "s")}</span></span></div>
  <div class="dgrid" style="margin-top:16px">{cards}</div>
  <div class="row" style="justify-content:center;margin-top:12px"><span class="btn sm">Show more</span><span class="xs muted" style="margin-left:10px">12 per page · loaded from the server</span></div>
</div>"""
    card_menu = f"""<div class="mn" style="left:1192px;top:378px;width:200px">
<div class="mi">{ic("external", "s")}Open</div><div class="mi">{ic("pencil", "s")}Rename</div><div class="mi hl">{ic("copy", "s")}Duplicate</div>
<div class="mi">{ic("download", "s")}Download PDF</div><div style="height:1px;background:var(--border);margin:5px 2px"></div>
<div class="mi" style="color:var(--destructive)">{ic("trash", "s")}Delete…</div></div>"""
    shell = f'<div class="shell">{doc_sidebar("docs")}<div class="content" style="overflow:hidden">{main}</div></div>{card_menu}'
    notes = (ann(1, 230, 176) + ann(2, 230, 62) + ann(3, 230, 380) + ann(4, 1412, 38) + ann(5, 1006, 38) + ann(6, 580, 78)
             + ann(7, 892, 78) + ann(8, 272, 218) + ann(9, 548, 430) + ann(10, 1094, 152) + ann(11, 1172, 392) + ann(12, 666, 776))
    return P3_CSS + shell + notes


# ------------------------------------------------------------------ P3-02 editor: write and style
def editor_write():
    canvas = f"""<div style="position:absolute;left:0;right:0;top:22px;display:flex;justify-content:center">{page1(heading_cursor=True)}</div>
"""
    style_menu = f"""<div class="mn" style="left:153px;top:140px;width:300px">
<div class="mi"><span style="font:14px var(--serif)">Normal text</span><span class="kb">Ctrl+Alt+0</span></div>
<div class="mi"><span style="font:700 20px var(--font);letter-spacing:-.02em">Title</span><span class="kb"></span></div>
<div class="mi"><span style="font:14px var(--font);color:#6b7280">Subtitle</span></div>
<div class="mi on"><span style="font:700 17px var(--font)">Heading 1</span>{ic("check", "xs")}<span class="kb">Ctrl+Alt+1</span></div>
<div class="mi"><span style="font:700 15px var(--font)">Heading 2</span><span class="kb">Ctrl+Alt+2</span></div>
<div class="mi"><span style="font:600 14px var(--font)">Heading 3</span><span class="kb">Ctrl+Alt+3</span></div>
<div class="mi"><span style="font:italic 14px var(--serif);border-left:3px solid #4250d5;padding-left:8px">Quote</span></div>
<div style="height:1px;background:var(--border);margin:5px 2px"></div>
<div class="mi xs muted">Styles come from the document theme (Report). Change them once in Page setup → Theme.</div></div>"""
    html = editor_frame(canvas, toolbar(style="Heading 1", size="21", on=("bold", "left"), style_open=True), overlay=style_menu)
    notes = (ann(1, 48, 182) + ann(2, 484, 14) + ann(3, 1096, 14) + ann(4, 1296, 40) + ann(5, 1412, 44) + ann(6, 140, 112)
             + ann(7, 318, 86) + ann(8, 489, 86) + ann(9, 760, 86) + ann(10, 1075, 86) + ann(11, 270, 470) + ann(12, 1276, 132)
             + ann(13, 1190, 470) + ann(14, 1190, 720) + ann(15, 40, 862) + ann(16, 1150, 862))
    return P3_CSS + html + notes


# ------------------------------------------------------------------ P3-03 editor: charts
CHART_TYPES = [("Bar", True), ("Stacked bar", False), ("Line", False), ("Stacked line", False), ("Area", False), ("Stacked area", False),
               ("Pie", False), ("Funnel", False), ("Treemap", False), ("Sunburst", False), ("Sankey", False), ("Scatter", False)]


def chart_glyph(name):
    c = "#4250d5"
    g = {
        "Bar": f'<rect x="4" y="12" width="4" height="8" fill="{c}"/><rect x="10" y="6" width="4" height="14" fill="{c}"/><rect x="16" y="9" width="4" height="11" fill="{c}"/>',
        "Stacked bar": f'<rect x="4" y="10" width="4" height="10" fill="{c}"/><rect x="4" y="6" width="4" height="4" fill="#a5b0f0"/><rect x="10" y="8" width="4" height="12" fill="{c}"/><rect x="10" y="4" width="4" height="4" fill="#a5b0f0"/><rect x="16" y="12" width="4" height="8" fill="{c}"/>',
        "Line": f'<polyline points="3,17 9,11 14,14 21,5" fill="none" stroke="{c}" stroke-width="2"/>',
        "Stacked line": f'<polyline points="3,18 9,14 14,15 21,9" fill="none" stroke="{c}" stroke-width="2"/><polyline points="3,12 9,8 14,9 21,4" fill="none" stroke="#a5b0f0" stroke-width="2"/>',
        "Area": f'<path d="M3 20V15l6-5 5 3 7-8v15z" fill="{c}" opacity=".8"/>',
        "Stacked area": f'<path d="M3 20v-4l6-3 5 2 7-5v10z" fill="{c}"/><path d="M3 16v-4l6-4 5 2 7-6v6l-7 5-5-2-6 3z" fill="#a5b0f0"/>',
        "Pie": f'<circle cx="12" cy="12" r="8" fill="#a5b0f0"/><path d="M12 12V4a8 8 0 0 1 7.6 10.5z" fill="{c}"/>',
        "Funnel": f'<path d="M3 4h18l-3 5H6zM7 10h10l-2 5H9zM10 16h4l-1 4h-2z" fill="{c}"/>',
        "Treemap": f'<rect x="3" y="4" width="10" height="16" fill="{c}"/><rect x="14" y="4" width="7" height="8" fill="#a5b0f0"/><rect x="14" y="13" width="7" height="7" fill="#6b78e6"/>',
        "Sunburst": f'<circle cx="12" cy="12" r="9" fill="#a5b0f0"/><circle cx="12" cy="12" r="5" fill="{c}"/><circle cx="12" cy="12" r="2" fill="#fff"/>',
        "Sankey": f'<path d="M3 6c8 0 10 8 18 8M3 14c8 0 10-6 18-6" stroke="{c}" stroke-width="3" fill="none" opacity=".7"/>',
        "Scatter": f'<circle cx="6" cy="16" r="1.8" fill="{c}"/><circle cx="10" cy="11" r="1.8" fill="{c}"/><circle cx="15" cy="13" r="1.8" fill="{c}"/><circle cx="18" cy="6" r="1.8" fill="{c}"/>',
    }[name]
    return f'<svg viewBox="0 0 24 24" width="26" height="26">{g}</svg>'


def chart_panel():
    tiles = "".join(f'<div class="tile{" on" if on else ""}" style="padding:6px 2px;gap:3px;font-size:10.5px">{chart_glyph(n)}<span>{n}</span></div>' for n, on in CHART_TYPES)
    rows = [("North", "42", "51"), ("South", "55", "63"), ("East", "31", "36"), ("West", "48", "59")]
    grid = "".join(f'<tr><td style="padding:5px 8px;border:1px solid var(--border)">{a}</td><td style="padding:5px 8px;border:1px solid var(--border);text-align:right">{b}</td><td style="padding:5px 8px;border:1px solid var(--border);text-align:right{";outline:2px solid var(--primary);outline-offset:-2px" if a == "West" else ""}">{c}</td></tr>' for a, b, c in rows)
    return f"""<aside class="rpanel"><div class="ph">{ic("chart", "s")}Chart<span class="grow"></span><span class="btn ghost icon">{ic("x", "s")}</span></div>
<div class="pb">
 <div><div class="sec"><span>Type</span><span class="xs subtle">The 12 from slides</span></div><div class="tiles" style="grid-template-columns:repeat(6,1fr);gap:6px">{tiles}</div></div>
 <div><div class="sec"><span>Title</span><span class="row xs" style="gap:6px;font-weight:500">Show<span class="toggle off"></span></span></div><div class="input" style="height:34px;font-size:13px">Revenue by region (₹ crore)</div></div>
 <div><div class="sec"><span>Data</span><span class="xs" style="color:var(--primary);font-weight:600">Paste from a spreadsheet</span></div>
  <table style="width:100%;border-collapse:collapse;font-size:12.5px"><tr style="background:#fafafa"><th style="text-align:left;padding:5px 8px;border:1px solid var(--border);font-weight:600">Category</th><th style="text-align:right;padding:5px 8px;border:1px solid var(--border);font-weight:600"><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:#a5b0f0;margin-right:5px"></span>FY25</th><th style="text-align:right;padding:5px 8px;border:1px solid var(--border);font-weight:600"><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:#4250d5;margin-right:5px"></span>FY26</th></tr>{grid}</table>
  <div class="row" style="gap:6px;margin-top:8px"><span class="btn xs">{ic("plus", "xs")}Category</span><span class="btn xs">{ic("plus", "xs")}Series</span><span class="grow"></span><span class="xs muted">4 of 12 · 2 of 4</span></div></div>
 <div><div class="sec"><span>Colours</span><span class="xs subtle">From theme: Report</span></div><div class="row" style="gap:6px">{"".join(f'<span style="width:22px;height:22px;border-radius:6px;background:{c}"></span>' for c in ("#4250d5", "#a5b0f0", "#0891b2", "#f59e0b", "#db2777", "#16a34a"))}</div></div>
 <div class="row" style="gap:14px"><div class="grow"><div class="sec"><span>Width</span></div><span class="seg" style="width:100%"><span>50%</span><span>75%</span><span class="on">100%</span></span></div>
  <div><div class="sec"><span>Legend</span></div><span class="select" style="width:100px">Top{ic("chev-down", "xs")}</span></div></div>
 <div class="notice info" style="font-size:12px">{ic("info", "s")}Same rules as slide charts: each series needs one value per category; pie, funnel and treemap take one series.</div>
</div></aside>"""


def editor_chart():
    # Scrolled so the end of page 1, the page gap and the top of page 2 are visible.
    canvas = f"""<div style="position:absolute;left:0;right:0;top:-880px;display:flex;flex-direction:column;align-items:center;gap:26px">{page1_bottom()}{page2(chart_selected=True)}</div>
<div class="pagegap" style="top:250px">Page 2</div>
<div class="ftb" style="left:250px;top:334px">
 <span class="b on">{ic("pencil", "s")}Edit data</span><span class="sep"></span><span class="b">{ic("chart", "s")}Bar{ic("chev-down", "xs")}</span>
 <span class="b">Width 100%{ic("chev-down", "xs")}</span><span class="b">{ic("al-left", "s")}</span><span class="b on">{ic("al-center", "s")}</span><span class="b">{ic("al-right", "s")}</span>
 <span class="sep"></span><span class="b on">{ic("caption", "s")}Caption</span><span class="b">{ic("copy", "s")}</span><span class="b" style="color:var(--destructive)">{ic("trash", "s")}</span></div>"""
    insert_menu = ""
    html = editor_frame(canvas, toolbar(style="Normal text", font="Geist", size="14.5"), outline=False, rpanel=chart_panel(), page=2) + insert_menu
    html = html.replace('<span class="b w">' + ic("chart", "s") + "Chart</span>", '<span class="b w on">' + ic("chart", "s") + "Chart</span>", 1)
    notes = (ann(1, 72, 112) + ann(2, 1074, 86) + ann(3, 216, 330) + ann(4, 1050, 430) + ann(5, 1414, 160) + ann(6, 1414, 336)
             + ann(7, 1414, 540) + ann(8, 1414, 640) + ann(9, 890, 278) + ann(10, 846, 438) + ann(11, 1414, 740) + ann(12, 590, 706))
    return P3_CSS + html + notes


# ------------------------------------------------------------------ P3-04 insert image
def insert_image():
    canvas = f"""<div style="position:absolute;left:0;right:0;top:-520px;display:flex;flex-direction:column;align-items:center;gap:26px">{page2()}{page3()}</div>"""
    base = editor_frame(canvas, toolbar(style="Normal text", size="14.5"), outline=True, page=3)
    base = base.replace('<span class="b w">' + ic("image", "s") + "Image</span>", '<span class="b w on">' + ic("image", "s") + "Image</span>", 1)
    photos = [("", True, "Team workshop"), ("warm", False, "Whiteboard session"), ("teal", False, "Office in Pune"), ("", False, "Planning wall"),
              ("warm", False, "Design sprint"), ("teal", False, "Customer visit"), ("", False, "Meeting room"), ("warm", False, "Workshop notes")]
    res = "".join(f'<div class="r{" on" if on else ""}"><div class="photo {cls}" style="position:absolute;inset:0"></div>'
                  f'{"<span class=ck>" + ic("check", "xs") + "</span>" if on else ""}'
                  f'<span style="position:absolute;left:8px;bottom:6px;font-size:11px;color:#fff;z-index:2">{t}</span></div>' for cls, on, t in photos)
    dialog = f"""<div class="scrim3"></div>
<div class="dlg" style="left:230px;top:90px;width:980px;height:720px">
 <div class="dh">{ic("image", "s")}<b style="font-size:16px">Insert image</b><span class="grow"></span><span class="btn ghost icon">{ic("x", "s")}</span></div>
 <div class="ptab"><span>{ic("upload", "s")}Upload</span><span class="on">{ic("search", "s")}Search photos</span><span>{ic("clipboard", "s")}Paste or drop</span></div>
 <div style="display:flex;flex:1;min-height:0">
  <div style="flex:1;padding:16px 20px;display:flex;flex-direction:column;gap:12px;border-right:1px solid var(--border)">
   <div class="row"><div class="input focus grow" style="height:36px">{ic("search", "s")}team workshop<span class="grow"></span><span class="xs muted">Openverse · free to use</span></div><span class="btn">Search</span></div>
   <div class="imgres">{res}</div>
   <div class="row xs muted" style="gap:6px">{ic("info", "xs")}Only photos whose licence allows reuse are shown; the credit goes in the caption. Uploads: PNG, JPEG, WebP or GIF, up to 5 MB.</div>
   <div class="row" style="justify-content:center"><span class="btn sm">More results</span></div>
  </div>
  <div style="width:330px;padding:16px 20px;display:flex;flex-direction:column;gap:14px">
   <div style="height:170px;border-radius:10px;position:relative;overflow:hidden"><div class="photo" style="position:absolute;inset:0;border-radius:10px"></div></div>
   <div class="xs muted">"Team workshop" by R. Menon · <span style="color:var(--primary)">CC BY 2.0</span> · 2400 × 1600</div>
   <div><label class="lbl">Alt text <span class="muted" style="font-weight:400">(read by screen readers)</span></label><div class="input" style="font-size:13px">Eight people around a whiteboard in a workshop</div></div>
   <div class="row between"><span class="sm m">Caption with credit</span><span class="toggle"></span></div>
   <div><label class="lbl">Width</label><span class="seg" style="width:100%"><span>25%</span><span>50%</span><span class="on">75%</span><span>100%</span></span></div>
   <div><label class="lbl">Position</label><span class="seg"><span>{ic("al-left", "s")}</span><span class="on">{ic("al-center", "s")}</span><span>{ic("al-right", "s")}</span></span>
    <span class="xs muted" style="margin-left:8px">Text wrap <span class="backlog">BACKLOG</span></span></div>
  </div>
 </div>
 <div class="df"><span class="xs muted row" style="gap:6px">{ic("lock", "xs")}The image is copied to your account, so the document opens and prints the same on any device.</span><span class="grow"></span><span class="btn">Cancel</span><span class="btn primary">Insert image</span></div>
</div>"""
    notes = (ann(1, 1002, 86) + ann(2, 316, 142) + ann(3, 470, 142) + ann(4, 604, 142) + ann(5, 1196, 230) + ann(6, 224, 300)
             + ann(7, 1196, 418) + ann(8, 1196, 472) + ann(9, 1196, 540) + ann(10, 1196, 640) + ann(11, 220, 766))
    return P3_CSS + base + dialog + notes


# ------------------------------------------------------------------ P3-05 tables and page setup
def page_setup_panel():
    def orient(label, w, h, on):
        return f'<div class="tile{" on" if on else ""}" style="flex:1"><div class="mini" style="width:{w}px;height:{h}px"><i class="h"></i><i></i><i style="width:80%"></i></div>{label}</div>'

    def margin(label, sub, pad, on):
        return f'<div class="tile{" on" if on else ""}" style="padding:8px 4px"><div class="mini" style="width:34px;height:46px;padding:{pad}px"><i class="h"></i><i></i><i></i></div><span>{label}</span><span class="xs" style="font-weight:400;color:var(--muted-foreground)">{sub}</span></div>'
    themes = [("Report", "#4250d5", "Geist / Serif", True), ("Paper", "#111827", "Geist", False), ("Editorial", "#9f1239", "Serif", False), ("Sunset", "#c2410c", "Geist", False)]
    th = "".join(f'<div class="tile{" on" if on else ""}" style="align-items:flex-start;padding:8px 10px"><span class="row" style="gap:6px"><span style="width:12px;height:12px;border-radius:3px;background:{c}"></span><b style="font-size:12.5px">{n}</b></span><span class="xs" style="font-weight:400;color:var(--muted-foreground)">{f}</span></div>' for n, c, f, on in themes)
    return f"""<aside class="rpanel"><div class="ph">{ic("settings", "s")}Page setup<span class="grow"></span><span class="btn ghost icon">{ic("x", "s")}</span></div>
<div class="pb" style="gap:13px">
 <div><div class="sec"><span>Paper size</span></div><span class="seg" style="width:100%"><span class="on">A4 · 210 × 297 mm</span><span>Letter · 8.5 × 11 in</span></span></div>
 <div><div class="sec"><span>Orientation</span></div><div class="row" style="gap:8px">{orient("Portrait", 30, 40, True)}{orient("Landscape", 44, 30, False)}</div></div>
 <div><div class="sec"><span>Margins</span></div><div class="tiles" style="grid-template-columns:repeat(3,1fr);gap:8px">{margin("Normal", "2.54 cm", 7, True)}{margin("Narrow", "1.27 cm", 3, False)}{margin("Wide", "5.08 cm", 11, False)}</div></div>
 <div><div class="sec"><span>Header</span><span class="row xs" style="gap:6px;font-weight:500">Not on first page<span class="toggle"></span></span></div>
  <div class="row" style="gap:6px"><div class="input grow" style="height:32px;font-size:12.5px">Q3 Business Review</div><div class="input grow" style="height:32px;font-size:12.5px">Q3 2026</div></div></div>
 <div><div class="sec"><span>Footer</span></div><div class="row" style="gap:6px"><div class="input grow" style="height:32px;font-size:12.5px">Confidential</div><span class="select" style="height:32px;width:150px">{ic("hash", "xs")}Page 1 of 4{ic("chev-down", "xs")}</span></div></div>
 <div><div class="sec"><span>Theme</span><span class="xs subtle">fonts, heading colour, chart colours</span></div><div class="tiles" style="grid-template-columns:repeat(2,1fr);gap:8px">{th}</div></div>
 <div class="notice info" style="font-size:12px">{ic("info", "s")}The editor and the PDF use the same page size, margins and styles, so what you see is what prints.</div>
</div></aside>"""


def page_tables():
    # Page 1 scrolled so section 2 with its table is in view; a cell range is selected.
    pg = page1().replace(region_table(), region_table(selected=True))
    canvas = f"""<div style="position:absolute;left:0;right:0;top:-430px;display:flex;flex-direction:column;align-items:center;gap:26px">{pg}{page2()}</div>
<div class="ftb" style="left:118px;top:126px">
 <span class="b">{ic("plus", "xs")}Row above</span><span class="b">{ic("plus", "xs")}Row below</span><span class="b">{ic("plus", "xs")}Column left</span><span class="b">{ic("plus", "xs")}Column right</span>
 <span class="sep"></span><span class="b on">Merge cells</span><span class="b">Split</span><span class="sep"></span><span class="b on">{ic("check", "xs")}Header row</span>
 <span class="b">{ic("palette", "s")}</span><span class="b" style="color:var(--destructive)">{ic("trash", "s")}</span></div>"""
    html = editor_frame(canvas, toolbar(style="Normal text", size="13", on=("right",)), outline=False, rpanel=page_setup_panel(), page=1)
    html = html.replace('<span class="b w">' + ic("table", "s") + "Table</span>", '<span class="b w on">' + ic("table", "s") + "Table</span>", 1)
    # column resize affordance
    html += '<div style="position:absolute;left:627px;top:272px;width:3px;height:172px;background:var(--primary);z-index:7;border-radius:2px"></div><div class="tip" style="left:560px;top:452px;z-index:9">Drag to resize column</div>'
    notes = (ann(1, 96, 214) + ann(2, 590, 470) + ann(3, 920, 230) + ann(4, 1296, 40) + ann(5, 1414, 188) + ann(6, 1414, 276)
             + ann(7, 1414, 392) + ann(8, 1414, 488) + ann(9, 1414, 560) + ann(10, 1414, 680) + ann(11, 1144, 86))
    return P3_CSS + html + notes


# ------------------------------------------------------------------ P3-06 export PDF
def export_pdf():
    canvas = f"""<div style="position:absolute;left:0;right:0;top:22px;display:flex;justify-content:center">{page1()}</div>"""
    base = editor_frame(canvas, toolbar(style="Normal text", size="14.5"), outline=True)
    pages = [page1(), page2(), page3(), page4()]
    prev = "".join(f'<div style="display:flex;flex-direction:column;align-items:center;gap:6px"><div style="zoom:.225;{"outline:6px solid var(--primary);outline-offset:10px" if i == 0 else ""}">{p.replace("<span class=\"cursor\"></span>", "")}</div><span class="xs muted">{i + 1}</span></div>' for i, p in enumerate(pages))
    dialog = f"""<div class="scrim3"></div>
<div class="dlg" style="left:150px;top:70px;width:1140px;height:770px">
 <div class="dh">{ic("file-text", "s")}<b style="font-size:16px">Export PDF</b><span class="badge ok">{ic("check", "xs")}Preview is the exact PDF · 4 pages · 412 KB</span><span class="grow"></span><span class="btn ghost icon">{ic("x", "s")}</span></div>
 <div style="display:flex;flex:1;min-height:0">
  <div style="width:800px;flex:none;background:#ebebf0;padding:24px 24px;display:flex;flex-direction:column;gap:16px">
   <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:14px;justify-items:center">{prev}</div>
   <div class="notice info">{ic("info", "s")}Rendered on the server with the same page size, fonts and styles as the editor. Text stays selectable and searchable, charts stay sharp (vector) and links stay clickable.</div>
   <div class="card" style="padding:12px 14px;display:grid;grid-template-columns:1fr 1fr;gap:8px 24px;font-size:12.5px">
    <div class="row between"><span class="muted">Fonts embedded</span><b>Geist · Noto Serif · Noto Devanagari</b></div>
    <div class="row between"><span class="muted">Bookmarks</span><b>10, from headings</b></div>
    <div class="row between"><span class="muted">Images</span><b>1, from your account</b></div>
    <div class="row between"><span class="muted">Charts · tables</span><b>1 vector · 2</b></div>
    <div class="row between"><span class="muted">Document version</span><b>v37 · saved 14:02</b></div>
    <div class="row between"><span class="muted">Title / author (metadata)</span><b>set</b></div></div></div>
  <div style="width:340px;flex:none;padding:18px 20px;display:flex;flex-direction:column;gap:15px;border-left:1px solid var(--border)">
   <div><label class="lbl">File name</label><div class="input" style="font-size:13px">q3-business-review.pdf</div></div>
   <div><label class="lbl">Pages</label><div class="col" style="gap:8px;font-size:13px"><span class="row"><span class="radio on"></span>All pages (4)</span><span class="row"><span class="radio"></span>Current page (1)</span><span class="row"><span class="radio"></span>Range<span class="input" style="height:28px;width:90px;margin-left:6px;font-size:12px"><span class="ph">e.g. 1–3</span></span></span></div></div>
   <div><label class="lbl">Include</label><div class="col" style="gap:8px;font-size:13px"><span class="row"><span class="check on">{ic("check", "xs")}</span>Header and footer</span><span class="row"><span class="check on">{ic("check", "xs")}</span>Page numbers</span><span class="row"><span class="check on">{ic("check", "xs")}</span>Bookmarks from headings</span><span class="row"><span class="check">{ic("check", "xs")}</span>Table of contents page<span class="backlog" style="margin-left:6px">LATER</span></span></div></div>
   <div><label class="lbl">Paper</label><div class="xs muted">A4 · Portrait · margins Normal <span style="color:var(--primary);font-weight:600;margin-left:4px">Change in Page setup</span></div></div>
   <span class="grow"></span>
   <div class="col" style="gap:6px"><div class="row between xs"><span class="m">Ready</span><span class="muted">Made in 2.1 s</span></div><div class="progress3"><i style="width:100%"></i></div></div>
  </div>
 </div>
 <div class="df"><span class="btn">{ic("printer", "s")}Print…</span><span class="xs muted">Uses your browser's print dialog, if you prefer it</span><span class="grow"></span><span class="btn">Cancel</span><span class="btn primary">{ic("download", "s")}Download PDF</span></div>
</div>"""
    notes = (ann(1, 1384, 30) + ann(2, 606, 86) + ann(3, 164, 146) + ann(4, 930, 478) + ann(5, 1270, 150) + ann(6, 1270, 232)
             + ann(7, 1270, 352) + ann(8, 930, 560) + ann(9, 1270, 540) + ann(10, 130, 794) + ann(11, 1276, 716) + ann(12, 1270, 794))
    return P3_CSS + base + dialog + notes


# ------------------------------------------------------------------ P3-07 states board
def states_board():
    def cell(n, cap, inner, backlog=False):
        b = '<span class="backlog" style="margin-left:auto">STRETCH</span>' if backlog else ""
        return f'<div class="board-cell"><div class="cap"><span class="ann">{n}</span>{cap}{b}</div><div class="cellcard">{inner}</div></div>'

    new_menu = f"""<div class="row" style="gap:10px;align-items:flex-start">
<div style="width:210px;border:1px solid var(--border);border-radius:10px;padding:8px;background:#f9f9fa">
<div class="sb-new" style="margin:0;padding:6px"><span class="pl">{ic("plus", "s")}</span>New<span class="grow"></span>{ic("chev-down", "s")}</div>
<div class="mn" style="position:static;margin-top:6px;box-shadow:0 8px 20px -8px rgb(0 0 0/.25)">
<div class="mi">{ic("slides", "s")}New presentation</div><div class="mi hl">{ic("file-text", "s")}New document</div>
<div style="height:1px;background:var(--border);margin:5px 2px"></div><div class="mi">{ic("copy", "s")}From a template…</div></div></div>
<div class="xs muted" style="flex:1;line-height:1.55">The sidebar's <b>New</b> button becomes a menu. <b>New document</b> creates a blank A4 document and opens it with the cursor in the title. Keyboard: ⌘⇧D.</div></div>"""

    tpl = [("Blank", [("h", 60)], True), ("Report", [("h", 70), ("", 100), ("", 90), ("h", 50), ("", 100)], False),
           ("Memo", [("h", 40), ("", 60), ("", 100), ("", 95)], False), ("Meeting notes", [("h", 55), ("", 40), ("", 80), ("", 70)], False),
           ("Proposal", [("h", 65), ("", 100), ("h", 45), ("", 90)], False), ("Policy", [("h", 50), ("", 100), ("", 100), ("", 80)], False)]
    tiles = "".join(f'<div class="tile{" on" if on else ""}"><div class="mini" style="width:62px;height:82px">{"".join(f"<i class={chr(34)}{c}{chr(34)} style={chr(34)}width:{w}%{chr(34)}></i>" for c, w in lines)}</div>{n}</div>' for n, lines, on in tpl)
    templates = f'<div class="b sm" style="margin-bottom:10px">Start a document</div><div class="tiles" style="grid-template-columns:repeat(3,1fr)">{tiles}</div>'

    empty = f"""<div class="col" style="align-items:center;text-align:center;padding:22px 10px 6px;gap:10px">
<span style="width:52px;height:52px;border-radius:14px;background:var(--primary-soft);color:var(--primary);display:flex;align-items:center;justify-content:center">{ic("file-text", "l")}</span>
<b>No documents yet</b><span class="sm muted" style="max-width:300px">Write reports, memos and notes with images and charts, and export them as PDF.</span>
<span class="btn primary sm">{ic("plus", "s")}New document</span></div>"""

    saves = f"""<div class="col" style="gap:10px">
<div class="row" style="gap:8px"><span class="savepill">{ic("loader", "xs")}Saving…</span><span class="savepill">{ic("cloud", "xs")}Saved</span><span class="savepill" style="color:var(--warning-foreground);background:var(--warning)">{ic("cloud-off", "xs")}Offline · changes kept</span></div>
<div class="notice warn" style="font-size:12.5px">{ic("alert", "s")}<div><b>This document was changed in another tab.</b> Your latest edits aren't saved yet.<div class="row" style="gap:6px;margin-top:8px"><span class="btn xs">Load the saved copy</span><span class="btn xs primary">Keep mine</span></div></div></div>
<span class="xs muted">Same save indicator and conflict choice as presentations (Phase 1 sync engine, shared).</span></div>"""

    paste = f"""<div class="col" style="gap:10px"><div class="dp" style="all:unset;display:block;font:13px/1.55 var(--serif);color:#1f2937;border:1px solid var(--border);border-radius:8px;padding:10px 12px">
<b style="font-family:var(--font)">Q3 targets</b><br>Pasted paragraph keeps <b>bold</b>, <i>italic</i>, lists, links and tables…</div>
<div class="notice info" style="font-size:12.5px">{ic("clipboard", "s")}<div><b>Pasted from Word.</b> 2 things weren't kept: a text box and a footnote. Pasted images are being uploaded (1 of 2).<div class="row" style="gap:6px;margin-top:6px"><span class="btn xs">Undo paste</span><span class="btn xs">Paste as plain text</span></div></div></div></div>"""

    uploads = f"""<div class="col" style="gap:10px">
<div style="border:1.5px dashed var(--primary-line);background:var(--primary-soft);border-radius:10px;height:70px;display:flex;align-items:center;justify-content:center;gap:8px;color:var(--primary);font-size:13px;font-weight:600">{ic("upload", "s")}Drop to insert at the cursor</div>
<div class="row" style="gap:10px"><div style="width:96px;height:60px;border-radius:6px;background:#eef0fb;display:flex;align-items:center;justify-content:center" class="xs muted">{ic("loader", "xs")} 64%</div><span class="sm muted">Uploading chart-export.png… the image shows at once; the document saves when the upload finishes.</span></div>
<div class="error-text" style="margin:0">{ic("alert", "xs")}photo.heic can't be used. Use PNG, JPEG, WebP or GIF.</div>
<div class="error-text" style="margin:0">{ic("alert", "xs")}scan.png is 12.4 MB. Images can be up to 5 MB.</div></div>"""

    pdf = f"""<div class="col" style="gap:12px">
<div><div class="row between sm"><b>Preparing PDF…</b><span class="muted">page 7 of 12</span></div><div class="progress3" style="margin-top:6px"><i style="width:58%"></i></div><div class="xs muted" style="margin-top:6px">You can keep editing. The PDF is made from the version saved when you pressed Export.</div></div>
<div class="notice warn" style="font-size:12.5px">{ic("clock", "s")}Busy: 2 PDFs are being made. Yours starts in a moment.</div>
<div class="notice err" style="font-size:12.5px">{ic("alert", "s")}<div>The PDF couldn't be made (timed out after 30 s).<div class="row" style="gap:6px;margin-top:6px"><span class="btn xs">Try again</span><span class="btn xs">{ic("printer", "xs")}Print instead</span></div></div></div></div>"""

    keys = [("Bold · italic · underline", "Ctrl B · I · U"), ("Heading 1 · 2 · 3", "Ctrl Alt 1 · 2 · 3"), ("Bulleted · numbered list", "Ctrl ⇧ 8 · 7"),
            ("Link", "Ctrl K"), ("Page break", "Ctrl Enter"), ("Find", "Ctrl F"), ("Toolbar (then arrow keys)", "Alt F10"), ("All shortcuts", "Ctrl /")]
    kb = "".join(f'<div class="kbdrow"><span>{a}</span><span class="kbd" style="font-size:11.5px;padding:1px 6px">{b}</span></div>' for a, b in keys)

    mobile = f"""<div class="row" style="gap:14px;align-items:flex-start">
<div style="width:150px;height:240px;border:6px solid #1f1f23;border-radius:22px;overflow:hidden;background:#ebebf0;flex:none;position:relative">
<div style="height:26px;background:#fff;border-bottom:1px solid var(--border);display:flex;align-items:center;padding:0 8px;font-size:9px;font-weight:600">{ic("chev-left", "xs")}Q3 Business Review</div>
<div style="display:flex;justify-content:center;padding-top:8px"><div style="zoom:.16">{page1().replace('<span class="cursor"></span>', '')}</div></div>
<div style="position:absolute;left:8px;right:8px;bottom:8px;height:24px;border-radius:6px;background:var(--primary);color:#fff;font-size:9px;font-weight:600;display:flex;align-items:center;justify-content:center;gap:4px">{ic("download", "xs")}Download PDF</div></div>
<div class="xs muted" style="line-height:1.6">Under 768 px wide, documents open <b>read-only</b> with a fit-to-width page and <b>Download PDF</b>. A note says editing works on a larger screen. Mobile editing is backlog.</div></div>"""

    bubble = f"""<div class="dp" style="all:unset;display:block;font:14px/1.6 var(--serif);color:#1f2937;padding-top:50px;position:relative">
<div class="ftb" style="position:absolute;left:0;top:0">
  <span class="b on">{ic("bold", "s")}</span><span class="b">{ic("italic", "s")}</span><span class="b">{ic("underline", "s")}</span><span class="b">{ic("link", "s")}</span>
  <span class="b">{ic("highlight", "s")}</span><span class="sep"></span><span class="b">{ic("message", "s")}<span class="backlog">LATER</span></span><span class="b" style="color:var(--primary)">{ic("sparkles", "s")}Ask AI<span class="backlog">LATER</span></span></div>
<span style="background:rgb(66 80 213 / .2)"><b>Revenue grew 12% quarter on quarter</b></span> to ₹53.3 crore, led by the West region.</div>
<div class="xs muted" style="margin-top:12px">Appears above a text selection (not over it). Same commands as the toolbar, so it is optional for keyboard users. Comments and AI rewrite are reserved slots, not built in Phase 3.</div>"""

    link = f"""<div class="col" style="gap:10px"><div class="card" style="padding:10px;box-shadow:0 8px 20px -8px rgb(0 0 0/.25)">
<div class="row" style="gap:6px"><div class="input err grow" style="height:32px;font-size:12.5px">javascript:alert(1)</div><span class="btn sm primary" style="opacity:.45">Apply</span></div>
<div class="error-text">{ic("alert", "xs")}Links must start with https://, http:// or mailto:</div></div>
<div class="card" style="padding:10px"><div class="row" style="gap:8px;font-size:12.5px">{ic("link", "xs")}<span class="truncate grow" style="color:var(--primary)">https://openverse.org/…</span><span class="btn xs">Edit</span><span class="btn xs">Open</span><span class="btn xs">Remove</span></div></div>
<span class="xs muted">The same rule is enforced by the server's document schema, so a pasted or hand-crafted link can't carry script.</span></div>"""

    limits = f"""<div class="col" style="gap:10px">
<div class="kbdrow"><span>Document size</span><b>≤ 2 MB of content JSON (~300 pages of text)</b></div>
<div class="kbdrow"><span>Images</span><b>≤ 5 MB each · ≤ 200 per document</b></div>
<div class="kbdrow"><span>Charts</span><b>≤ 50 · 12 categories × 4 series each</b></div>
<div class="kbdrow"><span>Tables</span><b>≤ 20 columns · 500 rows</b></div>
<div class="kbdrow"><span>PDF</span><b>≤ 300 pages · 30 s</b></div>
<div class="notice warn" style="font-size:12.5px">{ic("alert", "s")}This document is near its size limit (1.8 of 2 MB). Split it, or move large tables to an appendix document.</div></div>"""

    grid = "".join([
        cell(1, "New document", new_menu), cell(2, "Templates", templates, backlog=True), cell(3, "Documents: empty state", empty),
        cell(4, "Saving and conflicts", saves), cell(5, "Paste from Word / Google Docs", paste), cell(6, "Images: drop, upload, errors", uploads),
        cell(7, "PDF export: progress, queue, failure", pdf), cell(8, "Keyboard", f'<div>{kb}</div>'), cell(9, "Small screens", mobile),
        cell(10, "Selection toolbar", bubble), cell(11, "Links: edit and validation", link), cell(12, "Limits (proposed)", limits),
    ])
    return P3_CSS + f"""<div class="board"><h1>P3-07 · Documents: states</h1><p class="sub">New, empty, saving, paste, uploads, PDF export, keyboard, small screens, selection toolbar, links and limits. Orange numbers match the notes in phase-3/design-mocks.md.</p>
<div class="board-grid">{grid}</div></div>"""


# ------------------------------------------------------------------ P3-00a architecture
def architecture():
    body = f"""<div class="dg"><h1>Phase 3 · Documents architecture</h1>
<p class="lead">Documents are a second kind of content next to decks. They reuse the app's shell, auth, sync engine, themes, chart and image components. New: the editor engine, the asset store and a server-side PDF renderer. Solid blue = new, dashed blue = changed, grey = unchanged.</p>
<div class="lane" style="left:30px;top:120px;width:350px;height:680px"><span class="lt">Browser</span></div>
<div class="lane" style="left:410px;top:120px;width:660px;height:680px"><span class="lt">Next.js server · route handlers</span></div>
<div class="lane" style="left:1100px;top:120px;width:310px;height:680px"><span class="lt">Storage & rendering</span></div>
{nb(50, 170, 310, 90, "Documents list  /documents", "Metadata only, paged from the server. Thumbnails drawn by the static renderer.", "new", "P3-M2")}
{nb(50, 280, 310, 110, "Editor  /documents/:id", "TipTap (ProseMirror). The extension list <i>is</i> the schema: nothing else can be typed or pasted. Undo per session.", "new", "P3-M3")}
{nb(50, 410, 310, 100, "Node views: Image · Chart", "Reuse design-system/charts (12 types) and the slide chart & image editors, made deck-agnostic.", "new", "P3-M4 · M5")}
{nb(50, 530, 310, 96, "Sync engine", "Extracted from deck-sync: debounced whole-document saves, optimistic version, conflict choice.", "chg", "P3-M1")}
{nb(50, 646, 310, 96, "Shell: sidebar, New menu, recents", "Documents nav item, recents with a type icon, New → presentation | document.", "chg", "P3-M2")}
{nb(430, 170, 300, 115, "/api/documents …", "GET list (paged metadata) · POST create · GET / PUT (baseVersion) / PATCH / DELETE :id · POST :id/duplicate", "new", "P3-M1")}
{nb(430, 305, 300, 105, "Document schema (zod)", "Node & mark allowlist, size limits, link protocols. Chart attrs reuse chartFields + chartShapeIssues from the deck schema.", "new", "P3-M1")}
{nb(430, 430, 300, 110, "/api/assets …", "Upload (type sniffed, ≤ 5 MB) · import an Openverse photo (SSRF-guarded) · GET with owner check", "new", "P3-M4")}
{nb(430, 560, 300, 96, "Auth guard, same-origin check", "Unchanged: every route needs a session; other users' rows look missing.", "")}
{nb(760, 170, 290, 100, "/api/documents/:id/pdf", "Streams the file. Rate-limited per user. The dialog falls back to browser print.", "new", "P3-M6")}
{nb(760, 290, 290, 120, "services/pdf", "Headless Chromium page.pdf(): size, margins, header/footer, page numbers, bookmarks. 2 at a time, 30 s limit.", "new", "P3-M6")}
{nb(760, 440, 290, 90, "Print route  /documents/:id/print", "Static HTML from the same renderer and CSS as the editor. No client JS.", "new", "P3-M6")}
{nb(760, 560, 290, 90, "Retention script", "+ deletes assets no document has used for 24 h.", "chg", "P3-M4")}
{nb(1120, 160, 270, 140, "PostgreSQL", "<b style='display:inline;font-size:12.5px;color:var(--primary)'>documents</b> · <b style='display:inline;font-size:12.5px;color:var(--primary)'>assets</b> · <b style='display:inline;font-size:12.5px;color:var(--primary)'>document_assets</b> (new)<br>decks, users, ai_* (unchanged)", "chg", "P3-M1")}
{nb(1120, 320, 270, 90, "Chromium", "playwright-core. Vercel: @sparticuz/chromium ⚠, or the long-running worker used by evals.", "new", "P3-M0")}
{nb(1120, 428, 270, 72, "Openverse API", "Photo search (unchanged)", "ext")}
{nb(1120, 600, 270, 100, "Object storage (later)", "S3 / R2 / Vercel Blob behind the same AssetStore interface when Postgres bytea outgrows it.", "ext")}
{wires([
    ([(360, 205), (428, 205)], False),
    ([(360, 574), (395, 574), (395, 240), (428, 240)], False),
    ([(360, 470), (428, 470)], False),
    ([(360, 330), (385, 330), (385, 156), (905, 156), (905, 168)], False),
    ([(730, 280), (1118, 280)], False),
    ([(730, 520), (745, 520), (745, 280), (1118, 280)], False),
    ([(730, 436), (1118, 436)], True),
    ([(905, 270), (905, 288)], False),
    ([(1050, 350), (1118, 350)], False),
    ([(1118, 396), (1082, 396), (1082, 485), (1052, 485)], True),
])}
<span class="wl" style="left:364px;top:184px">JSON</span>
<span class="wl" style="left:520px;top:145px">Export PDF</span>
<span class="wl" style="left:890px;top:264px">reads + writes</span>
<span class="wl" style="left:940px;top:424px">import a photo</span>
<span class="wl" style="left:985px;top:500px">loads print HTML</span>
<div class="legend" style="left:40px;top:820px"><span><i style="border:1.5px solid var(--primary);background:#f7f8ff"></i>New</span><span><i style="border:1.5px dashed var(--primary)"></i>Changed</span><span><i style="border:1px solid #c9cbd6"></i>Unchanged / external</span>
<span>· Blue tags = milestone · ⚠ = verify in the P3-M0 spike</span></div>
</div>"""
    return P3_CSS + DIAGRAM_CSS + body


SCREENS = [
    ("p3-00a-architecture", "Phase 3 documents architecture", architecture, "tall"),
    ("p3-01-documents-list", "P3-01 Documents list", documents_list, ""),
    ("p3-02-editor-write", "P3-02 Editor: write and style", editor_write, ""),
    ("p3-03-editor-chart", "P3-03 Editor: charts", editor_chart, ""),
    ("p3-04-insert-image", "P3-04 Editor: insert an image", insert_image, ""),
    ("p3-05-tables-page-setup", "P3-05 Editor: tables and page setup", page_tables, ""),
    ("p3-06-export-pdf", "P3-06 Export PDF", export_pdf, ""),
    ("p3-07-states", "P3-07 Documents: states", states_board, "tall"),
]
