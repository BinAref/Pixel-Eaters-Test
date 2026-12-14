import 'dart:convert';
import 'dart:math' as math;
import 'dart:typed_data';
import 'package:image/image.dart' as im;
import '../engine/board.dart';

typedef _Sample = ({List<double> rgb, List<double> lab, int count});
List<double> _lab(List<double> rgb) {
  final linear = rgb.map((c) {
    final v = c / 255;
    return v <= .04045
        ? v / 12.92
        : math.pow((v + .055) / 1.055, 2.4).toDouble();
  }).toList();
  final r = linear[0], g = linear[1], b = linear[2];
  double root(double v) => math.pow(v, 1 / 3).toDouble();
  final l = root(.41222 * r + .53633 * g + .05145 * b),
      m = root(.21190 * r + .68070 * g + .10740 * b),
      s = root(.08830 * r + .28172 * g + .62998 * b);
  return [
    .21045 * l + .79362 * m - .00407 * s,
    1.9780 * l - 2.42859 * m + .45059 * s,
    .02590 * l + .78277 * m - .80867 * s,
  ];
}

double _distance(List<double> a, List<double> b) =>
    [0, 1, 2].fold(0.0, (v, i) => v + (a[i] - b[i]) * (a[i] - b[i]));
Map<String, dynamic> createRound((Uint8List, String, int) args) {
  final (file, detail, target) = args;
  final original = im.decodeImage(file);
  if (original == null) throw const FormatException('image');
  final picture = im.bakeOrientation(original);
  var left = picture.width,
      right = -1,
      top = picture.height,
      bottom = -1,
      opaque = 0;
  final histogram = <int, int>{};
  for (final p in picture) {
    if (p.a < 100) continue;
    left = math.min(left, p.x);
    right = math.max(right, p.x);
    top = math.min(top, p.y);
    bottom = math.max(bottom, p.y);
    if (p.a >= 128) {
      opaque++;
      final k =
          p.r.toInt() ~/ 24 * 121 + p.g.toInt() ~/ 24 * 11 + p.b.toInt() ~/ 24;
      histogram[k] = (histogram[k] ?? 0) + 1;
    }
  }
  if (right < left) throw const FormatException('empty image');
  final complexity = histogram.values
      .where((n) => n >= math.max(5, opaque * .013))
      .length;
  final crop = im.copyCrop(
    picture,
    x: left,
    y: top,
    width: right - left + 1,
    height: bottom - top + 1,
  );
  final longest = math.max(crop.width, crop.height),
      standard = detail == 'standard';
  final size = standard
      ? math.min(longest, 31 + math.min(12, complexity))
      : int.parse(detail).clamp(1, 160);
  final img = im.copyResize(
    crop,
    width: math.max(1, (size * crop.width / longest).round()),
    height: math.max(1, (size * crop.height / longest).round()),
    interpolation: standard
        ? im.Interpolation.average
        : im.Interpolation.nearest,
  );
  final limit = standard ? math.min(18, 6 + complexity ~/ 2) : 24;
  final buckets = <int, List<int>>{}, pixels = <int>[];
  for (final p in img) {
    if (p.a < 112) {
      pixels.add(-1);
      continue;
    }
    final r = p.r.toInt(), g = p.g.toInt(), b = p.b.toInt();
    final k = r <= 3 && g <= 3 && b <= 3
        ? -2
        : (r >> 3) * 1024 + (g >> 3) * 32 + (b >> 3);
    pixels.add(k);
    final v = buckets.putIfAbsent(k, () => [0, 0, 0, 0]);
    v[0] += r;
    v[1] += g;
    v[2] += b;
    v[3]++;
  }
  if (buckets.isEmpty) throw const FormatException('empty image');
  final samples = <int, _Sample>{};
  for (final e in buckets.entries) {
    final v = e.value, rgb = [for (var i = 0; i < 3; i++) v[i] / v[3]];
    samples[e.key] = (rgb: rgb, lab: _lab(rgb), count: v[3]);
  }
  final ordered = samples.keys.toList()
    ..sort((a, b) => samples[b]!.count.compareTo(samples[a]!.count));
  final seeds = <int>[samples.containsKey(-2) ? -2 : ordered.first];
  while (seeds.length < limit) {
    var best = 0.0;
    int? candidate;
    for (final k in ordered) {
      final s = samples[k]!,
          d = seeds
              .map((g) => _distance(samples[g]!.lab, s.lab))
              .reduce(math.min);
      final score = d * math.log(1 + s.count);
      if (d > .044 * .044 && score > best) {
        candidate = k;
        best = score;
      }
    }
    if (candidate == null) break;
    seeds.add(candidate);
  }
  final palette = [for (final k in seeds) samples[k]!.rgb.toList()];
  final assignment = <int, int>{};
  for (var pass = 0; pass < 3; pass++) {
    final labs = palette.map(_lab).toList(),
        sums = List.generate(palette.length, (_) => List.filled(4, 0.0));
    for (final k in ordered) {
      final s = samples[k]!;
      var best = double.infinity, idx = 0;
      for (var j = 0; j < labs.length; j++) {
        if (k == -2 && seeds[j] != -2) continue;
        final d = _distance(s.lab, labs[j]);
        if (d < best) {
          best = d;
          idx = j;
        }
      }
      assignment[k] = idx;
      for (var j = 0; j < 3; j++) {
        sums[idx][j] += s.rgb[j] * s.count;
      }
      sums[idx][3] += s.count;
    }
    if (pass < 2) {
      for (var i = 0; i < palette.length; i++) {
        if (seeds[i] != -2 && sums[i][3] > 0) {
          for (var j = 0; j < 3; j++) {
            palette[i][j] = sums[i][j] / sums[i][3];
          }
        }
      }
    }
  }
  final pad = pixels.contains(-1) ? 2 : 0,
      w = img.width + 2 * pad,
      h = img.height + 2 * pad,
      cells = List.filled(w * h, 0);
  final preview = im.Image(
    width: img.width,
    height: img.height,
    numChannels: 4,
  );
  for (var i = 0; i < pixels.length; i++) {
    if (pixels[i] == -1) continue;
    final n = assignment[pixels[i]]!, c = palette[n];
    final x = i % img.width, y = i ~/ img.width;
    cells[(y + pad) * w + x + pad] = n + 1;
    preview.setPixelRgba(x, y, c[0].round(), c[1].round(), c[2].round(), 255);
  }
  final walls = Uint8List(w * h), bits = Uint8List((w * h + 7) ~/ 8);
  if (pad > 0) {
    connectArtwork(cells, w, h);
    final floor = cells.lastIndexWhere((c) => c != 0) ~/ w;
    for (var y = 1; y <= floor; y++) {
      for (var x = 1; x < w - 1; x++) {
        final i = y * w + x;
        if (cells[i] != 0 || (y > 1 && y < floor && x > 1 && x < w - 2)) {
          continue;
        }
        walls[i] = 1;
        bits[i >> 3] |= 1 << (i & 7);
      }
    }
  }
  final runs = <int>[];
  for (final c in cells) {
    if (runs.isNotEmpty && runs[runs.length - 2] == c && runs.last < 255) {
      runs[runs.length - 1]++;
    } else {
      runs.addAll([c, 1]);
    }
  }
  final b = Board(w, h, cells, walls),
      seq = <({int color, int n, Set<int> options})>[],
      cap = math.max(28, (b.left / 95).ceil());
  int edges = 0, internal = 0;
  final occupied = b.left;
  for (var i = 0; i < cells.length; i++) {
    if (cells[i] == 0) continue;
    for (final j in [i - 1, i + 1, i - w, i + w]) {
      final other = j < 0 || j >= cells.length ? 0 : cells[j];
      if (other != cells[i]) {
        edges++;
        if (other != 0) internal++;
      }
    }
  }
  while (b.left > 0) {
    if (b.frontier.isEmpty) throw const FormatException('Unreachable artwork');
    final color = b.frontier.entries
        .reduce((a, e) => e.value.length > a.value.length ? e : a)
        .key;
    do {
      final opts = b.frontier.keys.toSet();
      int n = 0;
      while (n < cap && b.bite(color) >= 0) {
        n++;
      }
      seq.add((color: color, n: n, options: opts));
    } while (b.accessible(color));
  }
  final switches = [
    for (var i = 1; i < seq.length; i++)
      if (seq[i].color != seq[i - 1].color) i,
  ].length;
  final base =
      20 * math.log(palette.length) / math.log(24) +
      12 * math.min(1, (edges - internal) / (12 * math.sqrt(occupied))) +
      13 * switches / math.max(1, seq.length - 1) +
      5 * internal / math.max(1, edges);
  var gap = 101;
  Map<String, dynamic> best = {};
  for (final preference in [-12, -6, -3, -1, 0, 1, 3, 6, 12]) {
    for (var phase = 0; phase < 4; phase++) {
      final qs = List.generate(4, (_) => <List<int>>[]), solution = <int>[];
      int traps = 0;
      for (var i = seq.length - 1; i >= 0; i--) {
        final e = seq[i];
        var peak = double.negativeInfinity, selected = 0, blocked = 0;
        for (var j = 0; j < 4; j++) {
          final lane = (i + phase + j) % 4;
          int n = 0;
          for (var k = 0; k < 4; k++) {
            if (k != lane &&
                qs[k].isNotEmpty &&
                !e.options.contains(qs[k].last.first)) {
              n++;
            }
          }
          final score = preference * n - qs[lane].length * .5;
          if (score > peak) {
            peak = score;
            selected = lane;
            blocked = n;
          }
        }
        qs[selected].add([e.color, e.n]);
        solution.add(selected);
        traps += blocked;
      }
      final score = (1 + base + 49 * traps / (seq.length * 3)).round().clamp(
        1,
        100,
      );
      if ((score - target).abs() < gap) {
        gap = (score - target).abs();
        best = {
          'difficulty': score,
          'queues': [for (final q in qs) q.reversed.toList()],
          'solution': solution.reversed.toList(),
        };
      }
    }
  }
  final level = <String, dynamic>{
    ...best,
    'code': 'custom',
    'source': 'custom',
    'name': '',
    'category': 'custom',
    'w': w,
    'h': h,
    'colors': [
      for (final rgb in palette)
        '#${rgb.map((c) => c.round().toRadixString(16).padLeft(2, '0')).join()}',
    ],
    'thumb': base64Encode(im.encodePng(preview)),
    'pixels': base64Encode(runs),
    if (pad > 0) 'wall': base64Encode(bits),
    'fullArtwork': pad == 0,
    'targetDifficulty': target,
    'pixelDetail': detail,
    'queueVersion': 2,
    'extractionVersion': 4,
  };
  _verifyRound(level);
  return level;
}

void _verifyRound(Map<String, dynamic> level) {
  final board = boardFor(level);
  final heads = List.filled(laneCount, 0);
  for (final int lane in level['solution']) {
    final pair = level['queues'][lane][heads[lane]++];
    for (var i = 0; i < pair[1]; i++) {
      if (board.bite(pair[0]) < 0) {
        throw const FormatException('Unreachable color in generated round');
      }
    }
  }
  if (board.left != 0) {
    throw const FormatException('Incomplete generated solution');
  }
}
