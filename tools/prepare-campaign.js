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
  const groupSize = difficulty <= 4 ? 4 : difficulty <= 7 ? 3 : 2;
  while (board.left) {
    // Reserve from the current frontier before removing a single pixel. Every
    // monster in this group can finish even if its siblings go first.
    const available = Array.from(board.frontier.keys(), color => ({
      color, left: board.reachableCount(color), picks: 0,
    }));
    const group = [];
    const count = solution.length === 0 ? laneCount : groupSize;
    for (let i = 0; i < count; i++) {
      const choice = available.filter(option => option.left)
        .sort((a, b) => a.picks - b.picks || b.left - a.left)[0];
      if (!choice) break;
      // Divide a large monochrome entrance between the four starting lanes.
      const budget = available.reduce((sum, option) => sum + option.left, 0);
      const take = Math.min(choice.left, capacity, Math.ceil(budget / (count - i)));
      group.push([choice.color, take]);
      choice.left -= take;
      choice.picks++;
    }
    if (!group.length) throw Error('Unreachable artwork in ' + level.code);
    for (const [color, take] of group) {
      const pass = Math.floor(solution.length / laneCount);
      const rotation = difficulty > 4 ? pass % laneCount : 0;
      const lane = (solution.length + rotation) % laneCount;
      for (let pixel = 0; pixel < take; pixel++) {
        if (board.bite(color) < 0) throw Error('Invalid queue in ' + level.code);
      }
      solution.push(lane);
      queues[lane].push([color, take]);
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
