// Run with node tools/check-feeding.js.
const assert = require('node:assert/strict');
const { Board, boardFor } = require('../js/engine.js');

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

global.window = {};
require('../js/campaign.js');
require('../js/levels.js');
for (const level of [...window.PIXEL_CAMPAIGN, ...window.PIXEL_LEVELS]) {
  const board = boardFor(level);
  const queues = level.queues.map(line => line.slice());
  for (const [step, lane] of level.solution.entries()) {
    const [color, count] = queues[lane].shift();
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
}
console.log('Nearest reachable targets, legal bite paths and all bundled solutions passed.');
