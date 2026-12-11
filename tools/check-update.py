"""Check that a player who cached an earlier release receives this one.

A phone profile first opens the earlier release (served from a folder under the game's own URL) and lets its
service worker finish caching. The same profile then reopens the live game: the first online reopen must show this
release, the new worker must install beside the old one, and on the next open it must take over, drop the old cache
and start a round offline.

    git archive <earlier-commit> | tar -x -C /tmp/earlier-release
    python tools/check-update.py https://binaref.github.io/Pixel-Eaters-Test/ /tmp/earlier-release
"""
import argparse
import os
import re
import tempfile
import time
from pathlib import Path

from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument("url", help="the game's URL, as players open it")
parser.add_argument("earlier", type=Path, help="folder holding the earlier release")
args = parser.parse_args()
url = args.url.rstrip("/") + "/"
CACHES = "caches.keys().then(k => k.filter(n => n.startsWith('pixel-eaters-shell-')).sort())"
SHEETS = "[...document.querySelectorAll('link[rel=stylesheet]')].map(l => l.getAttribute('href'))"
WORKER = """navigator.serviceWorker.getRegistration().then(r => r ? {active: r.active && r.active.state,
  waiting: r.waiting && r.waiting.state, installing: r.installing && r.installing.state} : null)"""


def cache_name(folder):
    return "pixel-eaters-shell-" + re.search(r"cacheName = cachePrefix \+ '([^']+)'", (folder / "sw.js").read_text()).group(1)


def sheets(folder):
    return re.findall(r'<link rel="stylesheet" href="([^"]+)"', (folder / "index.html").read_text())


def poll(page, script, test, seconds=240):
    # page.evaluate awaits promises, so poll from here rather than with wait_for_function.
    end, value = time.time() + seconds, None
    while time.time() < end:
        value = page.evaluate(script)
        if test(value):
            return value
        page.wait_for_timeout(500)
    raise AssertionError((script, value))


def serve_earlier(route):
    path = route.request.url[len(url):].split("?")[0].split("#")[0] or "index.html"
    file = args.earlier / path
    if file.is_file():
        route.fulfill(path=str(file))
    else:
        route.fulfill(status=404, body="")


old_cache, new_cache = cache_name(args.earlier), cache_name(root)
assert old_cache != new_cache, "the release must bump cacheName in sw.js"
profile = tempfile.mkdtemp(prefix="pixel-eaters-profile-")
with sync_playwright() as pw:
    def reopen():
        context = pw.chromium.launch_persistent_context(
            profile, executable_path=os.environ.get("CHROMIUM_PATH"), viewport={"width": 390, "height": 844},
            is_mobile=True, has_touch=True, service_workers="allow")
        page = context.pages[0] if context.pages else context.new_page()
        page.on("pageerror", lambda error: errors.append(str(error)))
        return context, page

    errors = []
    # 1. The earlier release, cached by its own worker.
    context, page = reopen()
    context.route(url + "**", serve_earlier)
    page.goto(url)
    poll(page, WORKER, lambda w: w and w["active"] == "activated" and not w["installing"])
    assert page.evaluate(CACHES) == [old_cache] and page.evaluate(SHEETS) == sheets(args.earlier)
    context.close()
    errors.clear()

    # 2. First reopen online: this release shows at once and its worker installs beside the old one.
    context, page = reopen()
    page.goto(url)
    poll(page, SHEETS, lambda found: found == sheets(root))
    poll(page, WORKER, lambda w: w and w["waiting"] == "installed")
    page.locator("#title-play").tap()
    page.locator("#play-now").tap()
    expect(page.locator(".arena .board canvas")).to_be_visible()
    context.close()

    # 3. Next open: the new worker takes over, the old cache goes, and a round starts offline.
    context, page = reopen()
    page.goto(url)
    poll(page, CACHES, lambda names: names == [new_cache])
    context.set_offline(True)
    page.reload()
    assert page.evaluate(SHEETS) == sheets(root)
    page.locator("#title-play").tap()
    page.locator("#play-now").tap()
    expect(page.locator(".arena .board canvas")).to_be_visible()
    assert not errors, errors
    context.close()
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
    version = browser.version
    browser.close()
print(f"A profile on {old_cache} received {new_cache}: shown on the first online reopen, installed in the background,"
      f" in control on the next open and playable offline. Chromium {version}")
