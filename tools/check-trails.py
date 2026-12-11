"""Exercise map progress, gallery practice and personal storage with real browser input."""
import argparse
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1]
art = root / "assets/campaign/01-ice-chick.png"
parser = argparse.ArgumentParser()
parser.add_argument("url", nargs="?", default="http://127.0.0.1:3000/")
parser.add_argument("--previews", action="store_true")
args = parser.parse_args()


def clear_round(page, index):
    # Advance display frames virtually, one solution move at a time.
    page.clock.install()
    for lane in page.evaluate(f"PIXEL_CAMPAIGN[{index}].solution"):
        page.locator(f".front[data-lane='{lane}']").dispatch_event("click")
        for _ in range(40):
            page.clock.fast_forward(1500)
            if not page.locator(".platform-space.occupied,.platform-space.reserved").count():
                break
    expect(page.locator("dialog[data-kind=win]")).to_be_visible()


def run(browser, mobile):
    ctx = browser.new_context(viewport={"width": 390 if mobile else 1280, "height": 844 if mobile else 900},
                              is_mobile=mobile, has_touch=mobile, reduced_motion="reduce", service_workers="block")
    p = ctx.new_page()
    errors = []
    p.on("pageerror", lambda error: errors.append(str(error)))
    p.goto(args.url)
    def press(sel):
        if mobile: p.locator(sel).tap()
        else: p.locator(sel).click()
    def snap(name):
        if args.previews:
            from io import BytesIO
            from PIL import Image
            p.evaluate("document.fonts.ready")
            p.wait_for_timeout(300)
            Image.open(BytesIO(p.screenshot())).save(root / f"previews/{name}-{'mobile' if mobile else 'desktop'}.webp", quality=90)
    press("#title-settings")
    p.locator('[data-setting=language][value=%s]' % ("ar" if mobile else "en")).check()
    p.locator('[data-setting=theme][value=%s]' % ("light" if mobile else "dark")).check()
    press("#close-settings")
    press("#title-play")
    expect(p.locator("[data-campaign]")).to_have_count(6)
    for i in range(6): expect(p.locator(f'[data-campaign="{i}"]')).to_be_in_viewport()
    expect(p.locator(".trail-mist")).to_be_in_viewport()
    snap("campaign")
    press("#play-now")
    clear_round(p, 0)
    press("#quit")
    expect(p.locator('[data-campaign="6"]')).to_be_disabled()
    press("#map-title")
    for _ in range(9): press("#title-logo")
    expect(p.locator("#title-logo")).to_be_visible()
    press("#title-logo")
    if p.locator("#filter-toggle").is_visible(): press("#filter-toggle")
    p.locator("#order").select_option("numberDown")
    p.locator("#level-search").fill("3")
    before=p.evaluate("localStorage.getItem('pixel-eaters-campaign-stars')")
    press('[data-campaign="2"]')
    clear_round(p, 2)
    press("#quit")
    expect(p.locator("#level-search")).to_have_value("3")
    expect(p.locator("#order")).to_have_value("numberDown")
    assert p.evaluate("localStorage.getItem('pixel-eaters-campaign-stars')")==before
    press("#gallery-home"); press("#title-play")
    expect(p.locator('[data-campaign="2"]')).to_be_disabled()
    for count in (53,100):
        p.evaluate("n=>localStorage.setItem('pixel-eaters-campaign-stars',JSON.stringify(Array(n).fill(3)))",count)
        p.reload(); press("#title-play")
        target=min(count,99)
        expect(p.locator(f'[data-campaign="{target}"]')).to_be_in_viewport()
        snap(f"map-{count}")
        press("#play-now"); expect(p.locator("#stage-title")).to_contain_text(str(target+1))
        if count==53: snap("round-54")
        press("#back")
        press(f'[data-campaign="{target-1}"]'); press("#back")
        expect(p.locator(f'[data-campaign="{target}"]')).to_be_enabled()
        # Challenges have no entry on the map for now.
        expect(p.locator("#home-challenges, #home-map-toggle")).to_have_count(0)
    press("#map-title"); press("#title-community")
    # Scroll past cloud banks and create in a previously unreachable chunk.
    p.locator(".trail-scroll").evaluate("e=>e.scrollTop=0")
    slot=40
    empty=p.locator(f'[data-create-round="{slot}"]')
    empty.scroll_into_view_if_needed()
    press(f'[data-create-round="{slot}"]')
    p.locator('[name=picture]').set_input_files(art)
    p.locator('[name=stageName]').fill("Orchard")
    snap("editor")
    press("#save-custom")
    node=p.locator("[data-map-round]")
    expect(node).to_have_attribute("data-slot",str(slot))
    ident=node.get_attribute("data-custom-id")
    def record():
        return p.evaluate("""async id=>{const e=(await PixelCustomStore.all()).find(e=>e.id===id);
        return [e.id,e.slot,e.name,e.level.pixels,e.original.size,e.level.targetDifficulty]}""",ident)
    original=record()
    press("[data-map-round]"); press("#back"); expect(node).to_be_in_viewport()
    # Move vertically while pressed. Native touch scrolling uses CDP touch events.
    def gesture(drag):
        node.scroll_into_view_if_needed()
        box=node.bounding_box(); x,y=box["x"]+24,box["y"]+23
        if mobile:
            c=ctx.new_cdp_session(p)
            c.send("Input.dispatchTouchEvent",{"type":"touchStart","touchPoints":[{"x":x,"y":y}]})
            if drag:
                for delta in (12,28,56,85):
                    c.send("Input.dispatchTouchEvent",{"type":"touchMove","touchPoints":[{"x":x,"y":y+delta}]})
            p.wait_for_timeout(700)
            c.send("Input.dispatchTouchEvent",{"type":"touchEnd","touchPoints":[]}); c.detach()
        else:
            p.mouse.move(x,y);p.mouse.down()
            if drag: p.mouse.move(x,y+85,steps=8)
            p.wait_for_timeout(700);p.mouse.up()
    gesture(True)
    expect(p.locator("dialog")).not_to_be_visible();expect(node).to_be_attached()
    gesture(False)
    expect(p.locator("[name=stageName]")).to_have_value("Orchard")
    p.locator("[name=stageName]").fill("Discard");press("#close-custom")
    assert record()==original
    node.scroll_into_view_if_needed()
    p.locator("[data-edit-id]").focus();p.keyboard.press("Enter")
    p.locator("[name=stageName]").fill("Grove");p.locator("[name=difficulty]").fill("44")
    # Simulate quota failure at the storage boundary, then retry unchanged.
    p.evaluate("() => {window.beforeEdit=PixelCustomStore.edit;PixelCustomStore.edit=async()=>{throw new DOMException('Full','QuotaExceededError')}}")
    press("#save-custom");expect(p.locator("#round-form [role=status]")).not_to_be_empty()
    assert record()==original
    p.evaluate("() => {PixelCustomStore.edit=window.beforeEdit}");press("#save-custom")
    expect(p.locator("dialog")).not_to_be_visible()
    expect(node).to_be_in_viewport()
    updated=record()
    assert updated[:2]==original[:2] and updated[2]=="Grove" and updated[-1]==44 and updated[-2]==original[-2]
    p.reload();press("#title-community");expect(node).to_be_in_viewport()
    assert record()==updated
    press("[data-map-round]");press("#back")
    # A record written under the original v1 schema, without a slot.
    p.evaluate("""async()=>{const [e]=await PixelCustomStore.all();delete e.slot;e.id='legacy';e.name='Legacy';delete e.level.extractionVersion;await PixelCustomStore.add(e)}""")
    p.reload();press("#title-community");press("#home-gallery")
    press('[data-custom-id="legacy"]');press("#back")
    press('[data-edit-id="legacy"]');p.locator("[name=stageName]").fill("Legacy II");press("#save-custom")
    press('[data-place-id="legacy"]');p.locator('[name=mapRound]').fill("81");press("dialog [type=submit]")
    press("#gallery-home");press("#title-community");expect(p.locator('[data-slot="80"]')).to_be_in_viewport()
    press("#map-title")
    for _ in range(10): press("#title-logo")
    expect(p.locator("#tab-campaign")).to_have_attribute("aria-pressed","true");snap("gallery")
    press("#tab-challenges");expect(p.locator("html")).to_have_attribute("data-screen","levels");snap("challenges")
    assert not errors, errors
    ctx.close()


with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
    for mobile in (False,True): run(browser,mobile)
    print("Passed map progression, practice wins, replay, personal gestures, storage rollback, legacy placement and gallery return",browser.version)
    browser.close()
