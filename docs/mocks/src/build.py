"""Builds the HTML mocks and renders them to PNG with headless Chromium.

    python3 docs/mocks/src/build.py [screen-id-or-prefix ...]

A full id renders one screen; a prefix renders every screen that starts with it (e.g. `p2` for all Phase 2 screens,
`p3` for Phase 3).
"""
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).parent))
from parts import page  # noqa: E402
import screens_auth  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SCREENS = [
    ("01-sign-in", "Sign in", screens_auth.sign_in, ""),
    ("02-auth-states", "Login flow states", screens_auth.auth_states, "tall"),
    ("03-home", "Home", screens_auth.home, ""),
    ("03b-all-presentations", "All presentations", screens_auth.all_presentations, ""),
]
try:
    import screens_editor  # noqa: E402
    SCREENS += screens_editor.SCREENS
except ImportError:
    pass
import screens_sidebar  # noqa: E402
SCREENS += screens_sidebar.SCREENS
import screens_phase2  # noqa: E402  (Phase 2: model choice, quality check, model evaluation)
SCREENS += screens_phase2.SCREENS
import screens_phase3  # noqa: E402  (Phase 3: documents — listing, Word-like editor, images, charts, PDF export)
SCREENS += screens_phase3.SCREENS


def main(only):
    (ROOT / "html").mkdir(exist_ok=True)
    (ROOT / "png").mkdir(exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
        for sid, title, render, cls in SCREENS:
            if only and not sid.startswith(tuple(only)):
                continue
            html_path = ROOT / "html" / f"{sid}.html"
            html_path.write_text(page(title, render(), extra_class=cls))
            pg = ctx.new_page()
            pg.goto(html_path.as_uri())
            pg.wait_for_timeout(150)
            frame = pg.query_selector(".frame")
            frame.screenshot(path=str(ROOT / "png" / f"{sid}.png"))
            pg.close()
            print("rendered", sid)
        browser.close()


if __name__ == "__main__":
    main(set(sys.argv[1:]))
