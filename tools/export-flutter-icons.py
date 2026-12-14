"""Resize the game's approved application icon to each platform template size."""
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / "flutter_app"
source = Image.open(ROOT / "assets/icons/icon-512.png").convert("RGBA")


def save(target, size, opaque=False):
    icon = source.resize((size, size), Image.Resampling.LANCZOS)
    if opaque:
        background = Image.new("RGB", icon.size, "#e9dafa")
        background.paste(icon, mask=icon.getchannel("A"))
        icon = background
    icon.save(target)


for density, size in zip(("mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"), (48, 72, 96, 144, 192)):
    save(APP / f"android/app/src/main/res/mipmap-{density}/ic_launcher.png", size)
for size in (192, 512):
    for prefix in ("Icon-", "Icon-maskable-"):
        save(APP / f"web/icons/{prefix}{size}.png", size, opaque="maskable" in prefix)
save(APP / "web/favicon.png", 32)
ios = APP / "ios/Runner/Assets.xcassets/AppIcon.appiconset"
for entry in json.loads((ios / "Contents.json").read_text())["images"]:
    size = float(entry["size"].split("x")[0]) * int(entry["scale"].strip("x"))
    save(ios / entry["filename"], int(size), opaque=True)
