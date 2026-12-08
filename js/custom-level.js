(() => {
  const { Board, connectArtwork, laneCount } = window.PixelEngine;

  function paletteFor(samples, limit) {
    const groups = [{ colors: [...samples.values()] }];
    for (let index = 0; index < groups.length; index++) describe(groups[index]);

    function describe(group) {
      const axes = [0, 1, 2].map(axis => {
        const values = group.colors.map(color => color.rgb[axis]);
        return { axis, span: Math.max(...values) - Math.min(...values) };
      });
      const { axis, span } = axes.sort((a, b) => b.span - a.span)[0];
      group.axis = axis;
      group.span = span;
    }

    while (groups.length < limit) {
      groups.sort((a, b) => b.span - a.span);
      const group = groups[0];
      if (!group.span) break;
      const ordered = group.colors.sort((a, b) => a.rgb[group.axis] - b.rgb[group.axis]);
      const half = ordered.reduce((total, color) => total + color.count, 0) / 2;
      let sum = 0;
      let split = 0;
      while (sum < half && split < ordered.length - 1) sum += ordered[split++].count;
      const left = { colors: ordered.slice(0, split) };
      const right = { colors: ordered.slice(split) };
      describe(left);
      describe(right);
      groups.splice(0, 1, left, right);
    }

    return groups.map(({ colors }, index) => {
      const count = colors.reduce((total, color) => total + color.count, 0);
      colors.forEach(color => { color.index = index + 1; });
      return [0, 1, 2].map(channel =>
        Math.round(colors.reduce((total, color) => total + color.rgb[channel] * color.count, 0) / count));
    });
  }

  function queuesFor(board, difficulty) {
    const pressure = (difficulty - 1) / 99;
    const sequence = [];
    while (board.left) {
      const options = [...board.frontier].sort((a, b) => b[1].size - a[1].size);
      if (!options.length) throw Error('Unreachable pixels');
      const [color] = options[0];
      const available = new Set(options.map(([candidate]) => candidate));
      const cap = Math.round(30 - 22 * pressure);
      let count = 0;
      while (count < cap && board.bite(color) !== -1) count++;
      sequence.push({ color, count, available });
    }

    // Add each eater to a lane from the end of the solution. That keeps the recorded order playable.
    const queues = Array.from({ length: laneCount }, () => []);
    const solution = [];
    for (let step = sequence.length - 1; step >= 0; step--) {
      const { color, count, available } = sequence[step];
      let lane = 0;
      let best = -Infinity;
      for (let candidate = 0; candidate < laneCount; candidate++) {
        const blocked = queues.reduce((sum, queue, index) =>
          sum + Number(candidate !== index && queue.length > 0 && !available.has(queue[0][0])), 0);
        const score = (pressure * 2 - 1) * blocked * 3 - queues[candidate].length * .5;
        if (score > best) {
          best = score;
          lane = candidate;
        }
      }
      queues[lane].unshift([color, count]);
      solution.unshift(lane);
    }
    return { queues, solution };
  }

  async function create(file, difficulty) {
    const url = URL.createObjectURL(file);
    const picture = new Image();
    const canvas = document.createElement('canvas');
    try {
      picture.src = url;
      await picture.decode();
      const longEdge = Math.round(20 + 20 * (difficulty - 1) / 99);
      const scale = longEdge / Math.max(picture.naturalWidth, picture.naturalHeight);
      canvas.width = Math.max(1, Math.round(picture.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(picture.naturalHeight * scale));
      canvas.getContext('2d').drawImage(picture, 0, 0, canvas.width, canvas.height);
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
    const palette = paletteFor(samples, Math.round(3 + 11 * (difficulty - 1) / 99));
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
    connectArtwork(cells, w, h);
    const walls = new Uint8Array(cells.length);
    const bottom = Math.floor(cells.findLastIndex(Boolean) / w);
    const bits = new Uint8Array(Math.ceil(cells.length / 8));
    for (let y = 1; y <= bottom; y++) {
      for (let x = 1; x < w - 1; x++) {
        const index = y * w + x;
        if (cells[index]) continue;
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
    return { w, h, colors, thumb, difficulty, category: 'customLevel',
      pixels: btoa(String.fromCharCode(...runs)), wall: btoa(String.fromCharCode(...bits)),
      ...queuesFor(new Board(w, h, cells, walls), difficulty) };
  }

  window.PixelCustomLevel = { create };
})();
