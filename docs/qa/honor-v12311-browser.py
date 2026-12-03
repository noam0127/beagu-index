"""Run with an existing local checkout, Python Playwright and browser executable.
No installs or external HTTP. Inline the exact local fixture assets to support
managed environments where file navigation is blocked.
Usage: python docs/qa/honor-v12311-browser.py /usr/bin/chromium
"""
from pathlib import Path
import json
import re
import sys
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[2]
fixture = root / "docs/qa/honor-v12311-fixture.html"
if len(sys.argv) != 2 or not Path(sys.argv[1]).is_file():
    raise SystemExit("Specify an already installed browser executable; do not install one.")

def asset(ref):
    path = (fixture.parent / ref).resolve()
    if not path.is_relative_to(root) or not path.is_file():
        raise ValueError("Fixture asset outside checkout: " + ref)
    return path.read_text(encoding="utf-8")

html = fixture.read_text(encoding="utf-8")
html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', lambda m: "<style>" + asset(m[1]) + "</style>", html)
html = re.sub(r'<script src="([^"]+)"></script>', lambda m: "<script>" + asset(m[1]) + "</script>", html)
results = []
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=sys.argv[1], headless=True, args=["--no-sandbox"])
    for width in (390, 1280):
        context = browser.new_context(viewport={"width": width, "height": 844}, service_workers="block")
        requests = []
        def deny(route):
            requests.append(route.request.url)
            route.abort()
        context.route("**/*", deny)
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.set_content(html)
        page.wait_for_function("Boolean(window.__honorFixture)")
        checks = page.evaluate("window.__honorFixture.checks")
        page.evaluate("document.fonts.ready")
        checks["width_after_fonts"] = page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.locator(".fixture-card a.beagu-honor-medal").focus()
        checks["focusable_medal"] = page.evaluate("document.activeElement.classList.contains('beagu-honor-medal')")
        metrics = page.evaluate("""() => ({viewport: innerWidth, document: document.documentElement.scrollWidth, medalLabel: getComputedStyle(document.querySelector(".fixture-card .beagu-honor-medal-label")).display, links: document.querySelectorAll("a.beagu-honor-medal,a.beagu-game-medal").length, allInViewport: [...document.querySelectorAll("a.beagu-honor-medal,a.beagu-game-medal")].every(a => {const r=a.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth;})})""")
        checks["revoke"] = page.evaluate("window.__honorFixture.revoke()")
        checks["no_page_errors"] = not errors
        checks["no_network"] = not requests
        checks["all_awards_in_viewport"] = metrics["allInViewport"]
        checks["responsive_label"] = (metrics["medalLabel"] == "none") == (width == 390)
        results.append({"width": width, "checks": checks, "metrics": metrics, "errors": errors, "requests": requests})
        context.close()
    browser.close()
print(json.dumps(results, ensure_ascii=False, indent=2))
if not all(all(r["checks"].values()) for r in results):
    raise SystemExit(1)
