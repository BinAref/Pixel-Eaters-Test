(() => {
  const { Board, laneCount } = window.PixelEngine;

  const paletteLimit = 20;
  const mergeDistance = .055;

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

  function paletteFor(samples) {
    const groups = [];
    const ordered = [...samples.values()].sort((a, b) => b.count - a.count);
    for (const sample of ordered) {
      const lab = perceptual(sample.rgb);
      let nearest = null;
      let distance = Infinity;
      for (const group of groups) {
        const error = lab.reduce((sum, channel, axis) => sum + (channel - group.lab[axis]) ** 2, 0);
        if (error < distance) {
          distance = error;
          nearest = group;
        }
      }
      if (!nearest || (distance > mergeDistance ** 2 && groups.length < paletteLimit)) {
        nearest = { lab, rgb: sample.rgb, count: 0, index: groups.length + 1 };
        groups.push(nearest);
      }
      const weight = sample.count / (nearest.count + sample.count);
      nearest.lab = nearest.lab.map((channel, axis) => channel + (lab[axis] - channel) * weight);
      nearest.rgb = nearest.rgb.map((channel, axis) => channel + (sample.rgb[axis] - channel) * weight);
      nearest.count += sample.count;
      sample.index = nearest.index;
    }
    return groups.map(group => group.rgb.map(Math.round));
  }

  function biteSequence(board) {
    const sequence = [];
    const capacity = Math.max(28, Math.ceil(board.left / 95));
    while (board.left) {
      const options = [...board.frontier].sort((a, b) => b[1].size - a[1].size);
      if (!options.length) throw Error('Unreachable pixels');
      const [color] = options[0];
      const available = new Set(options.map(([candidate]) => candidate));
      let count = 0;
      while (count < capacity && board.bite(color) !== -1) count++;
      sequence.push({ color, count, available });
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

  async function create(file, targetDifficulty) {
    const url = URL.createObjectURL(file);
    const picture = new Image();
    const canvas = document.createElement('canvas');
    try {
      picture.src = url;
      await picture.decode();
      const maxEdge = 160;
      const scale = Math.min(1, maxEdge / Math.max(picture.naturalWidth, picture.naturalHeight));
      canvas.width = Math.max(1, Math.round(picture.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(picture.naturalHeight * scale));
      const context = canvas.getContext('2d');
      context.imageSmoothingEnabled = false;
      context.drawImage(picture, 0, 0, canvas.width, canvas.height);
    } finally {
      URL.revokeObjectURL(url);
    }

    const ctx = canvas.getContext('2d');
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const count = canvas.width * canvas.height;
    const samples = new Map();
    const indexed = [];
    for (let index = 0; index < count; index++) {
      const offset = index * 4;
      if (data.data[offset + 3] < 96) continue;
      const rgb = Array.from(data.data.subarray(offset, offset + 3));
      const key = rgb.map(value => value >> 3).join(',');
      if (!samples.has(key)) samples.set(key, { rgb, count: 0 });
      const sample = samples.get(key);
      sample.count++;
      indexed[index] = sample;
    }
    if (!samples.size) throw Error('Empty image');
    const palette = paletteFor(samples);
    const colors = palette.map(rgb => '#' + rgb.map(c => c.toString(16).padStart(2, '0')).join(''));
    const w = canvas.width + 4;
    const h = canvas.height + 4;
    const cells = new Uint8Array(w * h);
    data.data.fill(0);
    indexed.forEach((sample, index) => {
      cells[(Math.floor(index / canvas.width) + 2) * w + index % canvas.width + 2] = sample.index;
      data.data.set([...palette[sample.index - 1], 255], index * 4);
    });
    ctx.putImageData(data, 0, 0);
    const thumb = canvas.toDataURL('image/png').split(',')[1];
    const walls = new Uint8Array(cells.length);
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
    const runs = [];
    for (const cell of cells) {
      const last = runs.length - 1;
      if (last > 0 && runs[last - 1] === cell && runs[last] < 255) runs[last]++;
      else runs.push(cell, 1);
    }
    return { w, h, colors, thumb, category: 'customLevel',
      pixels: btoa(String.fromCharCode(...runs)), wall: btoa(String.fromCharCode(...bits)),
      ...queuesFor(new Board(w, h, cells, walls), colors.length, targetDifficulty) };
  }

  window.PixelCustomLevel = { create };
})();
