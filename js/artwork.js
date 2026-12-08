(() => {
  const panels = {
    mascot: [1,0,320,200],
    pick: [17,205,163,165], shuffle: [183,205,161,165], hint: [350,205,158,165], special: [509,205,166,165],
    play: [1142,510,105,101], pause: [1245,510,95,102], speaker: [1338,510,101,102],
    gear: [1142,612,104,108], island: [1244,612,97,108], restart: [1338,612,103,108], close: [1440,612,93,108],
    platform: [10,762,224,142], cracked: [235,758,205,146], gate: [636,761,185,138],
    gateOff: [823,761,170,138], pixels: [1317,210,59,46], stack: [1320,328,58,51],
  };

  function panel(name) {
    const [x, y, width, height] = panels[name];
    const style = '--sprite-size:' + (1536 / width * 100) + '% ' + (1024 / height * 100) + '%;--sprite-position:' +
      (x / (1536 - width) * 100) + '% ' + (y / (1024 - height) * 100) + '%;--sprite-ratio:' + width + '/' + height;
    return '<i class="game-component art-' + name + '" style="' + style + '" aria-hidden="true"></i>';
  }

  function vividColor(color) {
    const rgb = [1, 3, 5].map(offset => parseInt(color.slice(offset, offset + 2), 16));
    const high = Math.max(...rgb);
    const chroma = high - Math.min(...rgb);
    if (chroma <= 24) return rgb;
    const value = high + (255 - high) * .08;
    const saturation = chroma / high;
    const spread = value * (saturation + (1 - saturation) * .24) / chroma;
    return rgb.map(channel => Math.round(value - (high - channel) * spread));
  }

  const colorFilterId = color => 'predator-' + color.slice(1).toLowerCase();

  function colorFilters(colors) {
    const filters = [...new Set(colors)].map(color => {
      const rgb = vividColor(color).map(channel => channel / 255);
      const whiteCoat = Math.min(...rgb) > .95;
      // Recolor by luminance so highlights and shadows retain their contrast.
      const transfer = ['R', 'G', 'B'].map((channel, index) => {
        const base = rgb[index];
        const floor = [.045, .031, .076][index];
        const values = [floor * .5, floor, floor + base * .17, base * .48 + floor * .52,
          whiteCoat ? base : base * .90 + floor * .10, base, base, base + (1 - base) * .20, 1];
        return '<feFunc' + channel + ' type="table" tableValues="' + values.map(value => value.toFixed(3)).join(' ') + '"/>';
      }).join('');
      return '<filter id="' + colorFilterId(color) + '" color-interpolation-filters="sRGB">' +
        '<feColorMatrix type="saturate" values="0"/><feComponentTransfer>' + transfer + '</feComponentTransfer></filter>';
    }).join('');
    return '<svg class="predator-colors" width="0" height="0" aria-hidden="true"><defs>' + filters + '</defs></svg>';
  }

  const frames = {
    idle: [[196,45,185,181]],
    back: [[612,45,185,181]],
    walk: [[1030,42,155,177],[1218,42,155,177],[1400,42,157,177],[1582,42,162,177]],
    jump: [[193,369,151,148],[358,369,146,148],[518,326,147,149],[673,319,149,148],[832,367,151,151]],
    bite: [[1173,343,171,165],[1376,343,169,165],[1576,343,169,165]],
    sleep: [[155,648,154,151],[327,651,153,148],[492,660,157,140],[662,626,164,174]],
    exit: [[1026,646,148,153],[1185,646,147,153],[1334,645,150,154],[1490,653,130,147],[1623,680,126,117]],
  };

  function character(element, pose, amount = 0, mirror = false) {
    const sequence = frames[pose];
    const index = Math.min(sequence.length - 1, Math.floor(Math.max(0, amount) * sequence.length));
    const key = pose + ':' + index + ':' + mirror;
    if (element.dataset.characterFrame === key) return;
    const [x, y, width, height] = sequence[index];
    element.dataset.characterFrame = key;
    element.style.setProperty('--character-size', (1774 / width * 100) + '% ' + (887 / height * 100) + '%');
    element.style.setProperty('--character-position', (x / (1774 - width) * 100) + '% ' + (y / (887 - height) * 100) + '%');
    element.style.setProperty('--character-flip', mirror ? -1 : 1);
  }

  window.PixelArtwork = { panel, vividColor, colorFilterId, colorFilters, character };
})();
