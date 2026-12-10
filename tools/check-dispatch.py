"""Browser regression for overlapping launches, platform reservations and campaign gates."""
import os
import sys
from datetime import datetime, timedelta, timezone

from playwright.sync_api import sync_playwright

url = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3000/"
initial = datetime(2026, 1, 1, tzinfo=timezone.utc)
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
    page = browser.new_page(viewport={"width": 390, "height": 844}, service_workers="block")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.clock.install(time=initial)
    page.goto(url)
    page.clock.pause_at(initial + timedelta(minutes=1))

    def click(selector):
        page.locator(selector).dispatch_event("click")

    click("#title-play")
    click("#island-next")
    assert page.locator("#island-stage h1").inner_text() == "جزيرة الشفق"
    assert page.locator("[data-campaign]:disabled").count() == 10
    islands = [(21, "جزيرة اللؤلؤ"), (31, "جزيرة العنبر"), (41, "جزيرة السحاب"),
               (51, "جزيرة اللوتس"), (61, "جزيرة الجمر"), (71, "جزيرة الصقيع"),
               (81, "جزيرة الغسق"), (91, "جزيرة المجرّة")]
    for first, title in islands:
        click("#island-next")
        assert page.locator("#island-stage h1").inner_text() == title
        assert page.locator("[data-campaign]:disabled").count() == 10
        assert page.locator(f'[data-campaign="{first - 1}"]').count() == 1
        assert page.locator(f'[data-campaign="{first + 8}"]').count() == 1
    for _ in islands:
        click("#island-prev")
    click("#island-prev")
    click('[data-campaign="0"]')
    click('[data-lane="0"].front')
    page.clock.run_for(180)
    for lane in (1, 2, 3, 0):
        click(f'[data-lane="{lane}"].front')
    assert page.locator(".platform-space.reserved").count() == 5
    assert page.locator(".traveler").count() == 5
    assert page.locator(".eater-button.front:enabled").count() == 0
    front = page.locator('[data-lane="1"].front')
    head_id = front.get_attribute("data-eater")
    page.keyboard.press("2")
    assert page.locator("#move-count").inner_text() == "5"
    assert front.get_attribute("data-eater") == head_id
    click("#play-pause")
    page.clock.run_for(1200)
    assert page.locator(".platform-space.reserved").count() == 5
    click("#resume")
    page.clock.run_for(570)
    assert page.locator(".platform-space.occupied").count() == 1
    assert page.locator(".platform-space.reserved").count() == 4
    assert page.locator(".game-stage.in-transit").count() == 1
    page.clock.run_for(190)
    assert page.locator(".platform-space.occupied").count() == 5
    assert page.locator(".platform-space.reserved, .game-stage.in-transit").count() == 0
    for _ in range(40):
        page.clock.run_for(200)
        if page.locator(".eater-button.front:enabled").count():
            break
    assert front.is_enabled() and front.get_attribute("data-eater") == head_id
    click('[data-lane="1"].front')
    assert page.locator("#move-count").inner_text() == "6"

    # Extra platforms and the one-platform finale share the reservation rule.
    click("#back")
    click('[data-campaign="0"]')
    click('[data-aid="slot"]')
    for lane in (0, 1, 2, 3, 0, 1):
        click(f'[data-lane="{lane}"].front')
    assert page.locator(".platform-space.reserved").count() == 6
    assert page.locator(".eater-button.front:enabled").count() == 0
    click("#back")
    click("#home-challenges")
    for _ in range(10):
        click("#home-logo")
    last = page.evaluate("PIXEL_LEVELS.length")
    page.locator("#level-search").fill(str(last))
    click(".level-card")
    page.locator(".eater-button.front").first.dispatch_event("click")
    assert page.locator(".platform-space.reserved").count() == 1
    assert page.locator(".eater-button.front:enabled").count() == 0
    # Saved stars from either published campaign open the next new island.
    for completed, title in [(20, "جزيرة اللؤلؤ"), (50, "جزيرة اللوتس")]:
        page.evaluate("""n => localStorage.setItem(
            'pixel-eaters-campaign-stars', JSON.stringify(Array(n).fill(3)))""", completed)
        page.reload()
        click("#title-play")
        assert page.locator("#island-stage h1").inner_text() == title
        assert page.locator(f'[data-campaign="{completed}"]').is_enabled()
        assert page.locator(f'[data-campaign="{completed + 1}"]').is_disabled()
        click(f'[data-campaign="{completed}"]')
        assert page.locator(".game-stage").is_visible()
    assert not errors, errors
    browser.close()
print("Concurrent launches, campaign island navigation and returning-player progress passed.")
