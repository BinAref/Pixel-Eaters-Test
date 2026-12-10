// Run with node tools/check-feeding.js.
const assert = require('node:assert/strict');
const { Board, boardFor, campaignDifficulty, laneCount } = require('../js/engine.js');

const entrance = x => ({ x, gap: 1 });
const ends = [0, 0, 0, 0, 0, 1, 0, 0, 0, 1];
assert.equal(new Board(5, 2, ends).biteWithPath(1, entrance(0))[0], 5);
assert.equal(new Board(5, 2, ends).biteWithPath(1, entrance(4))[0], 9);

const corridor = new Board(1, 2, [1, 2]);
assert.equal(corridor.biteWithPath(1, entrance(0)), null);
assert.deepEqual(corridor.biteWithPath(2, entrance(0)), [1]);
assert.deepEqual(corridor.biteWithPath(1, entrance(0)), [0, 1]);

// The right target is closer in a straight line, but its stone detour is longer.
const detour = new Board(5, 3, [1,0,0,0,1, 2,0,0,0,0, 0,0,0,0,0],
  Uint8Array.from([0,0,0,0,0, 0,0,1,1,1, 0,0,0,0,0]));
assert.equal(detour.biteWithPath(1, entrance(4))[0], 0);

// Boundaries and interpolation must agree with the campaign map and gallery.
for (const [stage, expected] of [
  [1, 10], [5, 19], [10, 30], [11, 31], [20, 50], [21, 51], [30, 70],
  [31, 70], [50, 80], [51, 81], [80, 90], [81, 90], [90, 95], [91, 96],
]) assert.equal(campaignDifficulty(stage), expected, 'round ' + stage);
for (let stage = 2; stage <= 90; stage++) {
  const delta = campaignDifficulty(stage) - campaignDifficulty(stage - 1);
  assert(Number.isInteger(delta) && delta >= 0 && delta <= 3);
}
const endgame = Array.from({ length: 910 }, (_, i) => campaignDifficulty(i + 91));
assert.deepEqual([...new Set(endgame)].sort((a, b) => a - b), [96, 97, 98, 99, 100]);
for (let i = 1; i < endgame.length; i++) assert(Math.abs(endgame[i] - endgame[i - 1]) <= 1);

global.window = {};
require('../js/campaign.js');
require('../js/levels.js');
const stageNumbers = new Map(window.PIXEL_CAMPAIGN.map((level, i) => [level, i + 1]));
assert(window.PIXEL_CAMPAIGN.length >= 100, 'expected ten complete campaign islands');
assert.equal(new Set(window.PIXEL_CAMPAIGN.map(level => level.code)).size, window.PIXEL_CAMPAIGN.length);
let previousIntro = null;
for (const level of [...window.PIXEL_CAMPAIGN, ...window.PIXEL_LEVELS]) {
  const board = boardFor(level);
  const queues = level.queues.map(line => line.slice());
  const stage = stageNumbers.get(level);
  let ready = 0;
  let alternatives = 0;
  if (stage) {
    assert.equal(queues.length, laneCount);
    assert.equal(board.left, level.w * level.h);
    assert.equal(Number(level.code.split('-')[0]), stage, 'catalog order must match saved progress');
    assert(queues.every(line => line.length > 0), level.code + ' empty lane');
    if (stage <= 20) {
      assert(queues.every(line => line.length && board.reachableCount(line[0][0]) >= line[0][1]), level.code);
    } else {
      const initial = new Set(board.frontier.keys());
      const readyHeads = queues.filter(([[color, count]]) => board.reachableCount(color) >= count);
      assert.equal(readyHeads.length, campaignDifficulty(stage) < 81 ? 2 : 1, level.code + ' opening');
      for (const [[color, capacity]] of queues) {
        for (let dock = 0; dock < 6; dock++) {
          const trial = board.clone();
          const origin = entrance((dock + .5) / 6 * board.width - .5);
          for (let bite = 0; bite < capacity && trial.bite(color, origin) !== -1; bite++) {
            // Run the actual opening dispatch until full or blocked.
          }
          const opened = [...trial.frontier.keys()].filter(next => !initial.has(next));
          assert(opened.length <= Math.ceil(level.colors.length / 6), level.code + ' opens too many colors');
        }
      }
    }
  }
  for (const [step, lane] of level.solution.entries()) {
    const [color, count] = queues[lane].shift();
    if (stage) {
      for (const [other, line] of queues.entries()) {
        if (other === lane || !line.length) continue;
        alternatives++;
        if (board.reachableCount(line[0][0]) >= line[0][1]) ready++;
      }
    }
    if (level.strict) {
      for (const [other, line] of queues.entries()) {
        if (lane !== other && line.length) assert(board.reachableCount(line[0][0]) < line[0][1]);
      }
    }
    const origin = entrance(((step * 7 + lane) % 6 + .5) / 6 * board.width - .5);
    for (let i = 0; i < count; i++) {
      const path = board.biteWithPath(color, origin);
      assert(path?.length, level.code);
      assert.equal(Math.floor(path.at(-1) / board.width), board.entranceRow);
      for (let j = 1; j < path.length; j++) {
        const next = path[j];
        assert(board.neighbors(path[j - 1]).includes(next) && !board.cells[next] && !board.walls[next]);
      }
    }
  }
  assert.equal(board.left, 0, level.code);
  assert(queues.every(line => !line.length), level.code);
  if (stage) {
    const fraction = ready / alternatives;
    if (stage <= 20) {
      const moves = level.solution.length;
      if (previousIntro) {
        assert(moves > previousIntro.moves, level.code + ' route length');
        assert(fraction <= previousIntro.fraction, level.code + ' alternative lane heads');
      }
      previousIntro = { moves, fraction };
    }
    console.log(level.code, 'difficulty', campaignDifficulty(stage), 'colors', level.colors.length,
      'launches', level.solution.length, 'ready alternatives', Math.round(100 * fraction) + '%');
  }
}
console.log('Nearest reachable targets, legal bite paths and all bundled solutions passed.');
