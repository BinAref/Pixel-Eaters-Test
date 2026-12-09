(function (root) {
  'use strict';

  // Shortest path queue. Entrance costs include the distance from the mouth
  // to each opening, so opposite platforms can prefer opposite pixels.
  class DistanceQueue {
    constructor() { this.items = []; }

    push(cell, cost) {
      const items = this.items;
      let i = items.length;
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (items[parent].cost <= cost) break;
        items[i] = items[parent];
        i = parent;
      }
      items[i] = { cell, cost };
    }

    pop() {
      const items = this.items;
      const head = items[0];
      const last = items.pop();
      if (items.length) {
        let i = 0;
        while (i * 2 + 1 < items.length) {
          let child = i * 2 + 1;
          if (child + 1 < items.length && items[child + 1].cost < items[child].cost) child++;
          if (last.cost <= items[child].cost) break;
          items[i] = items[child];
          i = child;
        }
        items[i] = last;
      }
      return head;
    }
  }

  class Board {
    constructor(width, height, cells, walls = new Uint8Array(cells.length)) {
      this.width = width;
      this.height = height;
      this.cells = Uint8Array.from(cells);
      this.walls = walls;
      this.entranceRow = Math.floor(cells.findLastIndex((color, i) => color || walls[i]) / width);
      this.left = this.cells.reduce((total, color) => total + Number(color !== 0), 0);
      this.open = new Uint8Array(this.cells.length);
      this.frontier = new Map();
      this.expand(Array.from({ length: width }, (_, x) => (height - 1) * width + x));
    }

    neighbors(index) {
      const x = index % this.width;
      const result = [];
      if (index >= this.width) result.push(index - this.width);
      if (x > 0) result.push(index - 1);
      if (x + 1 < this.width) result.push(index + 1);
      if (index + this.width < this.cells.length) result.push(index + this.width);
      return result;
    }

    expand(stack) {
      while (stack.length) {
        const index = stack.pop();
        if (this.open[index] || this.walls[index]) continue;
        this.open[index] = 1;
        const color = this.cells[index];
        if (color) {
          if (!this.frontier.has(color)) this.frontier.set(color, new Set());
          this.frontier.get(color).add(index);
        } else {
          stack.push(...this.neighbors(index));
        }
      }
    }

    accessible(color) {
      return this.frontier.has(color);
    }

    reachableCount(color) {
      const trial = this.clone();
      let count = 0;
      while (trial.bite(color) >= 0) count++;
      return count;
    }

    bite(color, origin) {
      if (origin) return this.biteWithPath(color, origin)?.[0] ?? -1;
      const available = this.frontier.get(color);
      if (!available) return -1;
      const index = available.values().next().value;
      this.remove(color, index);
      return index;
    }

    remove(color, index) {
      const available = this.frontier.get(color);
      available.delete(index);
      if (!available.size) this.frontier.delete(color);
      this.search = null;
      this.cells[index] = 0;
      this.left--;
      this.expand(this.neighbors(index));
    }

    biteWithPath(color, origin = { x: (this.width - 1) / 2, gap: 1 }) {
      if (!this.accessible(color)) return null;
      const width = this.width;
      const entrance = this.entranceRow * width;
      let search = this.search;
      if (!search || search.color !== color || search.x !== origin.x || search.gap !== origin.gap) {
        const previous = new Int32Array(entrance + width).fill(-2);
        const distance = new Float64Array(previous.length).fill(Infinity);
        const pending = new DistanceQueue();
        for (let x = 0; x < width; x++) {
          const cell = entrance + x;
          if (this.walls[cell] || (this.cells[cell] && this.cells[cell] !== color)) continue;
          const cost = Math.hypot(x - origin.x, origin.gap);
          previous[cell] = -1;
          distance[cell] = cost;
          pending.push(cell, cost);
        }
        search = { color, x: origin.x, gap: origin.gap, previous, distance, pending };
      }
      const { previous, distance, pending } = search;
      while (pending.items.length) {
        const { cell, cost } = pending.pop();
        if (cost > distance[cell]) continue;
        for (const next of this.neighbors(cell)) {
          if (next >= previous.length || this.walls[next] || (this.cells[next] && this.cells[next] !== color)) continue;
          if (cost + 1 >= distance[next]) continue;
          distance[next] = cost + 1;
          previous[next] = cell;
          pending.push(next, cost + 1);
        }
        if (this.cells[cell] === color) {
          const path = [];
          for (let i = cell; i !== -1; i = previous[i]) path.push(i);
          this.remove(color, cell);
          this.search = search;
          return path;
        }
      }
      return null;
    }

    clone() {
      const copy = Object.create(Board.prototype);
      Object.assign(copy, this, {
        search: null,
        cells: this.cells.slice(),
        open: this.open.slice(),
        frontier: new Map(Array.from(this.frontier, ([color, cells]) => [color, new Set(cells)])),
      });
      return copy;
    }
  }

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

  function settle(board, active) {
    let changed;
    do {
      changed = false;
      for (const eater of active) {
        if (eater.n && board.bite(eater.c, board.origins?.[eater.dock]) !== -1) {
          eater.n--;
          changed = true;
        }
      }
    } while (changed);
    return active.filter(eater => eater.n);
  }

  function solve(board, queues, active, slots, { unrestricted = false, budget = 500 } = {}) {
    function search(current, lines, parked) {
      if (!current.left) return [];
      if (budget-- <= 0 || parked.length >= slots) return null;
      const choices = [];
      const seen = new Set();
      for (const line of lines) {
        for (const eater of unrestricted ? line : line.slice(0, 1)) {
          const key = eater.c + ':' + eater.n;
          if (unrestricted && seen.has(key)) continue;
          seen.add(key);
          choices.push(eater);
        }
      }
      choices.sort((a, b) => Number(current.accessible(b.c)) - Number(current.accessible(a.c)));
      for (const eater of choices) {
        if (budget <= 0) break;
        if (unrestricted && !current.accessible(eater.c)) continue;
        const next = current.clone();
        const dock = next.origins?.findIndex((_, index) => !parked.some(item => item.dock === index));
        const remaining = settle(next, [...parked.map(item => ({ ...item })), { ...eater, dock }]);
        if (!unrestricted && next.left === current.left && remaining.length >= slots) continue;
        const rest = search(next, lines.map(line => line.filter(item => item.id !== eater.id)), remaining);
        if (rest) return [eater.id, ...rest];
      }
      return null;
    }
    const current = board.clone();
    return search(current, queues, settle(current, active.map(item => ({ ...item }))));
  }

  function decode(level) {
    const raw = atob(level.pixels);
    const cells = new Uint8Array(level.w * level.h);
    let offset = 0;
    for (let i = 0; i < raw.length; i += 2) {
      const length = raw.charCodeAt(i + 1);
      cells.fill(raw.charCodeAt(i), offset, offset + length);
      offset += length;
    }
    return cells;
  }

  function boardFor(level) {
    let walls;
    if (level.wall) {
      walls = new Uint8Array(level.w * level.h);
      const bytes = atob(level.wall);
      for (let i = 0; i < walls.length; i++) walls[i] = (bytes.charCodeAt(i >> 3) >> (i & 7)) & 1;
    }
    return new Board(level.w, level.h, decode(level), walls);
  }

  function campaignDifficulty(stage) {
    // The last round of each band keeps its stated upper endpoint.
    const bands = [
      [1, 10, 10, 30], [11, 20, 31, 50], [21, 30, 51, 70],
      [31, 50, 70, 80], [51, 80, 81, 90], [81, 90, 90, 95],
    ];
    for (const [first, last, low, high] of bands) {
      if (stage <= last) return low + Math.round((high - low) * (stage - first) / (last - first));
    }
    // Rise to 100, then ease back to 96 before the next peak.
    return 100 - Math.abs((stage - 91) % 8 - 4);
  }

  const api = { Board, connectArtwork, decode, boardFor, settle, solve, campaignDifficulty, laneCount: 4 };
  if (typeof module !== 'undefined') module.exports = api;
  else root.PixelEngine = api;
})(globalThis);
