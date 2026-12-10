"""Compile the main stages from the lossless PNG artwork and its ordered catalog."""
import base64
import io
import json
import re
import subprocess
import tempfile
from pathlib import Path

from PIL import Image
from campaign_quality import check_artwork, minimum_gap, MIN_COLOR_DISTANCE

ROOT = Path(__file__).resolve().parent.parent
ART = ROOT / "assets" / "campaign"


def read_stage(entry, number):
    code = entry["code"]
    if not re.fullmatch(r"[0-9]+-[a-z0-9-]+", code) or int(code.split("-")[0]) != number:
        raise ValueError(f"Stage {number} needs an ordered, unique code: {code}")
    side = entry.get("side", 36)
    with Image.open(ART / f"{code}.png") as source:
        rgba = source.convert("RGBA")
        if rgba.getchannel("A").getextrema() != (255, 255):
            raise ValueError(f"{code}: every pixel must be opaque")
        artwork = rgba.convert("RGB")
    if artwork.width != artwork.height or artwork.width % side:
        raise ValueError(f"{code}: expected a square integer enlargement of {side} × {side}")
    native = artwork.resize((side, side), Image.Resampling.NEAREST)
    if artwork.tobytes() != native.resize(artwork.size, Image.Resampling.NEAREST).tobytes():
        raise ValueError(f"{code}: mixed colors inside a grid cell")
    colors = entry["colors"]
    palette = {bytes.fromhex(color[1:]): i for i, color in enumerate(colors, 1)}
    rgb = native.tobytes()
    cells = [palette.get(rgb[i:i + 3]) for i in range(0, len(rgb), 3)]
    if set(cells) != set(range(1, len(colors) + 1)) or len(colors) > 255:
        raise ValueError(f"{code}: the palette and artwork must use the same colors")
    thumb = io.BytesIO()
    native.save(thumb, "PNG", optimize=True)
    return dict(code=code, name=entry["name"], category=entry["category"], w=side, h=side,
                colors=colors, cells=cells, thumb=base64.b64encode(thumb.getvalue()).decode())


def main():
    catalog = json.loads((ART / "catalog.json").read_text(encoding="utf8"))
    artwork = [read_stage(entry, number) for number, entry in enumerate(catalog, 1)]
    # Check both the PNG and the colors actually shared by the canvas and eaters.
    inspect = """
      global.window = {};
      require('./js/artwork.js');
      const {campaignDifficulty} = require('./js/engine.js');
      const catalog = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
      console.log(JSON.stringify(catalog.map((stage, index) => [
        campaignDifficulty(index + 1), stage.colors.map(window.PixelArtwork.vividColor)
      ])));
    """
    display = subprocess.check_output(["node", "-e", inspect], cwd=ROOT,
                                      input=json.dumps(catalog), text=True)
    for stage, (difficulty, colors) in zip(artwork, json.loads(display), strict=True):
        check_artwork(stage, difficulty)
        if minimum_gap(colors) < MIN_COLOR_DISTANCE:
            raise ValueError(f"{stage['code']}: two rendered colors are too close")
    with tempfile.TemporaryDirectory() as directory:
        compiled = Path(directory) / "campaign.js"
        data = Path(directory) / "artwork.json"
        data.write_text(json.dumps(artwork), encoding="utf8")
        subprocess.run(["node", ROOT / "tools/prepare-campaign.js", data, compiled], check=True)
        (ROOT / "js/campaign.js").write_bytes(compiled.read_bytes())


if __name__ == "__main__":
    main()
