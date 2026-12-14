import 'dart:convert';
import 'dart:math' as math;
import 'dart:typed_data';

typedef Origin = ({double x, double gap});
typedef QueuePoint = ({int cell, double cost});
const laneCount = 4;

class DistanceQueue {
  final items = <QueuePoint>[];
  void push(int cell, double cost) {
    var i = items.length;
    items.add((cell: cell, cost: cost));
    while (i > 0) {
      final p = (i - 1) >> 1;
      if (items[p].cost <= cost) break;
      items[i] = items[p];
      i = p;
    }
    items[i] = (cell: cell, cost: cost);
  }

  QueuePoint pop() {
    final first = items.first, last = items.removeLast();
    if (items.isNotEmpty) {
      var i = 0;
      while (2 * i + 1 < items.length) {
        var c = 2 * i + 1;
        if (c + 1 < items.length && items[c + 1].cost < items[c].cost) c++;
        if (last.cost <= items[c].cost) break;
        items[i] = items[c];
        i = c;
      }
      items[i] = last;
    }
    return first;
  }
}

class _Search {
  _Search(this.color, this.origin, int size)
    : previous = Int32List(size)..fillRange(0, size, -2),
      distance = Float64List(size)..fillRange(0, size, double.infinity);
  final int color;
  final Origin origin;
  final Int32List previous;
  final Float64List distance;
  final pending = DistanceQueue();
}

class Board {
  Board(this.width, this.height, List<int> pixels, [Uint8List? barriers])
    : cells = Uint8List.fromList(pixels),
      walls = barriers ?? Uint8List(pixels.length),
      open = Uint8List(pixels.length),
      left = pixels.where((v) => v != 0).length,
      frontier = {} {
    final last = cells.lastIndexWhere((v) => v != 0);
    entranceRow = math.max(last, walls.lastIndexWhere((v) => v != 0)) ~/ width;
    expand(List.generate(width, (x) => (height - 1) * width + x));
  }
  Board._copy(Board b)
    : width = b.width,
      height = b.height,
      cells = Uint8List.fromList(b.cells),
      walls = b.walls,
      open = Uint8List.fromList(b.open),
      left = b.left,
      frontier = {
        for (final e in b.frontier.entries) e.key: {...e.value},
      },
      origins = b.origins {
    entranceRow = b.entranceRow;
  }
  final int width, height;
  final Uint8List cells, walls, open;
  late final int entranceRow;
  int left;
  final Map<int, Set<int>> frontier;
  List<Origin>? origins;
  _Search? _search;
  Board clone() => Board._copy(this);
  List<int> neighbors(int i) => [
    if (i >= width) i - width,
    if (i % width > 0) i - 1,
    if (i % width + 1 < width) i + 1,
    if (i + width < cells.length) i + width,
  ];
  void expand(List<int> stack) {
    while (stack.isNotEmpty) {
      final i = stack.removeLast();
      if (open[i] != 0 || walls[i] != 0) continue;
      open[i] = 1;
      if (cells[i] != 0) {
        (frontier[cells[i]] ??= <int>{}).add(i);
      } else {
        stack.addAll(neighbors(i));
      }
    }
  }

  bool accessible(int color) => frontier.containsKey(color);
  int reachableCount(int color) {
    final b = clone();
    var count = 0;
    while (b.bite(color) >= 0) {
      count++;
    }
    return count;
  }

  int bite(int color, [Origin? origin]) {
    if (origin != null) return biteWithPath(color, origin)?.first ?? -1;
    final i = frontier[color]?.first;
    if (i == null) return -1;
    remove(color, i);
    return i;
  }

  void remove(int color, int i) {
    final set = frontier[color]!..remove(i);
    if (set.isEmpty) frontier.remove(color);
    _search = null;
    cells[i] = 0;
    left--;
    expand(neighbors(i));
  }

  List<int>? biteWithPath(int color, [Origin? mouth]) {
    if (!accessible(color)) return null;
    final origin = mouth ?? (x: (width - 1) / 2, gap: 1.0);
    final entrance = entranceRow * width;
    var s = _search;
    if (s == null || s.color != color || s.origin != origin) {
      s = _Search(color, origin, entrance + width);
      for (var x = 0; x < width; x++) {
        final i = entrance + x;
        if (walls[i] != 0 || (cells[i] != 0 && cells[i] != color)) continue;
        final a = (x - origin.x).abs(),
            b = origin.gap.abs(),
            m = math.max(a, b);
        final cost = m == 0
            ? 0.0
            : m * math.sqrt((a / m) * (a / m) + (b / m) * (b / m));
        s.previous[i] = -1;
        s.distance[i] = cost;
        s.pending.push(i, cost);
      }
    }
    while (s.pending.items.isNotEmpty) {
      final p = s.pending.pop();
      if (p.cost > s.distance[p.cell]) continue;
      for (final n in neighbors(p.cell)) {
        if (n >= s.previous.length ||
            walls[n] != 0 ||
            (cells[n] != 0 && cells[n] != color) ||
            p.cost + 1 >= s.distance[n]) {
          continue;
        }
        s.distance[n] = p.cost + 1;
        s.previous[n] = p.cell;
        s.pending.push(n, p.cost + 1);
      }
      if (cells[p.cell] == color) {
        final path = <int>[];
        for (var i = p.cell; i != -1; i = s.previous[i]) {
          path.add(i);
        }
        remove(color, p.cell);
        _search = s;
        return path;
      }
    }
    return null;
  }
}

Uint8List decode(Map level) {
  final encoded = base64Decode(level['pixels']);
  final cells = Uint8List(level['w'] * level['h']);
  var offset = 0;
  for (var i = 0; i < encoded.length; i += 2) {
    final end = offset + encoded[i + 1];
    cells.fillRange(offset, end, encoded[i]);
    offset = end;
  }
  if (offset != cells.length) {
    throw const FormatException('Invalid board length');
  }
  return cells;
}

Board boardFor(Map level) {
  final cells = decode(level);
  Uint8List? walls;
  if (level['wall'] != null) {
    final bits = base64Decode(level['wall']);
    walls = Uint8List.fromList(
      List.generate(cells.length, (i) => (bits[i >> 3] >> (i & 7)) & 1),
    );
  }
  return Board(level['w'], level['h'], cells, walls);
}

int campaignDifficulty(int n) {
  for (final b in [
    [1, 10, 10, 30],
    [11, 20, 31, 50],
    [21, 30, 51, 70],
    [31, 50, 70, 80],
    [51, 80, 81, 90],
    [81, 90, 90, 95],
  ]) {
    if (n <= b[1]) {
      return b[2] + ((b[3] - b[2]) * (n - b[0]) / (b[1] - b[0])).round();
    }
  }
  return 100 - ((n - 91) % 8 - 4).abs();
}

void connectArtwork(List<int> cells, int w, int h) {
  final b = Board(w, h, cells), first = cells.lastIndexWhere((v) => v != 0);
  if (first < 0) return;
  final connected = {first};
  void flood(int i) {
    final todo = [i];
    while (todo.isNotEmpty) {
      for (final n in b.neighbors(todo.removeLast())) {
        if (cells[n] != 0 && connected.add(n)) todo.add(n);
      }
    }
  }

  flood(first);
  var count = b.left;
  while (connected.length < count) {
    final todo = [...connected], prev = {for (final i in connected) i: -1};
    bool joined = false;
    for (var k = 0; k < todo.length; k++) {
      final i = todo[k];
      if (cells[i] != 0 && !connected.contains(i)) {
        for (
          var j = prev[i]!;
          j != -1 && !connected.contains(j);
          j = prev[j]!
        ) {
          cells[j] = cells[i];
          count++;
        }
        connected.add(i);
        flood(i);
        joined = true;
        break;
      }
      for (final n in b.neighbors(i)) {
        final x = n % w, y = n ~/ w;
        if (x < 2 || x >= w - 2 || y < 2 || y >= h - 2 || prev.containsKey(n)) {
          continue;
        }
        prev[n] = i;
        todo.add(n);
      }
    }
    if (!joined) throw const FormatException('Disconnected artwork');
  }
}
