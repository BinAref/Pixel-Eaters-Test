"""Browser regression for the section 3 play screen, its helpers, its dialogs and the routes back.

Covers helper counts and depletion, boost timing, pause freezing, the 1-4 and P/Escape keys,
focus return after each dialog, rescue and loss, the one-platform finale, launch geometry after
rotation and resizing, the map reveal after a win, gallery return position and the logo gate.
Also covers the coin reward, the simulated store, the helper bag and its offer, the profile name
and the 25-star gate in front of every tenth round.
"""
import json
import os
import re
import sys
from datetime import datetime, timedelta, timezone

from playwright.sync_api import sync_playwright, expect

url = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3000/"
initial = datetime(2026, 1, 1, tzinfo=timezone.utc)
empty = re.compile(r"\bis-empty\b")

# Launches whose colours cannot reach the board fill the docks without eating anything.
DEAD_END = """([index, launches]) => {
  const level = PIXEL_CAMPAIGN[index], board = PixelEngine.boardFor(level);
  const queues = level.queues.map(queue => queue.slice()), path = [];
  const search = () => {
    if (path.length === launches) return true;
    for (let lane = 0; lane < queues.length; lane++) {
      const head = queues[lane][0];
      if (!head || board.accessible(head[0])) continue;
      queues[lane].shift(); path.push(lane);
      if (search()) return true;
      path.pop(); queues[lane].unshift(head);
    }
    return false;
  };
  return search() ? path : null;
}"""
BOX = "els => els.length ? (r => ({x: r.x, y: r.y, width: r.width, height: r.height}))(els[0].getBoundingClientRect()) : null"


def centre(box):
    return box["x"] + box["width"] / 2, box["y"] + box["height"] / 2


def session(browser, mobile, stars=0, seed=None, **options):
    context = browser.new_context(viewport={"width": 390, "height": 844} if mobile else {"width": 1280, "height": 900},
                                  is_mobile=mobile, has_touch=mobile, service_workers="block", **options)
    seed = dict(seed or {})
    if stars:
        seed["pixel-eaters-campaign-stars"] = json.dumps([3] * stars)
    if seed:
        # Seed storage once per tab, so a reload shows what the game itself saved.
        context.add_init_script("""(seed => {
          if (sessionStorage.getItem('check-seeded')) return;
          for (const [key, value] of Object.entries(seed)) localStorage.setItem(key, value);
          sessionStorage.setItem('check-seeded', '1');
        })(%s)""" % json.dumps(seed))
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.clock.install(time=initial)
    page.goto(url)
    page.clock.pause_at(initial + timedelta(minutes=1))
    return context, page, errors


def helpers_and_pause(browser):
    context, page, errors = session(browser, True)
    click = lambda selector: page.locator(selector).first.dispatch_event("click")
    count = lambda aid: page.locator(f'[data-aid="{aid}"]').get_attribute("data-count")
    click("#title-play")
    click("#play-now")
    expect(page.locator("#stage-title")).to_contain_text("1")
    assert [count(aid) for aid in ("slot", "shuffle", "pick", "hint")] == ["1", "1", "2", "3"]
    expect(page.locator("#feed-boost")).to_be_visible()
    # A hint marks one monster; a free pick launches from inside a queue and reserves its dock at once.
    click('[data-aid="hint"]')
    assert count("hint") == "2"
    expect(page.locator(".eater-button.hinted")).to_have_count(1)
    click('[data-aid="pick"]')
    expect(page.locator('[data-aid="pick"]')).to_have_attribute("aria-pressed", "true")
    page.locator(".eater-button:not(.front)").first.dispatch_event("click")
    expect(page.locator(".platform-space.reserved")).to_have_count(1)
    assert count("pick") == "1"
    page.clock.run_for(1000)
    # Boost lasts twenty seconds and every timer freezes while the pause sheet is open.
    click("#feed-boost")
    expect(page.locator("#feed-boost .boost-rate")).to_have_text("2×")
    expect(page.locator("#feed-boost .boost-time")).to_contain_text("20")
    page.clock.run_for(5000)
    expect(page.locator("#feed-boost .boost-time")).to_contain_text("15")
    progress = page.locator(".progress-box").inner_text()
    page.keyboard.press("p")
    expect(page.locator("dialog[data-kind=pause]")).to_be_visible()
    expect(page.locator("#resume")).to_be_focused()
    page.clock.run_for(8000)
    assert page.locator(".progress-box").inner_text() == progress
    click("#resume")
    expect(page.locator("dialog[data-kind=pause]")).to_be_hidden()
    expect(page.locator("#play-pause")).to_be_focused()
    page.clock.run_for(50)
    expect(page.locator("#feed-boost .boost-time")).to_contain_text("15")
    # Escape opens and closes the pause sheet; settings opened from it come back to it.
    page.keyboard.press("Escape")
    expect(page.locator("dialog[data-kind=pause]")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.locator("dialog[data-kind=pause]")).to_be_hidden()
    expect(page.locator("#play-pause")).to_be_focused()
    click("#play-pause")
    click("#pause-settings")
    expect(page.locator("dialog[data-kind=settings]")).to_be_visible()
    click("#settings-done")
    expect(page.locator("dialog[data-kind=pause]")).to_be_visible()
    click("#resume")
    page.clock.run_for(300)
    # Shuffle runs out after one use. With an empty bag and no coins it offers one more, and the round stays frozen.
    click('[data-aid="shuffle"]')
    assert count("shuffle") == "0"
    shuffle = page.locator('[data-aid="shuffle"]')
    expect(shuffle).to_have_class(empty)
    expect(shuffle.locator(".aid-count.is-buy")).to_have_count(1)
    expect(shuffle).to_be_enabled()
    page.clock.run_for(300)
    click('[data-aid="shuffle"]')
    expect(page.locator("dialog[data-kind=aid-offer]")).to_be_visible()
    expect(page.locator("#offer-buy")).to_be_disabled()
    expect(page.locator("#offer-store")).to_be_focused()
    left = page.locator("#feed-boost .boost-time").inner_text()
    page.clock.run_for(4000)
    expect(page.locator("#feed-boost .boost-time")).to_have_text(left)
    click("#close-offer")
    expect(page.locator("dialog[data-kind=aid-offer]")).to_be_hidden()
    assert count("shuffle") == "0"
    # Key 1 launches the first queue and the sixth dock opens once.
    moves = int(page.locator("#move-count").inner_text())
    page.keyboard.press("1")
    expect(page.locator("#move-count")).to_have_text(str(moves + 1))
    page.clock.run_for(1000)
    expect(page.locator(".platform-space.locked")).to_have_count(1)
    click('[data-aid="slot"]')
    expect(page.locator('[data-aid="slot"]')).to_have_class(empty)
    expect(page.locator(".platform-space.locked")).to_have_count(0)
    # Leaving the round lands on the map with its stop focused.
    click("#back")
    expect(page.locator("#map-screen")).to_be_visible()
    expect(page.locator('[data-campaign="0"]')).to_be_focused()
    # The title settings sheet hands focus back to the button that opened it.
    click("#map-title")
    page.locator("#title-settings").focus()
    page.keyboard.press("Enter")
    expect(page.locator("dialog[data-kind=settings]")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.locator("#title-settings")).to_be_focused()
    assert not errors, errors
    context.close()


def rescue_and_loss(browser):
    # Early rounds keep every colour reachable, so unlock a later island where dead ends exist.
    context, page, errors = session(browser, True, stars=25)
    click = lambda selector: page.locator(selector).first.dispatch_event("click")
    index, lanes = next((i, path) for i in range(26) if (path := page.evaluate(DEAD_END, [i, 6])))
    click("#title-play")
    page.locator(f'[data-campaign="{index}"]').scroll_into_view_if_needed()
    click(f'[data-campaign="{index}"]')
    for lane in lanes[:5]:
        click(f'[data-lane="{lane}"].front')
        page.clock.run_for(900)
    page.clock.run_for(1500)
    # Five sleeping monsters: the rescue offer adds the sixth dock and play goes on.
    expect(page.locator("dialog[data-kind=loss] .sheet-rescue")).to_be_visible()
    expect(page.locator("#recover")).to_be_focused()
    click("#recover")
    expect(page.locator("dialog[data-kind=loss]")).to_be_hidden()
    expect(page.locator(".platform-space.locked")).to_have_count(0)
    expect(page.locator('[data-aid="slot"]')).to_have_class(empty)
    click(f'[data-lane="{lanes[5]}"].front')
    page.clock.run_for(2500)
    # With the rescue spent, retry is the main action and leaving returns to the map.
    expect(page.locator("dialog[data-kind=loss]")).to_be_visible()
    expect(page.locator("#recover")).to_have_count(0)
    expect(page.locator("#retry")).to_be_focused()
    expect(page.locator("#retry")).to_have_class(re.compile(r"\bbtn-xl\b"))
    click("#quit")
    expect(page.locator(f'[data-campaign="{index}"]')).to_be_focused()
    assert not errors, errors
    context.close()


def finale_geometry_and_gallery(browser):
    context, page, errors = session(browser, False)
    click = lambda selector: page.locator(selector).first.dispatch_event("click")
    click("#title-play")
    click("#play-now")
    # The traveller leaves the real button and lands on the reserved dock, after any resize.
    for size in ({"width": 1280, "height": 900}, {"width": 844, "height": 390}, {"width": 390, "height": 844}):
        page.set_viewport_size(size)
        page.clock.run_for(300)
        dock = page.locator(".platform-space:not(.occupied):not(.reserved):not(.locked)").first
        anchor = centre(dock.locator(".dock-anchor").bounding_box())
        front = page.locator(".eater-button.front:enabled").first
        source = centre(front.bounding_box())
        front.dispatch_event("click")
        page.clock.run_for(16)
        start = centre(page.locator(".traveler").bounding_box())
        assert abs(start[0] - source[0]) < 3 and abs(start[1] - source[1]) < 12, (size, source, start)
        end = start
        for _ in range(300):
            box = page.locator(".traveler").evaluate_all(BOX)
            if not box:
                break
            end = centre(box)
            page.clock.run_for(8)
        assert abs(end[0] - anchor[0]) < 3 and abs(end[1] - anchor[1]) < 6, (size, anchor, end)
        page.clock.run_for(1200)
    page.set_viewport_size({"width": 1280, "height": 900})
    click("#back")
    # Ten logo taps must land inside ten seconds: ten spread wider, or nine, keep the map.
    for _ in range(5):
        click("#home-logo")
    page.clock.run_for(10_500)
    for _ in range(5):
        click("#home-logo")
    expect(page.locator("#map-screen")).to_be_visible()
    page.clock.run_for(10_500)
    for _ in range(9):
        click("#home-logo")
    expect(page.locator("#map-screen")).to_be_visible()
    click("#home-logo")
    expect(page.locator("html")).to_have_attribute("data-screen", "campaign-gallery")
    # The continuous grid returns to the same card, scrolled where the player left it.
    card = page.locator(".gal-grid .level-card").nth(27)
    card.scroll_into_view_if_needed()
    stage = card.get_attribute("data-campaign")
    scroll = page.evaluate("scrollY")
    assert scroll > 0
    card.click()
    expect(page.locator(".arena")).to_be_visible()
    click("#back")
    page.clock.run_for(50)
    expect(page.locator(f'[data-campaign="{stage}"]')).to_be_focused()
    expect(page.locator(f'[data-campaign="{stage}"]')).to_be_in_viewport()
    assert abs(page.evaluate("scrollY") - scroll) < 4
    # The finale keeps one platform, no helpers and its sudden-death loss. The gallery's challenges tab reaches it.
    click("#tab-challenges")
    expect(page.locator("html")).to_have_attribute("data-screen", "levels")
    last = page.evaluate("PIXEL_LEVELS.length")
    page.locator("#level-search").fill(str(last))
    click(".level-card")
    expect(page.locator(".arena.strict-mode")).to_be_visible()
    expect(page.locator(".platform-space:not([hidden])")).to_have_count(1)
    expect(page.locator("[data-aid]")).to_have_count(0)
    expect(page.locator("#feed-boost")).to_be_hidden()
    right = page.evaluate(f"PIXEL_LEVELS[{last - 1}].solution[0]")
    wrong = next(lane for lane in range(4) if lane != right and page.locator(f'[data-lane="{lane}"].front').count())
    click(f'[data-lane="{wrong}"].front')
    for _ in range(40):
        page.clock.run_for(500)
        if page.locator("dialog[data-kind=loss]").is_visible():
            break
    expect(page.locator("dialog[data-kind=loss]")).to_be_visible()
    expect(page.locator("#recover")).to_have_count(0)
    expect(page.locator("#retry")).to_be_focused()
    click("#quit")
    expect(page.locator("#level-search")).to_have_value(str(last))
    assert not errors, errors
    context.close()


def win_and_reveal(browser, motion):
    context, page, errors = session(browser, True, reduced_motion="no-preference" if motion else "reduce")
    click = lambda selector: page.locator(selector).first.dispatch_event("click")
    click("#title-play")
    fog = page.locator(".map-fog").bounding_box()
    click("#play-now")
    for lane in page.evaluate("PIXEL_CAMPAIGN[0].solution"):
        click(f".front[data-lane='{lane}']")
        for _ in range(40):
            page.clock.run_for(1500)
            if not page.locator(".platform-space.occupied,.platform-space.reserved").count():
                break
    page.clock.run_for(3000)
    # The win sheet shows the original picture and offers the next round first.
    expect(page.locator("dialog[data-kind=win]")).to_be_visible()
    expect(page.locator("#win-image")).to_have_attribute("src", re.compile(r"assets/campaign/01-"))
    expect(page.locator("#next")).to_be_focused()
    expect(page.locator(".win-reward")).to_contain_text("+50")
    click("#quit")
    expect(page.locator("#map-coins .coins-num")).to_have_text("50")
    assert page.evaluate("localStorage.getItem('pixel-eaters-coins')") == "50"
    # Back on the map round 7 comes out of the fog, animated only when motion is allowed; the fog itself stays put.
    expect(page.locator('[data-campaign="6"]')).to_be_disabled()
    expect(page.locator('[data-campaign="1"]')).to_be_enabled()
    revealed = page.locator(".trail-stop.revealed")
    expect(revealed).to_have_count(1)
    expect(revealed.locator('[data-campaign="6"]')).to_have_count(1)
    animated = revealed.evaluate("stop => stop.getAnimations().length")
    assert bool(animated) == motion, (motion, animated)
    after = page.locator(".map-fog").bounding_box()
    assert abs(after["y"] - fog["y"]) < 2 and abs(after["height"] - fog["height"]) < 2, (fog, after)
    assert not errors, errors
    context.close()


def economy(browser):
    context, page, errors = session(browser, True, seed={"pixel-eaters-coins": "1000"})
    click = lambda selector: page.locator(selector).first.dispatch_event("click")
    bag = lambda: json.loads(page.evaluate("localStorage.getItem('pixel-eaters-aid-bag')") or "{}")
    expect(page.locator("#title-coins .coins-num")).to_have_text("1,000")
    # The profile keeps the player's name.
    click("#title-profile")
    expect(page.locator("dialog[data-kind=profile]")).to_be_visible()
    page.locator("#profile-name").fill("سارة الطويلة")
    click("#profile-done")
    expect(page.locator("#title-profile")).to_contain_text("سارة الطويلة")
    # Coin packs are free in this build; helper packs cost coins and fill the bag.
    click("#title-coins")
    expect(page.locator("dialog[data-kind=store]")).to_be_visible()
    click('[data-buy="aid-pick"]')
    expect(page.locator("#store-coins .coins-num")).to_have_text("700")
    click('[data-buy="coins-10k"]')
    expect(page.locator("#store-coins .coins-num")).to_have_text("10,700")
    assert bag()["pick"] == 3, bag()
    click("#close-store")
    expect(page.locator("#title-coins .coins-num")).to_have_text("10,700")
    # The round's own picks go first, then the bag. A pick taken from the bag but never launched goes back to it.
    click("#title-play")
    click("#play-now")
    pick = page.locator('[data-aid="pick"]')
    for left in ("1", "0"):
        click('[data-aid="pick"]')
        page.locator(".eater-button:not(.front):enabled").first.dispatch_event("click")
        expect(pick).to_have_attribute("data-count", left)
        page.clock.run_for(1500)
    expect(pick.locator(".aid-count.is-bag")).to_have_text("3")
    click('[data-aid="pick"]')
    expect(pick).to_have_attribute("aria-pressed", "true")
    assert bag()["pick"] == 2, bag()
    click("#back")
    expect(page.locator("#map-screen")).to_be_visible()
    assert bag()["pick"] == 3, bag()
    # With the bag empty, a spent helper sells one more for 100 coins and is used at once.
    click("#play-now")
    click('[data-aid="shuffle"]')
    page.clock.run_for(300)
    shuffle = page.locator('[data-aid="shuffle"]')
    expect(shuffle.locator(".aid-count.is-buy")).to_have_count(1)
    moves = page.locator("#move-count").inner_text()
    click('[data-aid="shuffle"]')
    expect(page.locator("dialog[data-kind=aid-offer]")).to_be_visible()
    expect(page.locator("#offer-buy")).to_be_focused()
    click("#offer-buy")
    expect(page.locator("dialog[data-kind=aid-offer]")).to_be_hidden()
    expect(page.locator("#hud-coins .coins-num")).to_have_text("10,600")
    expect(shuffle).to_have_attribute("data-count", "0")
    expect(page.locator("#move-count")).to_have_text(moves)
    assert page.evaluate("localStorage.getItem('pixel-eaters-coins')") == "10600"
    click("#back")
    page.reload()
    expect(page.locator("#title-coins .coins-num")).to_have_text("10,600")
    expect(page.locator("#title-profile")).to_contain_text("سارة الطويلة")
    assert bag() == {"hint": 0, "pick": 3, "shuffle": 0}, bag()
    assert not errors, errors
    context.close()


def star_gate(browser):
    # Round 11 opens only once rounds 1-10 hold 25 of their 30 stars. Until then the play key replays the weakest of them.
    context, page, errors = session(browser, False, seed={"pixel-eaters-campaign-stars": json.dumps([2] * 10)})
    click = lambda selector: page.locator(selector).first.dispatch_event("click")
    click("#title-play")
    expect(page.locator('[data-campaign="10"]')).to_be_disabled()
    gate = page.locator(".trail-stop.is-gate")
    expect(gate).to_have_count(1)
    expect(gate.locator('[data-campaign="10"]')).to_have_count(1)
    expect(gate.locator(".stop-gate")).to_contain_text("20 / 25")
    expect(page.locator('[data-campaign="9"]')).to_be_enabled()
    click("#play-now")
    expect(page.locator("#stage-title")).to_contain_text("10")
    click("#back")
    page.evaluate("localStorage.setItem('pixel-eaters-campaign-stars', JSON.stringify([3, 3, 3, 3, 3, 2, 2, 2, 2, 2]))")
    page.reload()
    click("#title-play")
    expect(page.locator('[data-campaign="10"]')).to_be_enabled()
    expect(page.locator(".trail-stop.is-gate")).to_have_count(0)
    click("#play-now")
    expect(page.locator("#stage-title")).to_contain_text("11")
    assert not errors, errors
    context.close()


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
    helpers_and_pause(browser)
    rescue_and_loss(browser)
    finale_geometry_and_gallery(browser)
    win_and_reveal(browser, True)
    win_and_reveal(browser, False)
    economy(browser)
    star_gate(browser)
    version = browser.version
    browser.close()
print("Helpers, boost, pause, keys, focus return, rescue, finale, launch geometry, reveal, gallery return, coins, store, bag,"
      " profile and star gate passed", version)
