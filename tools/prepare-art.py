"""Prepare art from unpacked OpenMoji 15.1.0 and Twemoji 15.1.0 archives."""
import base64
import colorsys
import io
import json
import random
import re
import shutil
import sys
from collections import Counter, defaultdict
from pathlib import Path
from PIL import Image

openmoji, twemoji, output, temporary = map(Path, sys.argv[1:])
data = json.loads((openmoji / 'data/openmoji.json').read_text())
groups = {
    'animals-nature': 'nature', 'food-drink': 'food', 'travel-places': 'places',
    'objects': 'objects', 'activities': 'activities', 'smileys-emotion': 'faces',
    'people-body': 'fantasy', 'symbols': 'shapes',
}
extras = {
    'animals-nature': 'nature', 'gardening': 'nature', 'food-drink': 'food',
    'travel-places': 'places', 'climate-environment': 'places',
    'objects': 'objects', 'technology': 'objects',
}
exclude = re.compile(r'clock|o’clock|button|skin tone|\bfacing right\b|^red |^blue |^green |^yellow |^black |^white |^brown |^orange |^purple |^pink ', re.I)
fantasy = re.compile(r'^(elf|fairy|genie|merperson|mage|vampire|zombie|troll|superhero|supervillain|ninja|detective|astronaut|scientist|artist|firefighter|farmer|cook|mechanic|judge|pilot|singer|clown face|person fencing|person juggling)$')
starter = ['1F353', '1F984', '1F980', '1F349', '1F988', '1F680', '1F355', '1F422',
           '1F335', '1F3B8', '1F381', '1F3F0', '1F989', '1F6F8', '1F370', '1F41D']
featured = {
    '1F916': 'fantasy', '1F47E': 'fantasy', '1F47B': 'fantasy', '1F479': 'fantasy',
    '1F47A': 'fantasy', '1F480': 'fantasy', '1F921': 'fantasy', '1F47D': 'fantasy',
    '1F3C4': 'activities', '1F3C2': 'activities', '1F6A3': 'activities', '1F6B4': 'activities',
    '1F9D7': 'activities', '1F938': 'activities', '1F939': 'fantasy', '1F3CC-FE0F': 'activities',
    'E184': 'activities', 'E189': 'activities', 'E185': 'fantasy', 'E09C': 'places',
    'E09D': 'places', 'E09E': 'places', 'E09F': 'places', 'E0B1': 'objects',
    'E30C': 'objects', 'E30F': 'objects', 'E325': 'objects', 'E326': 'objects',
    'E328': 'objects', 'E329': 'objects', 'E098': 'places', 'E309': 'objects',
    '2B21-FE0F-200D-1F308': 'shapes',
}
variants = re.compile(
    r'^oncoming |^globe showing |^sun behind (large|small)|^nuclear worker |^polar explorer |'
    r'^airplane (arrival|departure)$|^cityscape at dusk$|^(first|last) quarter moon|^.*(waxing|waning) |'
    r'^.*moon face$|^new moon$|^foggy$|^snowman without snow$|^hourglass done$|^tram car$|'
    r'^horizontal traffic light$|^umbrella with rain drops$|^umbrella on ground$|^nuclear power plant ruin$|'
    r'^floating ice broken$|^ice shelf melting$|^gardener (man|woman)$|^front-facing baby chick$|'
    r'^.*(cow|cat|dog|horse|mouse|pig|rabbit|tiger|dragon|monkey) face$|^pig nose$|'
    r'^service dog$|^large blue diamond$|^small (blue|orange) diamond$|^[23](nd|rd) place medal$|'
    r'^upsid[e]-down face$|^grinning face with (big|smiling) eyes$|^grinning squinting face$|'
    r'^kissing face with |^smiling face with smiling eyes$|^squinting face with tongue$'
)
names = set()
picks = []
face_count = 0
for entry in data:
    group, sub, code, name = (entry[key] for key in ('group', 'subgroups', 'hexcode', 'annotation'))
    if entry['skintone'] or exclude.search(name) or variants.search(name) or name.casefold() in names:
        continue
    category = groups.get(group)
    if group == 'extras-openmoji':
        category = extras.get(sub)
    category = featured.get(code, category)
    if not category:
        continue
    if group == 'travel-places' and sub == 'time' and code not in {'231A', '23F3', '23F0', '231B'}:
        continue
    if category == 'fantasy' and code not in featured and not fantasy.match(name):
        continue
    if category == 'faces':
        if face_count >= 45 or sub == 'heart' or sub == 'cat-face':
            continue
        face_count += 1
    if category == 'shapes' and sub not in {'geometric', 'other-symbol', 'zodiac'}:
        continue
    if name in {'spouting-orca', 'champignon white', 'half orange fruit', 'cloud with lightning and rain',
                'small airplane', 'locomotive', 'railway car', 'foggy mountain', 'plastic bottle'}:
        continue
    tw_code = '-'.join(f'{int(part, 16):x}' for part in code.split('-'))
    path = twemoji / 'assets/72x72' / f'{tw_code}.png'
    if not path.exists():
        path = twemoji / 'assets/72x72' / f'{tw_code.replace("-fe0f", "")}.png'
    source = 'twemoji'
    if not path.exists():
        source = 'openmoji'
        path = openmoji / 'color/72x72' / f'{code}.png'
    if path.exists():
        names.add(name.casefold())
        picks.append((code, name, category, source, path))

first = [next(item for item in picks if item[0] == code) for code in starter]
rest = [item for item in picks if item[0] not in starter and item[0] not in featured]
random.Random(907).shuffle(rest)
for offset, item in enumerate(item for item in picks if item[0] in featured):
    rest.insert(min(len(rest), 19 + 29 * offset), item)
rows = []
for index, (code, name, category, source, path) in enumerate((first + rest)[:1000]):
    image = Image.open(path).convert('RGBA')
    image = image.crop(image.getchannel('A').point(lambda x: 255 if x >= 100 else 0).getbbox())
    histogram = Counter((r // 24, g // 24, b // 24) for r, g, b, a in image.getdata() if a >= 128)
    complexity = sum(count >= max(5, sum(histogram.values()) * 0.013) for count in histogram.values())
    step = 0 if index < 24 else min(12, index // 60)
    size = min(55, 19 + step * 2 + min(12, complexity))
    if index < len(first):
        size = 19 + index // 4
    ratio = size / max(image.size)
    width, height = (max(5, round(side * ratio)) for side in image.size)
    image = image.resize((width, height), Image.Resampling.LANCZOS)
    opaque = [rgb[:3] for rgb in image.getdata() if rgb[3] >= 112]
    if len(opaque) < 30:
        continue
    strip = Image.new('RGB', (len(opaque), 1))
    strip.putdata(opaque)
    target_colors = max(3, min(17, 3 + complexity // 2 + step // 3))
    def bucket(rgb):
        hue, saturation, value = colorsys.rgb_to_hsv(*(channel / 255 for channel in rgb))
        if value < .28:
            return 'shadow'
        if saturation < .21:
            return 'neutral-light' if value > .70 else 'neutral-mid'
        angle = hue * 360
        edges = (16, 44, 70, 165, 199, 258, 305, 345)
        return sum(angle >= edge for edge in edges) % len(edges)

    def distance(first, second):
        return sum((a - b) ** 2 for a, b in zip(first, second))

    buckets = defaultdict(list)
    for rgb in opaque:
        buckets[bucket(rgb)].append(rgb)
    palette = []
    for cluster in sorted(buckets.values(), key=len, reverse=True):
        if len(cluster) < max(2, len(opaque) * .010):
            continue
        average = tuple(round(sum(channel) / len(cluster)) for channel in zip(*cluster))
        if all(distance(average, other) >= 36**2 for other in palette):
            palette.append(average)
    quantized = strip.quantize(colors=target_colors + 2, method=Image.Quantize.MEDIANCUT,
                               dither=Image.Dither.NONE)
    full_palette = quantized.getpalette()
    for color, count in Counter(quantized.getdata()).most_common():
        if len(palette) >= target_colors + 1:
            break
        rgb = tuple(full_palette[color * 3:color * 3 + 3])
        if all(distance(rgb, other) >= 37**2 for other in palette):
            palette.append(rgb)
    palette_strip = Image.new('P', (1, 1))
    palette_strip.putpalette([channel for rgb in palette for channel in rgb] +
                             list(palette[0]) * (256 - len(palette)))
    mapped = strip.quantize(palette=palette_strip, dither=Image.Dither.NONE)
    mapping = {color: color + 1 for color in range(len(palette))}
    colors = iter(mapped.getdata())
    cells = [mapping.get(next(colors), 1) if rgba[3] >= 112 else 0 for rgba in image.getdata()]
    packed = bytearray()
    for color in cells:
        if len(packed) and packed[-2] == color and packed[-1] < 255:
            packed[-1] += 1
        else:
            packed.extend((color, 1))
    thumb = Image.new('RGBA', (width, height))
    thumb.putdata([(*palette[c-1], 255) if c else (0, 0, 0, 0) for c in cells])
    buffer = io.BytesIO()
    thumb.save(buffer, format='PNG', optimize=True)
    originals = output / 'assets' / source
    originals.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(path, originals / f'{code}.png')
    rows.append(dict(code=code, name=name, category=category, source=source, w=width, h=height,
                     colors=['#%02x%02x%02x' % rgb for rgb in palette],
                     pixels=base64.b64encode(packed).decode(),
                     thumb=base64.b64encode(buffer.getvalue()).decode()))
temporary.write_text(json.dumps(rows, ensure_ascii=False))
print(len(rows), Counter(row['category'] for row in rows), Counter(row['source'] for row in rows))
