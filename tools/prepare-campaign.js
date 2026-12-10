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

function feedingSteps(level, capacity) {
  const board = boardFor(level);
  const steps = [];
  while (board.left) {
    const available = Array.from(board.frontier.keys(), color => ({ color, count: board.reachableCount(color) }));
    const choice = available.sort((a, b) => b.count - a.count)[0];
    if (!choice) throw Error('Unreachable artwork in ' + level.code);
    // Finish a whole accessible color before the next group, so a player
    // approaching from a different platform still opens the same way forward.
    const limit = steps.length ? capacity : Math.min(capacity, Math.ceil(choice.count / laneCount));
    let remaining = choice.count;
    while (remaining) {
      const take = Math.min(remaining, limit);
      steps.push({ color: choice.color, take });
      for (let i = 0; i < take; i++) board.bite(choice.color);
      remaining -= take;
    }
  }
  return steps;
}

// Spread the known solution across four queues. Score other visible heads by
// whether they can finish from the same board position as the intended move.
function tuneQueues(level, steps, difficulty) {
  const guidedOpening = difficulty <= 50;
  const openingTarget = difficulty < 81 ? 2 : 1;
  const openingBoard = boardFor(level);
  const allowedOpeners = new Map();
  function limitsOpeningExposure(head) {
    if (allowedOpeners.has(head)) return allowedOpeners.get(head);
    for (let dock = 0; dock < 6; dock++) {
      const trial = openingBoard.clone();
      const origin = { x: (dock + .5) / 6 * level.w - .5, gap: 1 };
      for (let i = 0; i < head.take; i++) {
        if (trial.bite(head.color, origin) === -1) break;
      }
      const newColors = [...trial.frontier.keys()].filter(color => !openingBoard.frontier.has(color));
      if (newColors.length > Math.ceil(level.colors.length / 6)) {
        allowedOpeners.set(head, false);
        return false;
      }
    }
    allowedOpeners.set(head, true);
    return true;
  }
  // The first free dock depends on earlier launches. Sample left, middle and
  // right approaches so calibration uses the same shortest paths as play.
  const approaches = [.10, .50, .90].map(fraction => ({
    board: boardFor(level), origin: { x: fraction * level.w - .5, gap: 1 },
  }));
  for (const step of steps) {
    step.reachable = approaches.map(({ board, origin }) => {
      const counts = new Map(Array.from(board.frontier.keys(), c => [c, board.reachableCount(c)]));
      for (let i = 0; i < step.take; i++) {
        if (!board.biteWithPath(step.color, origin)) throw Error('Blocked solution in ' + level.code);
      }
      return counts;
    });
  }
  const finishRate = (step, other) => step.reachable.reduce((sum, counts) =>
    sum + Number((counts.get(other.color) || 0) >= other.take), 0) / approaches.length;
  const initiallyReady = head => Boolean(head && finishRate(steps[0], head) === 1);
  // On the reference route this is the desired fraction of alternative lane
  // heads that could also eat their full capacity with the current openings.
  const target = difficulty <= 50
    ? .92 - .0105 * (difficulty - 10)
    : .50 - .0068 * (difficulty - 50);
  let seed = 7919 * difficulty;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  let best;
  const candidatesPerPass = 720;
  const attempts = guidedOpening ? candidatesPerPass : 4 * candidatesPerPass;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const tuneOpening = attempt >= 2 * candidatesPerPass;
    if (tuneOpening && best?.difference <= .018) break;
    const lines = Array.from({ length: laneCount }, () => []);
    const solution = new Array(steps.length);
    const pressure = (attempt % 21) - 10;
    const balance = [.24, .5, 1][Math.floor(attempt / 21) % 3];
    const laneLimit = Math.ceil(steps.length / laneCount) + 2 + Math.floor((attempt % candidatesPerPass) / 210);
    for (let i = steps.length - 1; i >= 0; i--) {
      let chosen = i % laneCount;
      // Explore opening choices separately from the pressure used deeper in
      // the queues. Otherwise a single playable opener can force every later
      // decision to be either obvious or much stricter than the target.
      const varyOpening = attempt >= candidatesPerPass && i < laneCount * 3;
      const shapeOpening = tuneOpening && i < laneCount * 5;
      const readyBefore = shapeOpening ? lines.filter(line => initiallyReady(line.at(-1))).length : 0;
      if (!guidedOpening || i >= laneCount) {
        let bestScore = -Infinity;
        for (const [lane, line] of lines.entries()) {
          if (line.length >= laneLimit - 1) continue;
          // Replacing this head hides it behind the intended move.
          const knownSafe = line.length ? finishRate(steps[i], line.at(-1)) : 0;
          let score = varyOpening ? random() * 2 : pressure * knownSafe - line.length * balance + random() * 2;
          if (shapeOpening) {
            const readyAfter = readyBefore - Number(initiallyReady(line.at(-1))) + Number(initiallyReady(steps[i]));
            score -= 4 * Math.abs(readyAfter - openingTarget);
          }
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
        safe += finishRate(steps[i], line[heads[lane]]);
      }
      heads[chosen]++;
    }
    let difference = Math.abs(safe / Math.max(1, alternatives) - target);
    if (!guidedOpening) {
      const openers = lines.map(line => line[0]);
      if (openers.some(head => !head)) continue;
      const ready = openers.filter(initiallyReady).length;
      if (ready !== openingTarget || !openers.every(limitsOpeningExposure)) continue;
      const distinct = new Set(openers.map(head => head.color)).size;
      difference += .008 * (laneCount - distinct);
    }
    if (!best || difference < best.difference) best = { difference, queues, solution };
  }
  if (!best) throw Error('No queues meet the opening constraints for ' + level.code);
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
  const targetMoves = 15 + Math.round(difficulty * .9);
  let capacity = Math.max(1, Math.min(99, Math.ceil(cells.length / targetMoves)));
  let steps = feedingSteps(level, capacity);
  // Build a gradual introduction on the two published islands.
  while (index < 20 && steps.length <= previousMoves && capacity > 1) {
    steps = feedingSteps(level, --capacity);
  }
  previousMoves = steps.length;
  return { ...level, ...tuneQueues(level, steps, difficulty) };
});
fs.writeFileSync(output, 'window.PIXEL_CAMPAIGN = [\n' + campaign.map(level => '  ' + JSON.stringify(level)).join(',\n') + '\n];\n');
