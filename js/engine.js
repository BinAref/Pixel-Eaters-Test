(function (root) {
  'use strict';

  class Board {
    constructor(width, height, cells, walls = new Uint8Array(cells.length)) {
      this.width = width;
      this.height = height;
      this.cells = Uint8Array.from(cells);
      this.walls = walls;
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

    bite(color) {
      const available = this.frontier.get(color);
      if (!available) return -1;
      const index = available.values().next().value;
      available.delete(index);
      if (!available.size) this.frontier.delete(color);
      this.cells[index] = 0;
      this.left--;
      this.expand(this.neighbors(index));
      return index;
    }

    biteWithPath(color) {
      const start = this.frontier.get(color)?.values().next().value;
      if (start === undefined) return null;
      const path = this.pathToBottom(start);
      if (!path.length) return null;
      this.bite(color);
      return path;
    }

    pathToBottom(index) {
      if (!this.open[index] || this.walls[index]) return [];
      const bottom = this.cells.length - this.width;
      const previous = new Int32Array(this.cells.length).fill(-1);
      previous[index] = index;
      const pending = [index];
      for (const cell of pending) {
        if (cell >= bottom) {
          const path = [cell];
          while (path.at(-1) !== index) path.push(previous[path.at(-1)]);
          return path.reverse();
        }
        for (const next of this.neighbors(cell)) {
          if (previous[next] !== -1 || !this.open[next] || this.walls[next] || this.cells[next]) continue;
          previous[next] = cell;
          pending.push(next);
        }
      }
      return [];
    }

    clone() {
      const copy = Object.create(Board.prototype);
      Object.assign(copy, this, {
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
        if (eater.n && board.bite(eater.c) !== -1) {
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
      if (!budget-- || parked.length >= slots) return null;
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
        const remaining = settle(next, [...parked, eater].map(item => ({ ...item })));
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
    return stage <= 100 ? stage : 90 + (stage - 101) % 11;
  }

  const api = { Board, connectArtwork, decode, boardFor, settle, solve, campaignDifficulty, laneCount: 4 };
  if (typeof module !== 'undefined') module.exports = api;
  else root.PixelEngine = api;
})(globalThis);
