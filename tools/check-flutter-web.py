"""Exercise the compiled Flutter web bundle in an isolated Chromium profile."""
import argparse
import base64
import functools
import json
import os
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument("--previews", action="store_true")
args = parser.parse_args()


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(QuietHandler, directory=ROOT / "flutter_app/build/web"))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}"
stage = json.loads((ROOT / "flutter_app/assets/data/levels.json").read_text(encoding="utf-8"))["campaign"][0]
png = base64.b64encode((ROOT / f"assets/campaign/{stage['code']}.png").read_bytes()).decode()
read_save = """async () => {
  const req=indexedDB.open('pixel-eaters-flutter');
  const db=await new Promise((yes,no)=>{req.onsuccess=()=>yes(req.result);req.onerror=no;});
  const get=db.transaction('player').objectStore('player').get('v1');
  return await new Promise((yes,no)=>{get.onsuccess=()=>{db.close();yes(JSON.parse(get.result));};get.onerror=no;});
}"""
try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
        for mobile, dark in [(True, False), (False, True)]:
            size = {"width":390,"height":844} if mobile else {"width":1280,"height":800}
            context=browser.new_context(viewport=size,has_touch=mobile,is_mobile=mobile)
            page=context.new_page()
            errors=[]
            page.on("pageerror",lambda exc:errors.append(str(exc)))
            page.route("**/fixture",lambda r:r.fulfill(body="<html></html>",content_type="text/html"))
            page.goto(url+"/fixture")
            page.evaluate("""async ([level,png,dark])=>{
              localStorage.setItem('pixel-eaters-coins','450');
              localStorage.setItem('pixel-eaters-campaign-stars',JSON.stringify(Array(53).fill(3)));
              localStorage.setItem('pixel-eaters-theme',dark?'dark':'light');
              const open=indexedDB.open('pixel-eaters-custom',1);
              open.onupgradeneeded=()=>open.result.createObjectStore('levels',{keyPath:'id'}).createIndex('slot','slot',{unique:true});
              const db=await new Promise((yes,no)=>{open.onsuccess=()=>yes(open.result);open.onerror=no;});
              const tx=db.transaction('levels','readwrite');
              tx.objectStore('levels').put({id:'test41',createdAt:123,name:'Sample',slot:40,stars:2,level,original:new Blob([Uint8Array.from(atob(png),ch=>ch.charCodeAt(0))],{type:'image/png'})});
              await new Promise((yes,no)=>{tx.oncomplete=yes;tx.onabort=no;});db.close();
            }""",[stage,png,dark])
            page.goto(url,wait_until="networkidle")
            def enable():
                node=page.locator("flt-semantics-placeholder")
                if node.count():
                    node.evaluate("el=>el.click()")
            enable()
            def button(name):return page.get_by_role("button",name=name,exact=False).first
            def shot(screen):
                if args.previews:
                    name="mobile-light" if mobile else "desktop-dark"
                    page.screenshot(path=ROOT/f"previews/flutter-{name}-{screen}.png")
            page.wait_for_function("document.querySelector('flutter-view') !== null")
            try:
                button("العب الآن").wait_for(timeout=7000)
            except Exception:
                print(page.locator("body").aria_snapshot(),errors,flush=True)
                print(page.evaluate("document.querySelector('flutter-view')?.innerHTML.slice(-1300)"),flush=True)
                page.screenshot(path=ROOT.parent.parent/"outputs/flutter-web-diagnostic.png")
                raise
            saved=page.evaluate(read_save)
            assert saved["coins"]==450 and len(saved["stars"])==53 and saved["custom"][0]["original"]==png
            page.wait_for_timeout(600)
            shot("home")
            button("العب الآن").click()
            button("المرحلة 54").wait_for()
            page.wait_for_timeout(500)
            shot("map")
            button("العب الآن").click()
            button("إيقاف مؤقت").wait_for()
            page.mouse.move(3, 3)
            page.wait_for_timeout(650)
            shot("play")
            button("إيقاف مؤقت").click()
            button("متابعة اللعب").wait_for()
            page.wait_for_timeout(300)
            shot("pause")
            button("متابعة اللعب").click()
            page.reload(wait_until="networkidle")
            enable()
            button("العب الآن").wait_for()
            for _ in range(10):button("Pixel Eaters").click()
            button("جولة عشوائية").wait_for()
            page.wait_for_timeout(400)
            shot("gallery")
            assert page.evaluate(read_save)["stars"]==saved["stars"]
            assert not errors, errors
            print(f"PASS {size} dark={dark} migration of stars, coins and original Blob, map, play, pause, gallery and persistence",flush=True)
            context.close()
        browser.close()
finally:
    server.shutdown()
