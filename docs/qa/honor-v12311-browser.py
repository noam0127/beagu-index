"""Run only with an existing local checkout, Python Playwright and browser executable.
No install, no external HTTP, no CI; fixture uses actual candidate CSS and scripts.
Usage: python docs/qa/honor-v12311-browser.py /usr/bin/chromium
"""
from pathlib import Path
import json
import sys
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[2]
fixture = root / "docs/qa/honor-v12311-fixture.html"
if len(sys.argv) != 2 or not Path(sys.argv[1]).is_file():
    raise SystemExit("Specify an already installed browser executable; do not install one.")
results = []
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=sys.argv[1], headless=True, args=["--no-sandbox"])
    for width in (390, 1280):
        context = browser.new_context(viewport={"width": width, "height": 844}, service_workers="block")
        context.route("http://**/*", lambda route: route.abort())
        context.route("https://**/*", lambda route: route.abort())
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(fixture.as_uri())
        page.wait_for_function("Boolean(window.__honorFixture)")
        checks = page.evaluate("window.__honorFixture.checks")
        checks["width_after_fonts"] = page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        medal = page.locator(".fixture-card a.beagu-honor-medal")
        medal.focus()
        checks["focusable_medal"] = page.evaluate("document.activeElement.classList.contains('beagu-honor-medal')")
        checks["revoke"] = page.evaluate("window.__honorFixture.revoke()")
        checks["no_page_errors"] = not errors
        results.append({"width": width, "checks": checks, "errors": errors})
        context.close()
    browser.close()
print(json.dumps(results, ensure_ascii=False, indent=2))
if not all(all(r["checks"].values()) for r in results):
    raise SystemExit(1)
