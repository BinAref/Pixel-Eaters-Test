"""Smoke-test the actual URL in desktop Chromium or an attached Android Chromium tab."""
import argparse
import os
from playwright.sync_api import expect, sync_playwright

flags = argparse.ArgumentParser()
flags.add_argument("url")
flags.add_argument("--android-cdp", help="ADB-forwarded DevTools URL for an isolated emulator")
flags.add_argument("--proxy", help="Optional network proxy for the desktop test browser")
opts = flags.parse_args()
with sync_playwright() as pw:
    if opts.android_cdp:
        browser = pw.chromium.connect_over_cdp(opts.android_cdp, timeout=90000)
        context = browser.contexts[0]
        page = context.pages[0] if context.pages else context.new_page()
    else:
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"),
                                     proxy={"server": opts.proxy} if opts.proxy else None)
        context = browser.new_context(viewport={"width":1280,"height":900},ignore_https_errors=bool(opts.proxy))
        page = context.new_page()
    page.set_default_timeout(90000)
    page.goto(opts.url, wait_until="domcontentloaded", timeout=120000)
    def activate(selector):
        el=page.locator(selector).first
        if opts.android_cdp:
            el.scroll_into_view_if_needed()
            r=el.bounding_box()
            if r is None: raise ValueError(selector)
            point={"x":r["x"]+r["width"]/2,"y":r["y"]+r["height"]/2}
            c=context.new_cdp_session(page)
            c.send("Input.dispatchTouchEvent",{"type":"touchStart","touchPoints":[point]})
            c.send("Input.dispatchTouchEvent",{"type":"touchEnd","touchPoints":[]})
            c.detach()
        else: el.click()
    activate("#title-play")
    expect(page.locator(".trail-road")).to_be_visible()
    activate("#play-now");expect(page.locator(".game-stage")).to_be_visible()
    activate("#back");activate("#map-title")
    # The hidden gallery: ten logo taps, then its challenges tab.
    for _ in range(10): activate("#title-logo")
    expect(page.locator("html")).to_have_attribute("data-screen","campaign-gallery")
    activate("#tab-challenges");expect(page.locator("html")).to_have_attribute("data-screen","levels")
    activate(".gal-grid .level-card");expect(page.locator(".game-stage")).to_be_visible()
    activate("#back");expect(page.locator("#level-search")).to_be_visible()
    activate("#gallery-home")
    activate("#title-community");expect(page.locator("[data-create-round]").first).to_be_attached()
    activate("#home-gallery");expect(page.locator("#create-level")).to_be_visible()
    activate("#create-level");expect(page.locator("#round-form")).to_be_visible()
    activate("#close-custom");activate("#gallery-home")
    activate("#title-coins");expect(page.locator("dialog[data-kind=store]")).to_be_visible()
    activate("#close-store");activate("#title-profile");expect(page.locator("dialog[data-kind=profile]")).to_be_visible()
    activate("#close-profile");expect(page.locator("#title-play")).to_be_visible()
    print("Passed the stage map, hidden gallery, community, store, profile, round starts and editor", page.url, browser.version,
          page.evaluate("({agent:navigator.userAgent,width:innerWidth,height:innerHeight})"),flush=True)
    if not opts.android_cdp: browser.close()
