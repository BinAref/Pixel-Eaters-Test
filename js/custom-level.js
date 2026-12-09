(() => {
  const { Board, laneCount } = window.PixelEngine;

  const extractionVersion = 4;
  const imageSize = 160;
  const detailedSizes = [64, 96, imageSize];
  const paletteLimit = 24;
  const mergeDistance = .044;
  const visibleAlpha = 112;

  // OKLab keeps the threshold consistent across hues and brightness levels.
  function perceptual(rgb) {
    const [r, g, b] = rgb.map(value => {
      const srgb = value / 255;
      return srgb <= .04045 ? srgb / 12.92 : ((srgb + .055) / 1.055) ** 2.4;
    });
    const l = Math.cbrt(.41222 * r + .53633 * g + .05145 * b);
    const m = Math.cbrt(.21190 * r + .68070 * g + .10740 * b);
    const s = Math.cbrt(.08830 * r + .28172 * g + .62998 * b);
    return [.21045 * l + .79362 * m - .00407 * s,
      1.9780 * l - 2.42859 * m + .45059 * s,
      .02590 * l + .78277 * m - .80867 * s];
  }

  function colorDistance(a, b) {
    return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  }

  function paletteFor(samples, limit) {
    const ordered = [...samples.values()].sort((a, b) => b.count - a.count);
    for (const sample of ordered) {
      sample.rgb = sample.rgb.map(channel => channel / sample.count);
      sample.lab = perceptual(sample.rgb);
      sample.distance = Infinity;
    }
    const groups = [];
    let seed = samples.get('black') || ordered[0];
    while (seed && groups.length < limit) {
      groups.push({ rgb: seed.rgb, lab: seed.lab, fixed: seed.black });
      const center = seed.lab;
      seed = null;
      let best = 0;
      for (const sample of ordered) {
        sample.distance = Math.min(sample.distance, colorDistance(sample.lab, center));
        const score = sample.distance * Math.log2(1 + sample.count);
        if (sample.distance > mergeDistance ** 2 && score > best) {
          best = score;
          seed = sample;
        }
      }
    }

    // Reassign every color after selecting the palette to reduce order-dependent shifts.
    for (let pass = 0; pass <= 2; pass++) {
      const sums = groups.map(() => [0, 0, 0, 0]);
      for (const sample of ordered) {
        let nearest = 0;
        let best = Infinity;
        for (const [index, group] of groups.entries()) {
          if (sample.black && !group.fixed) continue;
          const distance = colorDistance(sample.lab, group.lab);
          if (distance < best) {
            nearest = index;
            best = distance;
          }
        }
        sample.index = nearest + 1;
        const sum = sums[nearest];
        for (let channel = 0; channel < 3; channel++) sum[channel] += sample.rgb[channel] * sample.count;
        sum[3] += sample.count;
      }
      if (pass === 2) break;
      for (const [index, group] of groups.entries()) {
        const [r, g, b, count] = sums[index];
        if (!count || group.fixed) continue;
        group.rgb = [r / count, g / count, b / count];
        group.lab = perceptual(group.rgb);
      }
    }
    return groups.map(group => group.rgb.map(Math.round));
  }

  function visibleSource(picture) {
    const scan = document.createElement('canvas');
    const scale = Math.min(1, 768 / Math.max(picture.naturalWidth, picture.naturalHeight));
    scan.width = Math.max(1, Math.round(picture.naturalWidth * scale));
    scan.height = Math.max(1, Math.round(picture.naturalHeight * scale));
    const context = scan.getContext('2d');
    context.drawImage(picture, 0, 0, scan.width, scan.height);
    const { data } = context.getImageData(0, 0, scan.width, scan.height);
    let left = scan.width;
    let top = scan.height;
    let right = -1;
    let bottom = -1;
    const histogram = new Map();
    let opaque = 0;
    for (let y = 0; y < scan.height; y++) {
      for (let x = 0; x < scan.width; x++) {
        const index = (y * scan.width + x) * 4;
        if (data[index + 3] < 100) continue;
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
        if (data[index + 3] >= 128) {
          opaque++;
          const bucket = Math.floor(data[index] / 24) * 121 +
            Math.floor(data[index + 1] / 24) * 11 + Math.floor(data[index + 2] / 24);
          histogram.set(bucket, (histogram.get(bucket) || 0) + 1);
        }
      }
    }
    if (right < left) throw Error('Empty image');
    const xScale = picture.naturalWidth / scan.width;
    const yScale = picture.naturalHeight / scan.height;
    const complexity = [...histogram.values()].filter(count => count >= Math.max(5, opaque * .013)).length;
    return { region: [left * xScale, top * yScale, (right + 1 - left) * xScale, (bottom + 1 - top) * yScale], complexity };
  }

  function biteSequence(board) {
    const sequence = [];
    const capacity = Math.max(28, Math.ceil(board.left / 95));
    while (board.left) {
      const options = [...board.frontier].sort((a, b) => b[1].size - a[1].size);
      if (!options.length) throw Error('Unreachable pixels');
      const [color] = options[0];
      do {
        const available = new Set(board.frontier.keys());
        let count = 0;
        while (count < capacity && board.bite(color) !== -1) count++;
        sequence.push({ color, count, available });
      } while (board.accessible(color));
    }
    return sequence;
  }

  function queueLayout(sequence, preference, phase) {
    const queues = Array.from({ length: laneCount }, () => []);
    const solution = [];
    let traps = 0;
    for (let step = sequence.length - 1; step >= 0; step--) {
      const { color, count, available } = sequence[step];
      let best = -Infinity;
      let selected;
      let selectedTraps;
      for (let offset = 0; offset < laneCount; offset++) {
        const lane = (step + phase + offset) % laneCount;
        const blocked = queues.reduce((sum, queue, index) =>
          sum + Number(lane !== index && queue.length > 0 && !available.has(queue.at(-1)[0])), 0);
        const score = preference * blocked - queues[lane].length * .5;
        if (score > best) {
          best = score;
          selected = lane;
          selectedTraps = blocked;
        }
      }
      queues[selected].push([color, count]);
      solution.push(selected);
      traps += selectedTraps;
    }
    return { queues: queues.map(queue => queue.reverse()), solution: solution.reverse(), pressure: traps / (sequence.length * (laneCount - 1)) };
  }

  function queuesFor(board, colorCount, target) {
    const { width, cells, left: occupied } = board;
    let edges = 0;
    let internal = 0;
    for (const [index, cell] of cells.entries()) {
      if (!cell) continue;
      for (const next of [index - 1, index + 1, index - width, index + width]) {
        if (cells[next] === cell) continue;
        edges++;
        if (cells[next]) internal++;
      }
    }
    const sequence = biteSequence(board);
    const switches = sequence.slice(1).filter((move, index) => move.color !== sequence[index].color).length;
    const paletteComplexity = Math.log2(colorCount) / Math.log2(paletteLimit);
    const outline = Math.min(1, (edges - internal) / (12 * Math.sqrt(occupied)));
    const layers = switches / Math.max(1, sequence.length - 1);
    const complexity = 20 * paletteComplexity + 12 * outline + 13 * layers + 5 * internal / Math.max(1, edges);
    let best;
    for (const preference of [-12, -6, -3, -1, 0, 1, 3, 6, 12]) {
      for (let phase = 0; phase < laneCount; phase++) {
        const layout = queueLayout(sequence, preference, phase);
        const difficulty = Math.max(1, Math.min(100, Math.round(1 + complexity + 49 * layout.pressure)));
        if (!best || Math.abs(difficulty - target) < Math.abs(best.difficulty - target)) {
          best = { queues: layout.queues, solution: layout.solution, difficulty };
        }
      }
    }
    return best;
  }

  async function create(file, targetDifficulty, pixelDetail = 'standard') {
    const url = URL.createObjectURL(file);
    const picture = new Image();
    const canvas = document.createElement('canvas');
    let colorLimit = paletteLimit;
    try {
      picture.src = url;
      await picture.decode();
      const { region, complexity } = visibleSource(picture);
      const [, , sourceWidth, sourceHeight] = region;
      const longest = Math.max(sourceWidth, sourceHeight);
      // Use the middle of the built-in artwork's adaptive grid and palette sizes.
      const standard = pixelDetail === 'standard';
      const side = standard ? Math.min(longest, 31 + Math.min(12, complexity)) :
        Math.max(1, Math.min(imageSize, Number(pixelDetail) || imageSize));
      if (standard) colorLimit = Math.min(18, 6 + Math.floor(complexity / 2));
      const scale = side / longest;
      canvas.width = Math.max(1, Math.round(sourceWidth * scale));
      canvas.height = Math.max(1, Math.round(sourceHeight * scale));
      const context = canvas.getContext('2d');
      context.imageSmoothingEnabled = standard && scale < 1;
      context.imageSmoothingQuality = 'high';
      context.drawImage(picture, ...region, 0, 0, canvas.width, canvas.height);
    } finally {
      URL.revokeObjectURL(url);
    }

    const ctx = canvas.getContext('2d');
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const count = canvas.width * canvas.height;
    const samples = new Map();
    const indexed = [];
    let visibleCount = 0;
    for (let index = 0; index < count; index++) {
      const offset = index * 4;
      if (data.data[offset + 3] < visibleAlpha) continue;
      visibleCount++;
      const rgb = Array.from(data.data.subarray(offset, offset + 3));
      const black = rgb.every(channel => channel <= 3);
      const key = black ? 'black' : rgb.map(value => value >> 3).join(',');
      if (!samples.has(key)) samples.set(key, { rgb: [0, 0, 0], count: 0, black });
      const sample = samples.get(key);
      sample.count++;
      for (let channel = 0; channel < 3; channel++) sample.rgb[channel] += black ? 0 : rgb[channel];
      indexed[index] = sample;
    }
    if (!samples.size) throw Error('Empty image');
    const extracted = paletteFor(samples, colorLimit);
    const used = [...new Set([...samples.values()].map(sample => sample.index))];
    const compact = new Map(used.map((index, offset) => [index, offset + 1]));
    const palette = used.map(index => extracted[index - 1]);
    const colors = palette.map(rgb => '#' + rgb.map(c => c.toString(16).padStart(2, '0')).join(''));
    const fullArtwork = visibleCount === count;
    const padding = fullArtwork ? 0 : 2;
    const w = canvas.width + padding * 2;
    const h = canvas.height + padding * 2;
    const cells = new Uint8Array(w * h);
    data.data.fill(0);
    indexed.forEach((sample, index) => {
      const color = compact.get(sample.index);
      cells[(Math.floor(index / canvas.width) + padding) * w + index % canvas.width + padding] = color;
      data.data.set([...palette[color - 1], 255], index * 4);
    });
    ctx.putImageData(data, 0, 0);
    const thumb = canvas.toDataURL('image/png').split(',')[1];
    let walls;
    let wall;
    if (!fullArtwork) {
      walls = new Uint8Array(cells.length);
      const bottom = Math.floor(cells.findLastIndex(Boolean) / w);
      const bits = new Uint8Array(Math.ceil(cells.length / 8));
      for (let y = 1; y <= bottom; y++) {
        for (let x = 1; x < w - 1; x++) {
          const index = y * w + x;
          if (cells[index] || (y > 1 && y < bottom && x > 1 && x < w - 2)) continue;
          walls[index] = 1;
          bits[index >> 3] |= 1 << (index & 7);
        }
      }
      wall = btoa(String.fromCharCode(...bits));
    }
    const runs = [];
    for (const cell of cells) {
      const last = runs.length - 1;
      if (last > 0 && runs[last - 1] === cell && runs[last] < 255) runs[last]++;
      else runs.push(cell, 1);
    }
    return { w, h, colors, thumb, queueVersion: 2, category: 'customLevel', extractionVersion, targetDifficulty, pixelDetail, fullArtwork,
      pixels: btoa(String.fromCharCode(...runs)), wall,
      ...queuesFor(new Board(w, h, cells, walls), colors.length, targetDifficulty) };
  }

  function playable(level) {
    if (level.queueVersion === 2) return level;
    const plan = queuesFor(window.PixelEngine.boardFor(level), level.colors.length, level.targetDifficulty ?? level.difficulty);
    return { ...level, queues: plan.queues, solution: plan.solution, queueVersion: 2 };
  }
  window.PixelCustomLevel = { create, playable, extractionVersion, imageSize, detailedSizes };
})();
