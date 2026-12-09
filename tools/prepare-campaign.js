// Compile authored pixel grids. Each input has w, h, colors, cells, thumb, code, name and category.
const fs = require('node:fs');
const { boardFor, campaignDifficulty, laneCount } = require('../js/engine.js');

function packCells(cells) {
  const runs = [];
  for (const cell of cells) {
    const last = runs.length - 1;
    if (runs[last - 1] === cell && runs[last] < 255) runs[last]++;
    else runs.push(cell, 1);
  }
  return Buffer.from(runs).toString('base64');
}

function planQueues(level, difficulty, capacity) {
  const board = boardFor(level);
  const queues = Array.from({ length: laneCount }, () => []);
  const solution = [];
  while (board.left) {
    const available = Array.from(board.frontier.keys(), color => ({ color, count: board.reachableCount(color) }));
    const choice = available.sort((a, b) => b.count - a.count)[0];
    if (!choice) throw Error('Unreachable artwork in ' + level.code);
    // Finish a whole accessible color before the next group, so a player
    // approaching from a different platform still opens the same way forward.
    const limit = solution.length ? capacity : Math.min(capacity, Math.ceil(choice.count / laneCount));
    let remaining = choice.count;
    while (remaining) {
      const take = Math.min(remaining, limit);
      const pass = Math.floor(solution.length / laneCount);
      const rotation = difficulty > 4 ? pass % laneCount : 0;
      const lane = (solution.length + rotation) % laneCount;
      for (let i = 0; i < take; i++) board.bite(choice.color);
      solution.push(lane);
      queues[lane].push([choice.color, take]);
      remaining -= take;
    }
  }
  return { queues, solution };
}

// Spread the known solution across four queues. Score other visible heads by
// whether they can finish from the same board position as the intended move.
function tuneQueues(level, plan, difficulty) {
  const board = boardFor(level);
  const original = plan.queues.map(queue => [...queue]);
  const steps = plan.solution.map(lane => {
    const [color, take] = original[lane].shift();
    const reachable = new Map(Array.from(board.frontier.keys(), c => [c, board.reachableCount(c)]));
    for (let i = 0; i < take; i++) board.bite(color);
    return { color, take, reachable };
  });
  const canFinish = (step, other) => (step.reachable.get(other.color) || 0) >= other.take;
  const target = .78 - .019 * (difficulty - 11);
  let seed = 7919 * difficulty;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  let best;
  for (let attempt = 0; attempt < 256; attempt++) {
    const lines = Array.from({ length: laneCount }, () => []);
    const solution = new Array(steps.length);
    const pressure = (attempt % 10) - 4;
    for (let i = steps.length - 1; i >= 0; i--) {
      let chosen = i % laneCount;
      if (i >= laneCount) {
        let bestScore = -Infinity;
        for (const [lane, line] of lines.entries()) {
          // Replacing this head hides it behind the intended move.
          const knownSafe = line.length && canFinish(steps[i], line.at(-1));
          const score = pressure * Number(knownSafe) - line.length * .7 + random() * 2;
          if (score > bestScore) { bestScore = score; chosen = lane; }
        }
      }
      lines[chosen].push(steps[i]);
      solution[i] = chosen;
    }
    const queues = lines.map(line => line.reverse().map(({color, take}) => [color, take]));
    const heads = Array(laneCount).fill(0);
    let safe = 0;
    let alternatives = 0;
    for (const [i, chosen] of solution.entries()) {
      for (const [lane, line] of lines.entries()) {
        if (lane === chosen || heads[lane] >= line.length) continue;
        alternatives++;
        if (canFinish(steps[i], line[heads[lane]])) safe++;
      }
      heads[chosen]++;
    }
    const difference = Math.abs(safe / Math.max(1, alternatives) - target);
    if (!best || difference < best.difference) best = { difference, queues, solution };
  }
  return { queues: best.queues, solution: best.solution };
}

const [input, output] = process.argv.slice(2);
const artwork = JSON.parse(fs.readFileSync(input, 'utf8'));
let previousMoves = 0;
const campaign = artwork.map(({ cells, ...art }, index) => {
  if (cells.length !== art.w * art.h || cells.some(cell => !Number.isInteger(cell) || cell < 1 || cell > art.colors.length)) {
    throw Error('Invalid native artwork in ' + art.code);
  }
  const level = { ...art, source: 'campaign', fullArtwork: true, pixels: packCells(cells) };
  const difficulty = campaignDifficulty(index + 1);
  const targetMoves = 14 + 2 * Math.min(difficulty, 30);
  let capacity = Math.max(12, Math.min(99, Math.ceil(cells.length / targetMoves)));
  let plan = planQueues(level, difficulty, capacity);
  // Give each introductory round a longer solution while keeping the generous opening.
  while (index < 20 && plan.solution.length <= previousMoves && capacity > 1) {
    plan = planQueues(level, difficulty, --capacity);
  }
  if (difficulty >= 11 && difficulty <= 20) plan = tuneQueues(level, plan, difficulty);
  previousMoves = plan.solution.length;
  return { ...level, ...plan };
});
fs.writeFileSync(output, 'window.PIXEL_CAMPAIGN = [\n' + campaign.map(level => '  ' + JSON.stringify(level)).join(',\n') + '\n];\n');
