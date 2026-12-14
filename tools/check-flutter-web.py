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
parser.add_argument("--url", help="Verify a deployed URL in an isolated browser profile")
parser.add_argument("--pages", action="store_true", help="Serve under the repository path")
args = parser.parse_args()
prefix = "/Pixel-Eaters-Test/" if args.pages else "/"


class QuietHandler(SimpleHTTPRequestHandler):
    def do_GET(self):
        if not self.path.startswith(prefix):
            self.send_error(404)
            return
        self.path = "/" + self.path[len(prefix):]
        super().do_GET()

    def log_message(self, *args):
        pass


server = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(QuietHandler, directory=ROOT / "flutter_app/build/web"))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = args.url.rstrip("/") + "/" if args.url else f"http://127.0.0.1:{server.server_port}{prefix}"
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
            page.on("pageerror",lambda exc:errors.append((str(exc),exc.stack[:650])))
            page.on("requestfailed",lambda req:print(req.url, req.failure,flush=True))
            page.on("console",lambda m:print(m.text[:400],flush=True) if m.type=="error" or "Audio" in m.text else None)
            page.route("**/fixture",lambda r:r.fulfill(body="<html></html>",content_type="text/html"))
            page.add_init_script("""
              window.plays=0;
              const audio=HTMLMediaElement.prototype.play;
              HTMLMediaElement.prototype.play=function(){
                return audio.call(this).then(v=>{window.plays++;return v;});
              };
              const start=AudioBufferSourceNode.prototype.start;
              AudioBufferSourceNode.prototype.start=function(...args){
                const result=start.apply(this,args);window.plays++;return result;
              };
            """)
            page.goto(url+"fixture")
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
            page.goto(url,wait_until="domcontentloaded",timeout=60000)
            def enable():
                node=page.locator("flt-semantics-placeholder")
                if node.count():
                    node.evaluate("el=>el.click()")
            enable()
            def button(name):return page.get_by_role("button",name=name,exact=False).first
            def shot(screen):
                if args.previews:
                    name="mobile-light" if mobile else "desktop-dark"
                    dest=ROOT.parent.parent/"outputs" if args.url else ROOT/"previews"
                    page.screenshot(path=dest/f"flutter-{name}-{screen}.png")
            page.wait_for_function("document.querySelector('flutter-view') !== null")
            try:
                button("العب الآن").wait_for(timeout=60000)
            except Exception:
                print(page.locator("body").aria_snapshot(),errors,flush=True)
                print(page.evaluate("document.querySelector('flutter-view')?.innerHTML.slice(-1300)"),flush=True)
                page.screenshot(path=ROOT.parent.parent/"outputs/flutter-web-diagnostic.png")
                raise
            saved=page.evaluate(read_save)
            assert saved["coins"]==450 and len(saved["stars"])==53 and saved["custom"][0]["original"]==png
            page.wait_for_timeout(600)
            shot("home")
            def press(node):
                node.tap() if mobile else node.click()
            def open_with_audio(name):
                before=page.evaluate("window.plays")
                press(button(name))
                page.wait_for_function("n=>window.plays > n",arg=before,timeout=8000)
                page.wait_for_timeout(350)
            def close_sheet():
                page.keyboard.press("Escape")
                page.wait_for_timeout(500)
            for label in ["الملف الشخصي","المتجر"]:
                open_with_audio(label)
                close_sheet()
            button("العب الآن").click()
            button("المرحلة 54").wait_for()
            page.wait_for_timeout(500)
            shot("map")
            button("العب الآن").click()
            button("إيقاف مؤقت").wait_for()
            page.mouse.move(3, 3)
            page.wait_for_timeout(650)
            shot("play")
            open_with_audio("العملات")
            buy=page.get_by_role("button",name="شراء",exact=True)
            press(buy.first)
            def verify_balance(amount):
                for _ in range(50):
                    snapshot=page.locator("body").aria_snapshot()
                    if str(amount) in snapshot and page.evaluate(read_save)["coins"]==amount:
                        return
                    page.wait_for_timeout(100)
                page.screenshot(path=ROOT.parent.parent/"outputs/shop-diagnostic.png")
                raise AssertionError((amount,page.evaluate(read_save)["coins"],snapshot[:900]))
            verify_balance(10450)
            press(buy.nth(4))
            verify_balance(10050)
            assert page.evaluate(read_save)["bag"]["hint"]==5
            close_sheet()
            button("10050").wait_for()
            for _ in range(4):
                press(button("تلميح"))
                page.wait_for_timeout(320)
            assert page.evaluate(read_save)["bag"]["hint"]==4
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
            data=page.evaluate(read_save)
            assert data["stars"]==saved["stars"] and data["coins"]==10050 and data["bag"]["hint"]==4
            assert page.evaluate("localStorage.getItem('pixel-eaters-coins')")=="450"
            page.wait_for_function("navigator.serviceWorker.controller != null")
            context.set_offline(True)
            page.reload(wait_until="domcontentloaded")
            press(button("العب الآن"))
            button("المرحلة 54").wait_for()
            press(button("العب الآن"))
            button("إيقاف مؤقت").wait_for()
            assert page.evaluate(read_save)["custom"][0]["original"]==png
            assert not errors, errors
            print(f"PASS {size} dark={dark} migration of stars, coins and original Blob, map, tap sounds, store, hints, pause, gallery, offline and persistence",flush=True)
            context.close()
        browser.close()
finally:
    server.shutdown()
