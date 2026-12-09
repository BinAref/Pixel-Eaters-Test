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
  while (index < 10 && plan.solution.length <= previousMoves && capacity > 1) {
    plan = planQueues(level, difficulty, --capacity);
  }
  previousMoves = plan.solution.length;
  return { ...level, ...plan };
});
fs.writeFileSync(output, 'window.PIXEL_CAMPAIGN = [\n' + campaign.map(level => '  ' + JSON.stringify(level)).join(',\n') + '\n];\n');
