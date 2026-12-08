const fs = require('node:fs');
const { Board, decode, boardFor, laneCount } = require('../js/engine.js');

const artwork = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));

// Join islands in the source artwork with the shortest missing pixel paths.
function connectArtwork(grid, width, height) {
  const board = new Board(width, height, grid);
  const first = grid.findLastIndex(Boolean);
  const connected = new Set([first]);
  function flood(start) {
    const pending = [start];
    for (const index of pending) {
      for (const next of board.neighbors(index)) {
        if (!grid[next] || connected.has(next)) continue;
        connected.add(next);
        pending.push(next);
      }
    }
  }
  flood(first);
  let count = board.left;
  while (connected.size < count) {
    const pending = [...connected];
    const previous = new Map(pending.map(index => [index, -1]));
    for (const index of pending) {
      if (grid[index] && !connected.has(index)) {
        for (let cell = previous.get(index); cell !== -1 && !connected.has(cell); cell = previous.get(cell)) {
          grid[cell] = grid[index];
          count++;
        }
        connected.add(index);
        flood(index);
        break;
      }
      for (const next of board.neighbors(index)) {
        const x = next % width;
        const y = Math.floor(next / width);
        if (x < 2 || x >= width - 2 || y < 2 || y >= height - 2 || previous.has(next)) continue;
        previous.set(next, index);
        pending.push(next);
      }
    }
  }
}

function addBarrier(source) {
  const w = source.w + 4;
  const h = source.h + 4;
  const grid = new Uint8Array(w * h);
  const original = decode(source);
  for (let y = 0; y < source.h; y++) {
    const start = y * source.w;
    grid.set(original.subarray(start, start + source.w), (y + 2) * w + 2);
  }

  connectArtwork(grid, w, h);

  // The artwork and the masonry occupy the same rectangle, with no floor.
  const walls = new Uint8Array(w * h);
  const bottom = Math.floor(grid.findLastIndex(Boolean) / w);
  for (let y = 1; y <= bottom; y++) {
    for (let x = 1; x < w - 1; x++) {
      const index = y * w + x;
      walls[index] = Number(grid[index] === 0);
    }
  }

  const runs = [];
  for (const color of grid) {
    const i = runs.length - 1;
    if (i >= 0 && runs[i - 1] === color && runs[i] < 255) runs[i]++;
    else runs.push(color, 1);
  }
  const bits = Buffer.alloc(Math.ceil(walls.length / 8));
  walls.forEach((wall, i) => { bits[i >> 3] |= wall << (i & 7); });
  return { ...source, w, h, pixels: Buffer.from(runs).toString('base64'), wall: bits.toString('base64') };
}

function colorsUsed(cells) {
  return new Set([...cells].filter(Boolean)).size;
}

function pattern(initial, random, variation, strict = false) {
  const board = initial.clone();
  const sequence = [];
  const stages = [];
  while (board.left) {
    stages.push(new Map(Array.from(board.frontier.keys(), color => [color, board.reachableCount(color)])));
    const available = [...board.frontier].filter(([, cells]) => cells.size)
      .sort((a, b) => b[1].size - a[1].size);
    if (!available.length) throw Error('Barrier sealed artwork');
    const [color] = available[Math.floor(random() * Math.min(variation, available.length))];
    const cap = Math.ceil(14 + board.width * board.height / 28);
    const target = strict ? Math.floor(cap * (1.4 + random() * 1.65)) : Math.floor(cap * (.58 + random() * .42));
    let count = 0;
    while (count < target && board.bite(color) >= 0) count++;
    sequence.push([color, count]);
  }
  const choices = stages.map((counts, step) => sequence.map(([color, capacity], future) => {
    if (future === step) return 0;
    const available = counts.get(color) || 0;
    return !available || future < step ? 1 : available >= capacity ? 0 : 1.35;
  }));
  return { sequence, choices };
}

function layout(pattern, random, strict = false) {
  const { sequence, choices } = pattern;
  const lanes = Array.from({ length: laneCount }, () => []);
  const solution = [];
  for (let step = 0; step < sequence.length; step++) {
    let lastViable = -1;
    if (strict) {
      for (let earlier = 0; earlier < step; earlier++) {
        if (choices[earlier][step] === 0 || sequence[earlier][0] === sequence[step][0]) lastViable = earlier;
      }
    }
    const candidates = lanes.map((lane, index) => ({ index, previous: lane.at(-1) ?? -1,
      cost: lane.length + random() * 4 }));
    const lane = strict
      ? candidates.filter(item => item.previous >= lastViable).sort((a, b) => a.previous - b.previous)[0].index
      : candidates.sort((a, b) => a.cost - b.cost)[0].index;
    lanes[lane].push(step);
    solution.push(lane);
  }
  const queues = lanes.map(lane => lane.map(step => sequence[step]));
  const cursors = Array(laneCount).fill(0);
  let pressure = 0;
  let branching = 0;
  let alternatives = 0;
  for (const [step, lane] of solution.entries()) {
    const front = lanes.map((queue, index) => queue[cursors[index]]).filter(move => move !== undefined);
    const traps = front.filter(move => choices[step][move] > 0);
    const weight = 1 - .45 * step / solution.length;
    pressure += weight * (traps.reduce((sum, move) => sum + choices[step][move], 0) / (laneCount - 1) +
      (traps.length === front.length - 1 && front.length >= 3 ? .19 : 0));
    branching += Number(front.length > 1);
    alternatives += traps.length;
    cursors[lane]++;
  }
  return { queues, solution, pressure: pressure / solution.length, branching, alternatives };
}

function verify(level, strict = false) {
  const board = boardFor(level);
  const queues = level.queues.map(queue => queue.slice());
  let branches = 0;
  let incorrect = 0;
  for (const lane of level.solution) {
    if (strict) {
      branches += Number(queues.filter(queue => queue.length).length > 1);
      for (const [index, queue] of queues.entries()) {
        if (!queue.length) continue;
        const [color, capacity] = queue[0];
        const trial = board.clone();
        let count = 0;
        while (count < capacity && trial.bite(color) >= 0) count++;
        if ((count === capacity) !== (index === lane)) throw Error('Strict route not unique: ' + level.code);
        if (index !== lane) {
          if (color === queues[lane][0][0]) throw Error('Duplicate correct color: ' + level.code);
          incorrect++;
        }
      }
    }
    const [color, count] = queues[lane].shift();
    for (let i = 0; i < count; i++) {
      if (board.bite(color) < 0) throw Error('Invalid queue solution: ' + level.code);
    }
  }
  if (board.left || queues.some(queue => queue.length)) throw Error('Incomplete solution: ' + level.code);
  return { branches, incorrect };
}

function randomFor(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

const previous = process.argv[4] ? JSON.parse(fs.readFileSync(process.argv[4], 'utf8')
  .replace(/^window\.PIXEL_LEVELS = /, '').replace(/;\s*$/, '')) : null;
const priorOrder = new Map(previous?.map((level, index) => [level.code, { index, difficulty: level.difficulty }]));
const scored = [];
for (const [index, source] of artwork.entries()) {
  const colors = colorsUsed(decode(source));
  if (colors < 2) continue;
  const level = addBarrier(source);
  const initial = boardFor(level);
  const random = randomFor((index + 1) * 7919);
  const generated = pattern(initial, random, index < 65 ? 1 : 3);
  const variants = Array.from({ length: 12 }, () => layout(generated, random)).sort((a, b) => a.pressure - b.pressure);
  const { queues, solution, pressure } = variants[Math.floor((variants.length - 1) * index / (artwork.length - 1))];
  const score = pressure * 6 + colors * .39 + Math.log2(solution.length + 1) * .39 + Math.log2(initial.left) * .20;
  scored.push({ level: { ...level, queues, solution }, score, colors });
}

scored.sort((a, b) => a.score - b.score);
let finale;
const finalists = previous ? scored.filter(({ level }) => level.code === previous.at(-1).code) : scored.slice(-60);
for (const [index, { level, colors }] of finalists.entries()) {
  const board = boardFor(level);
  const random = randomFor(7123 * (index + 1));
  for (let attempt = 0; attempt < 8; attempt++) {
    const candidate = layout(pattern(board, random, 2 + attempt % 4, true), random, true);
    const challenge = candidate.branching * 2 + candidate.alternatives + colors * 2;
    if (!finale || challenge > finale.challenge) finale = { code: level.code, challenge, ...candidate };
  }
}
const finalIndex = scored.findIndex(({ level }) => level.code === finale.code);
const [{ level: hardest }] = scored.splice(finalIndex, 1);
const intro = ['1F388', '1F331', '2744'];
const preferred = scored.slice(0, 12).filter(({ level }) => intro.includes(level.code));
const regular = previous
  ? scored.sort((a, b) => priorOrder.get(a.level.code).index - priorOrder.get(b.level.code).index)
  : preferred.concat(scored.filter(item => !preferred.includes(item)));
const output = regular.map(({ level }, index) => ({ ...level, difficulty: priorOrder.get(level.code)?.difficulty ?? 1 + Math.floor(index * 100 / (regular.length + 1)) }));
output.push({ ...hardest, queues: finale.queues, solution: finale.solution, difficulty: 100, strict: true });
for (const level of output) verify(level);
const audit = verify(output.at(-1), true);
fs.writeFileSync(process.argv[3], 'window.PIXEL_LEVELS = ' + JSON.stringify(output) + ';\n');
console.log('Verified ' + output.length + ' multi-color levels. Excluded ' + (artwork.length - output.length) + ' single-color levels.');
console.log('Final stage:', hardest.name, JSON.stringify(audit), finale.solution.length + ' moves');
