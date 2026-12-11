"""Walk the five release journeys end to end with real touch, mouse and keyboard input.

1. New player: rounds 1-6 sit below the pixel fog, round 1 is won for 50 coins, round 7 comes out of the fog.
2. Returning player: round 54 resumes, a helper is used, pause freezes play and resume continues it,
   and leaving lands back on round 54.
3. Gallery: the ten-tap logo gate (nine taps do nothing), a search, a win in a locked round, then the
   same search again with campaign stars and coins untouched.
4. My rounds: a round is created in slot 41, played, renamed with a long press, a second edit is
   cancelled, and the round survives a reload with its name, picture and slot.
5. Offline: the game loads online, finishes its offline cache, is reopened without a network and
   still opens the map, the hidden gallery, the community map and a round.

Every journey runs on a 390 x 844 touch phone and on a 1280 x 900 desktop driven by mouse and keys.
Run it from the repository root with the local server up. --previews also saves the screens in previews/.
"""
import argparse
import json
import re
from io import BytesIO
from pathlib import Path

from playwright.sync_api import sync_playwright, expect

import os

root = Path(__file__).resolve().parents[1]
art = root / "assets/campaign/13-fern-fox.png"
parser = argparse.ArgumentParser()
parser.add_argument("url", nargs="?", default="http://127.0.0.1:3000/")
parser.add_argument("--previews", action="store_true", help="save journey screenshots as previews/*.webp")
args = parser.parse_args()
STARS = "pixel-eaters-campaign-stars"
COINS = "localStorage.getItem('pixel-eaters-coins')"
CENTRE = "([x, y]) => document.elementFromPoint(x, y)?.closest('[data-campaign]')?.dataset.campaign ?? null"


class Player:
    def __init__(self, browser, mobile, stars=0, workers="block"):
        self.mobile = mobile
        self.device = "mobile" if mobile else "desktop"
        self.context = browser.new_context(
            viewport={"width": 390, "height": 844} if mobile else {"width": 1280, "height": 900},
            device_scale_factor=2 if mobile and args.previews else 1,
            is_mobile=mobile, has_touch=mobile, service_workers=workers)
        if stars:
            # Seed progress once; later reloads keep whatever the journey saved.
            self.context.add_init_script(
                f"if (!localStorage.getItem('{STARS}')) localStorage.setItem('{STARS}', JSON.stringify(Array({stars}).fill(3)))")
        self.errors = []
        self.open()

    def open(self):
        self.page = self.context.new_page()
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.page.goto(args.url)
        expect(self.page.locator("#title-play")).to_be_visible()

    def press(self, selector):
        target = self.page.locator(selector).first
        if self.mobile:
            target.tap()
        else:
            target.click()

    def key(self, name):
        self.page.keyboard.press(name)

    def stars(self):
        return self.page.evaluate(f"localStorage.getItem('{STARS}')")

    def snap(self, name, target=None):
        if not args.previews:
            return
        from PIL import Image
        self.page.evaluate("document.fonts.ready")
        shot = target.screenshot() if target else self.page.screenshot()
        Image.open(BytesIO(shot)).save(root / f"previews/{name}-{self.device}.webp", quality=86)

    def launch(self, lane):
        # Phones tap the front predator; the desktop uses the 1-4 keys.
        if self.mobile:
            self.page.locator(f".front[data-lane='{lane}']").tap()
        else:
            self.key(str(int(lane) + 1))

    def clear_round(self, index):
        # Play the bundled solution with real input, skipping the waits between launches.
        page = self.page
        page.clock.install()
        for lane in page.evaluate(f"PIXEL_CAMPAIGN[{index}].solution"):
            self.launch(lane)
            for _ in range(40):
                page.clock.fast_forward(1500)
                if not page.locator(".platform-space.occupied,.platform-space.reserved").count():
                    break
        expect(page.locator("dialog[data-kind=win]")).to_be_visible()

    def long_press(self, target):
        target.scroll_into_view_if_needed()
        box = target.bounding_box()
        x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        if self.mobile:
            cdp = self.context.new_cdp_session(self.page)
            cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
            self.page.wait_for_timeout(700)
            cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
            cdp.detach()
        else:
            self.page.mouse.move(x, y)
            self.page.mouse.down()
            self.page.wait_for_timeout(700)
            self.page.mouse.up()

    def scroll_map_up(self, pixels):
        box = self.page.locator(".trail-scroll").bounding_box()
        x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] * .6
        if self.mobile:
            # A finger drag that comes to rest before lifting, so the map moves by the drag without a fling.
            cdp = self.context.new_cdp_session(self.page)
            start = y - pixels / 2
            cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": start}]})
            for step in range(1, 13):
                cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x, "y": start + pixels * step / 12}]})
            self.page.wait_for_timeout(150)
            cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x, "y": start + pixels}]})
            cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
            cdp.detach()
        else:
            self.page.mouse.move(x, y)
            self.page.mouse.wheel(0, -pixels)
        self.page.wait_for_timeout(250)

    def close(self):
        assert not self.errors, self.errors
        self.context.close()


def new_player(browser, mobile):
    player = Player(browser, mobile)
    page = player.page
    player.press("#title-play")
    expect(page.locator("[data-campaign]")).to_have_count(6)
    fog = page.locator(".map-fog")
    expect(fog).to_be_in_viewport()
    band = fog.bounding_box()
    edge = band["y"] + band["height"]
    for index in range(6):
        token = page.locator(f'[data-campaign="{index}"]')
        expect(token).to_be_in_viewport()
        box = token.bounding_box()
        # Every visible round sits below the fog band, and a tap on it reaches the round.
        assert box["y"] >= edge - 2, (index, box, band)
        assert page.evaluate(CENTRE, [box["x"] + box["width"] / 2, box["y"] + box["height"] / 2]) == str(index)
    # The road itself keeps climbing behind the fog where round 7 waits.
    assert page.locator(".road-face").bounding_box()["y"] < edge - 10
    player.snap("map-fog")
    player.press("#play-now")
    expect(page.locator("#stage-title")).to_contain_text("1")
    player.clear_round(0)
    expect(page.locator("#win-image")).to_have_attribute("src", re.compile(r"assets/campaign/01-"))
    expect(page.locator("#next")).to_be_focused()
    expect(page.locator(".win-reward")).to_contain_text("+50")
    page.wait_for_timeout(900)
    player.snap("win")
    player.press("#quit")
    expect(page.locator("#map-coins .coins-num")).to_have_text("50")
    revealed = page.locator(".trail-stop.revealed")
    expect(revealed).to_have_count(1)
    expect(revealed.locator('[data-campaign="6"]')).to_be_disabled()
    expect(page.locator('[data-campaign="1"]')).to_be_enabled()
    assert fog.bounding_box() == band
    page.wait_for_timeout(1400)
    player.snap("map-reveal")
    assert json.loads(player.stars())[0] >= 1
    player.close()


def returning_player(browser, mobile):
    player = Player(browser, mobile, stars=53)
    page = player.page
    count = lambda aid: page.locator(f'[data-aid="{aid}"]').get_attribute("data-count")
    player.press("#title-play")
    expect(page.locator(".trail-stop.is-here [data-campaign='53']")).to_be_in_viewport()
    player.press("#play-now")
    expect(page.locator("#stage-title")).to_contain_text("54")
    player.press('[data-aid="hint"]')
    assert count("hint") == "2"
    hinted = page.locator(".eater-button.hinted")
    expect(hinted).to_have_count(1)
    page.wait_for_timeout(600)
    player.snap("play")
    player.snap("aids", page.locator(".aid-panel"))
    lane = page.locator(".eater-button.front:enabled").first.get_attribute("data-lane")
    player.launch(lane)
    # Pause while the predator is out: nothing moves until play resumes.
    if mobile:
        player.press("#play-pause")
    else:
        player.key("p")
    expect(page.locator("dialog[data-kind=pause]")).to_be_visible()
    expect(page.locator("#resume")).to_be_focused()
    frozen = page.locator(".progress-box").inner_text(), page.locator(".fx, .traveler").evaluate_all(
        "els => els.map(e => e.getBoundingClientRect().y)")
    page.wait_for_timeout(1500)
    assert (page.locator(".progress-box").inner_text(), page.locator(".fx, .traveler").evaluate_all(
        "els => els.map(e => e.getBoundingClientRect().y)")) == frozen
    player.snap("pause")
    if mobile:
        player.press("#resume")
    else:
        player.key("Escape")
    expect(page.locator("dialog[data-kind=pause]")).to_be_hidden()
    expect(page.locator("#play-pause")).to_be_focused()
    expect(page.locator(".progress-box")).not_to_have_text(frozen[0], timeout=8000)
    player.press("#back")
    stop = page.locator('[data-campaign="53"]')
    expect(stop).to_be_focused()
    expect(stop).to_be_in_viewport()
    player.close()


def gallery_search(browser, mobile):
    player = Player(browser, mobile, stars=1)
    page = player.page
    before = player.stars()
    for _ in range(9):
        player.press("#title-logo")
    expect(page.locator("html")).to_have_attribute("data-screen", "title")
    player.press("#title-logo")
    expect(page.locator("html")).to_have_attribute("data-screen", "campaign-gallery")
    expect(page.locator(".gallery.is-full")).to_be_visible()
    # "حديقة" matches round 3 and round 45; searching by a bare number finds only that round.
    player.press("#level-search")
    page.keyboard.type("حديقة")
    if not page.locator("#order").is_visible():
        player.press("#filter-toggle")
    page.locator("#order").select_option("numberDown")
    if mobile:
        player.press("#filter-toggle")
    expect(page.locator(".gal-grid .level-card")).to_have_count(2)
    expect(page.locator(".gal-grid .level-card").first).to_have_attribute("data-campaign", "44")
    player.snap("gallery-search")
    card = page.locator('[data-campaign="2"]')
    card.scroll_into_view_if_needed()
    position = page.evaluate("scrollY")
    player.press('[data-campaign="2"]')
    expect(page.locator(".arena")).to_be_visible()
    player.clear_round(2)
    expect(page.locator(".chip-practice")).to_be_visible()
    player.press("#quit")
    expect(page.locator("#level-search")).to_have_value("حديقة")
    expect(page.locator("#order")).to_have_value("numberDown")
    expect(card).to_be_focused()
    assert abs(page.evaluate("scrollY") - position) < 4
    assert player.stars() == before
    # A practice win in the full gallery pays no coins either.
    assert page.evaluate(COINS) in (None, "0"), page.evaluate(COINS)
    player.press("#gallery-home")
    player.press("#title-play")
    expect(page.locator(".trail-stop.is-here [data-campaign='1']")).to_be_enabled()
    expect(page.locator('[data-campaign="2"]')).to_be_disabled()
    player.close()


def my_rounds(browser, mobile):
    player = Player(browser, mobile)
    page = player.page
    player.press("#title-community")
    # Scroll freely behind the fog until slot 41 comes into reach.
    empty = page.locator('[data-create-round="40"]')
    for _ in range(30):
        if empty.count() and empty.is_visible() and page.evaluate(
                "e => e.getBoundingClientRect().top > document.querySelector('.map-fog').getBoundingClientRect().bottom",
                empty.element_handle()):
            break
        player.scroll_map_up(360)
    expect(empty).to_be_in_viewport()
    player.press('[data-create-round="40"]')
    page.locator("[name=picture]").set_input_files(art)
    page.locator("[name=stageName]").fill("بستان الثعلب")
    expect(page.locator(".picker.has-image")).to_be_visible()
    player.press("#save-custom")
    node = page.locator('[data-map-round][data-slot="40"]')
    expect(node).to_be_in_viewport()
    ident = node.get_attribute("data-custom-id")

    def record():
        return page.evaluate("""async id => { const e = (await PixelCustomStore.all()).find(e => e.id === id);
          return [e.id, e.slot, e.name, e.level.pixels, e.original.size, e.level.targetDifficulty]; }""", ident)

    created = record()
    assert created[1:3] == [40, "بستان الثعلب"], created
    player.snap("my-rounds")
    player.press('[data-map-round][data-slot="40"]')
    expect(page.locator(".arena")).to_be_visible()
    expect(page.locator("#stage-title")).to_contain_text("بستان الثعلب")
    player.press("#back")
    expect(node).to_be_in_viewport()
    # First edit by long press: a new name is saved in the same record.
    player.long_press(node)
    expect(page.locator("[name=stageName]")).to_have_value("بستان الثعلب")
    page.locator("[name=stageName]").fill("بستان الثعلب الكبير")
    player.press("#save-custom")
    expect(page.locator("dialog")).not_to_be_visible()
    expect(node).to_be_in_viewport()
    renamed = record()
    assert renamed[2] == "بستان الثعلب الكبير" and renamed[:2] == created[:2] and renamed[3:] == created[3:], renamed
    # Second edit, cancelled: long press on the phone, the edit button and Enter on the desktop.
    scroll = page.locator(".trail-scroll").evaluate("e => e.scrollTop")
    if mobile:
        player.long_press(node)
    else:
        page.locator(f'[data-edit-id="{ident}"]').focus()
        player.key("Enter")
    page.locator("[name=stageName]").fill("لا تحفظ")
    player.press("#close-custom")
    expect(page.locator("dialog")).not_to_be_visible()
    expect(node).to_be_in_viewport()
    assert abs(page.locator(".trail-scroll").evaluate("e => e.scrollTop") - scroll) < 4
    assert record() == renamed
    page.reload()
    player.press("#title-community")
    expect(node).to_be_in_viewport()
    expect(page.locator('.trail-stop:has([data-slot="40"]) .stop-name')).to_have_text("بستان الثعلب الكبير")
    assert record() == renamed
    player.press("#home-gallery")
    picture = page.locator(f'[data-custom-id="{ident}"] img').first
    expect(picture).to_be_visible()
    page.wait_for_function("img => img.complete && img.naturalWidth > 0", arg=picture.element_handle())
    expect(page.locator(".card-name").first).to_have_text("بستان الثعلب الكبير")
    player.close()


def offline(browser, mobile):
    player = Player(browser, mobile, workers="allow")
    page = player.page
    page.evaluate("navigator.serviceWorker.ready")
    page.wait_for_function("!!navigator.serviceWorker.controller", timeout=120000)
    # Installation finishes only once the shell and every campaign picture are stored.
    stored = page.evaluate("""async () => { const name = (await caches.keys()).find(n => n.startsWith('pixel-eaters-shell-'));
      return [name, (await (await caches.open(name)).keys()).map(r => new URL(r.url).pathname)]; }""")
    pictures = page.evaluate("fetch('assets/campaign/catalog.json').then(r => r.json()).then(c => c.map(e => e.code))")
    assert all(any(path.endswith(f"/assets/campaign/{code}.png") for path in stored[1]) for code in pictures), stored[0]
    player.context.set_offline(True)
    page.close()
    player.open()
    page = player.page
    expect(page.locator("#title-logo img")).to_be_visible()
    player.press("#title-play")
    expect(page.locator('[data-campaign="0"]')).to_be_in_viewport()
    # The stage gallery is hidden behind ten taps on the logo.
    for _ in range(10):
        player.press("#home-logo")
    expect(page.locator("html")).to_have_attribute("data-screen", "campaign-gallery")
    picture = page.locator('.gal-grid [data-campaign="0"] img')
    expect(picture).to_be_visible()
    page.wait_for_function("img => img.complete && img.naturalWidth > 0", arg=picture.element_handle())
    player.press("#gallery-home")
    player.press("#title-community")
    expect(page.locator("#create-here")).to_be_visible()
    player.press("#map-title")
    player.press("#title-play")
    player.press("#play-now")
    expect(page.locator(".arena .board canvas")).to_be_visible()
    player.launch(page.locator(".eater-button.front:enabled").first.get_attribute("data-lane"))
    expect(page.locator("#move-count")).to_have_text("1")
    player.close()


if __name__ == "__main__":
    journeys = (("new player", new_player), ("returning player at 54", returning_player),
                ("gallery search and logo gate", gallery_search), ("slot 41 in my rounds", my_rounds),
                ("offline reopen", offline))
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
        for mobile in (True, False):
            for name, journey in journeys:
                journey(browser, mobile)
                print("passed:", name, "on", "390 x 844 touch" if mobile else "1280 x 900 mouse and keyboard")
        version = browser.version
        browser.close()
    print("All five journeys passed on Chromium", version)
