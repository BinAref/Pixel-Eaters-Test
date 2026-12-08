const fs = require('node:fs');
const { Board, decode, boardFor, laneCount } = require('../js/engine.js');

const artwork = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));

function addBarrier(source) {
  const w = source.w + 4;
  const h = source.h + 4;
  const grid = new Uint8Array(w * h);
  const original = decode(source);
  for (let y = 0; y < source.h; y++) {
    const start = y * source.w;
    grid.set(original.subarray(start, start + source.w), (y + 2) * w + 2);
  }

  // Flood the background from the outside so enclosed transparent holes stay empty.
  const outside = new Board(w, h, grid).open;
  const walls = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (!outside[i] || grid[i] || grid[i - w]) continue;
      walls[i] = Number([-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1].some(offset => grid[i + offset]));
    }
  }

  // A carved entrance for each column's lowest artwork cell guarantees that
  // every pixel has a vertical route as the colors in that column are removed.
  for (let x = 1; x < w - 1; x++) {
    let lowest = h - 2;
    while (lowest >= 1 && !grid[lowest * w + x]) lowest--;
    if (lowest < 1) continue;
    for (let y = lowest + 1; y < h - 1; y++) walls[y * w + x] = 0;
  }

  // Open narrow exterior pockets only when an otherwise sealed pixel requires it.
  let remaining = Uint8Array.from(grid);
  while (true) {
    const check = new Board(w, h, remaining, walls);
    let entry = [...check.frontier].find(([, cells]) => cells.size);
    while (entry) {
      check.bite(entry[0]);
      entry = [...check.frontier].find(([, cells]) => cells.size);
    }
    if (!check.left) break;
    remaining = check.cells;
    const target = remaining.findLastIndex(Boolean);
    for (let i = target + w; i < walls.length; i += w) walls[i] = 0;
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
    stages.push(board.clone());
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
  const choices = stages.map((state, step) => sequence.map(([color, capacity], future) => {
    if (future === step) return 0;
    if (future < step || !state.accessible(color)) return 1;
    const trial = state.clone();
    let count = 0;
    while (count < capacity && trial.bite(color) >= 0) count++;
    return count === capacity ? 0 : 1.35;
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
for (const [index, { level, colors }] of scored.slice(-60).entries()) {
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
const regular = preferred.concat(scored.filter(item => !preferred.includes(item)));
const output = regular.map(({ level }, index) => ({ ...level, difficulty: 1 + Math.floor(index * 100 / (regular.length + 1)) }));
output.push({ ...hardest, queues: finale.queues, solution: finale.solution, difficulty: 100, strict: true });
for (const level of output) verify(level);
const audit = verify(output.at(-1), true);
fs.writeFileSync(process.argv[3], 'window.PIXEL_LEVELS = ' + JSON.stringify(output) + ';\n');
console.log('Verified ' + output.length + ' multi-color levels. Excluded ' + (artwork.length - output.length) + ' single-color levels.');
console.log('Final stage:', hardest.name, JSON.stringify(audit), finale.solution.length + ' moves');
