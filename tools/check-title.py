"""Check the public title screen and its routes. Optionally write four release previews."""
import argparse
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


def check_screen(page, width, height):
    assert page.evaluate("""() => document.documentElement.scrollWidth <= innerWidth &&
        document.documentElement.scrollHeight <= innerHeight + 1"""), (width, height)
    for selector in ("#title-logo", "#title-play", "#title-settings", "#title-community", "#title-store",
                     "#title-profile", "#title-coins"):
        control = page.locator(selector)
        expect(control).to_be_in_viewport()
        rect = control.bounding_box()
        assert min(rect["width"], rect["height"]) >= 44, (selector, rect)
        assert control.evaluate("""el => {
          const r = el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2));
        }"""), selector


def set_options(page, theme, language):
    page.locator("#title-settings").click()
    page.locator(f'[data-setting="theme"][value="{theme}"]').check()
    page.locator(f'[data-setting="language"][value="{language}"]').check()
    page.locator("#close-settings").click()
    expect(page.locator("html")).to_have_attribute("lang", language)
    expect(page.locator("html")).to_have_attribute("data-theme", theme)


def exercise(page, url, device, size, previews=None):
    page.goto(url)
    expect(page.locator("#title-logo img")).to_be_visible()
    width, height = size
    for theme in ("light", "dark"):
        for language in ("ar", "en"):
            set_options(page, theme, language)
            expect(page.locator("#title-play")).to_have_accessible_name(
                "العب الآن" if language == "ar" else "Play now")
            check_screen(page, width, height)
            if previews and language == ("ar" if device == "mobile" else "en"):
                page.locator("#title-settings").evaluate("el => el.blur()")
                page.evaluate("document.fonts.ready")
                page.screenshot(path=previews / f"title-{device}-{theme}.png")
    page.locator("#title-play").focus()
    page.keyboard.press("Enter")
    assert page.locator('[data-campaign="0"]').is_enabled()
    assert page.locator('[data-campaign="1"]').is_disabled()
    # Icon-only keys still carry their names for assistive technology.
    expect(page.locator("#play-now")).to_have_accessible_name("Play stage 1")
    page.locator("#map-title").click()
    # Community: the player's own map, its gallery and the studio's create key.
    page.locator("#title-community").click()
    expect(page.locator("#map-heading")).to_have_text("Community")
    expect(page.locator("#create-here")).to_be_visible()
    page.locator("#home-gallery").click()
    expect(page.locator("#create-level")).to_be_visible()
    page.locator("#gallery-home").click()
    # Challenges have no public entry for now; the store and the profile open from the title.
    expect(page.locator("#title-challenges, #home-challenges")).to_have_count(0)
    page.locator("#title-store").click()
    expect(page.locator('dialog[data-kind="store"]')).to_be_visible()
    page.locator("#close-store").click()
    page.locator("#title-profile").click()
    expect(page.locator('dialog[data-kind="profile"]')).to_be_visible()
    page.locator("#profile-done").click()
    # Ten taps on the logo open the hidden gallery on its stages; the challenges sit in the tab beside them.
    logo = page.locator("#title-logo")
    for _ in range(9):
        logo.click()
    expect(logo).to_be_visible()
    logo.click()
    expect(page.locator("html")).to_have_attribute("data-screen", "campaign-gallery")
    page.locator("#level-search").fill("100")
    expect(page.locator(".level-card")).to_be_enabled()
    page.locator("#tab-challenges").click()
    expect(page.locator("html")).to_have_attribute("data-screen", "levels")
    page.locator("#level-search").fill("938")
    expect(page.locator(".level-card")).to_be_enabled()
    page.locator("#tab-campaign").click()
    expect(page.locator("html")).to_have_attribute("data-screen", "campaign-gallery")
    page.locator("#gallery-home").click()
    page.locator("#title-play").click()
    assert page.locator('[data-campaign="1"]').is_disabled()
    page.reload()
    expect(page.locator("html")).to_have_attribute("data-theme", "dark")


def check_offline(browser, url):
    context = browser.new_context()
    page = context.new_page()
    page.goto(url)
    page.evaluate("navigator.serviceWorker.ready")
    page.wait_for_function("!!navigator.serviceWorker.controller", timeout=60000)
    context.set_offline(True)
    page.reload()
    expect(page.locator("#title-logo img")).to_be_visible()
    page.locator("#title-play").click()
    page.locator('[data-campaign="0"]').click()
    expect(page.locator(".game-stage")).to_be_visible()
    context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("url", nargs="?", default="http://127.0.0.1:3000/")
    parser.add_argument("--previews", type=Path)
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
        for device, size in (("mobile", (390, 844)), ("desktop", (1440, 900))):
            width, height = size
            page = browser.new_page(viewport={"width": width, "height": height},
                                    is_mobile=device == "mobile", has_touch=device == "mobile",
                                    service_workers="block")
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            exercise(page, args.url, device, size, args.previews)
            for width, height in ((320, 568), (844, 390)):
                page.set_viewport_size({"width": width, "height": height})
                check_screen(page, width, height)
            assert not errors, errors
            page.close()
        check_offline(browser, args.url)
        browser.close()
    print("Title routes, community, store, profile, hidden gallery with its challenges tab, bilingual themes, "
          "responsive controls and offline launch passed.")
