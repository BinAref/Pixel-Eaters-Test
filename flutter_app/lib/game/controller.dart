import 'dart:math' as math;
import '../data/catalog.dart';
import '../data/player.dart';
import '../engine/board.dart';
import '../engine/solver.dart';

enum Outcome { playing, won, lost }

class Occupant {
  Occupant(this.eater, this.lane, this.start, this.arrival);
  final Eater eater;
  final int lane;
  final double start, arrival;
  bool landed = false;
  double next = 0, exit = double.infinity, lastBite = -10000;
}

class BiteTrail {
  BiteTrail(this.cell, this.color, this.dock, this.time, this.duration);
  final int cell;
  final double duration;
  double progress(double clock) => ((clock - time) / duration).clamp(0.0, 1.0);
  final int color, dock;
  final double time;
}

class GameController {
  GameController(this.level, {this.effects = true, this.fast = false})
    : board = level.board() {
    total = board.left;
    int id = 0;
    queues = [
      for (final List q in level.data['queues'])
        [for (final pair in q) Eater(++id, pair[0], pair[1])],
    ];
    final heads = [0, 0, 0, 0];
    witness = [
      for (final int lane in level.data['solution'])
        queues[lane][heads[lane]++].id,
    ];
    board.origins = List.generate(
      6,
      (i) => (x: (i + .5) / 6 * board.width - .5, gap: 1.0),
    );
  }
  final Stage level;
  final Board board;
  late final int total;
  late List<List<Eater>> queues;
  late List<int> witness;
  final slots = List<Occupant?>.filled(6, null), trails = <BiteTrail>[];
  final remaining = {Aid.slot: 1, Aid.pick: 2, Aid.hint: 3, Aid.shuffle: 1};
  final borrowed = <Aid, int>{};
  int moves = 0, used = 0, boost = 1;
  int? hint;
  bool picking = false, extra = false, paused = false, effects, fast;
  double now = 0, feedTime = 0, boostUntil = 0;
  double? stalled;
  Outcome outcome = Outcome.playing;
  int get capacity => level.strict
      ? 1
      : extra
      ? 6
      : 5;
  int get free => slots.take(capacity).toList().indexOf(null);
  int get stars => math.max(1, 3 - used);
  double get speed => fast ? .42 : 1;
  double get flightMs => 260 * speed;
  double get exitMs => 310 * speed;
  bool get traveling => slots.nonNulls.any((s) => !s.landed);
  bool launch(int lane, [int at = 0]) {
    if (paused ||
        outcome != Outcome.playing ||
        lane < 0 ||
        lane >= queues.length ||
        free < 0 ||
        at < 0 ||
        at >= queues[lane].length ||
        at > 0 && !picking) {
      return false;
    }
    final e = queues[lane].removeAt(at);
    e.dock = free;
    slots[e.dock] = Occupant(e, lane, now, now + (effects ? 720 * speed : 1));
    if (at > 0) _spend(Aid.pick);
    moves++;
    picking = false;
    hint = null;
    witness.remove(e.id);
    stalled = null;
    return true;
  }

  void _spend(Aid a) {
    remaining[a] = remaining[a]! - 1;
    used++;
  }

  void accelerate() {
    if (!level.strict && !paused && outcome == Outcome.playing) {
      boost++;
      boostUntil = now + 20000;
    }
  }

  List<int>? _verified() {
    final trial = board.clone();
    var parked = settle(trial, [
      for (final s in slots.nonNulls) s.eater.copy(),
    ]);
    final byId = {for (final e in queues.expand((l) => l)) e.id: e};
    for (final id in witness) {
      if (parked.length >= capacity || !byId.containsKey(id)) return null;
      final e = byId[id]!.copy();
      e.dock = List.generate(
        capacity,
        (i) => i,
      ).firstWhere((i) => !parked.any((p) => p.dock == i));
      parked = settle(trial, [...parked, e]);
    }
    return trial.left == 0 ? witness : null;
  }

  bool use(Aid aid) {
    if (level.strict ||
        traveling ||
        paused ||
        outcome == Outcome.won ||
        remaining[aid] == 0) {
      return false;
    }
    if (aid == Aid.slot) {
      if (extra) return false;
      extra = true;
      outcome = Outcome.playing;
    } else {
      if (free < 0) return false;
      if (aid == Aid.pick) {
        picking = !picking;
        return true;
      }
      var plan = _verified();
      if (plan == null ||
          aid == Aid.hint &&
              plan.isNotEmpty &&
              !queues.any((q) => q.isNotEmpty && q.first.id == plan!.first)) {
        plan = solve(
          board,
          queues,
          [for (final s in slots.nonNulls) s.eater],
          capacity,
          unrestricted: aid == Aid.shuffle,
          budget: 850,
        );
      }
      if (plan == null || plan.isEmpty) return false;
      if (aid == Aid.hint) {
        hint = plan.first;
      } else {
        final items = {for (final e in queues.expand((l) => l)) e.id: e};
        final start =
            (queues.indexWhere(
                  (q) => q.isNotEmpty && q.first.id == plan!.first,
                ) +
                1) %
            4;
        queues = List.generate(4, (_) => <Eater>[]);
        for (var i = 0; i < plan.length; i++) {
          queues[(i + start) % 4].add(items[plan[i]]!);
        }
        witness = List.of(plan);
        hint = null;
      }
    }
    picking = false;
    _spend(aid);
    stalled = null;
    return true;
  }

  void advance(double elapsed) {
    if (paused || outcome != Outcome.playing || elapsed <= 0) return;
    final boosted = math.min(elapsed, math.max(0.0, boostUntil - now));
    now += elapsed;
    feedTime += elapsed + boosted * (boost - 1);
    if (now >= boostUntil) boost = 1;
    trails.removeWhere((t) => !effects || t.progress(feedTime) >= 1);
    for (var i = 0; i < capacity; i++) {
      final s = slots[i];
      if (s == null) continue;
      if (!s.landed && now >= s.arrival) {
        s.landed = true;
        s.next = feedTime + (effects ? 135 * speed : 0);
      }
      if (s.eater.left == 0 && feedTime >= s.exit) slots[i] = null;
    }
    for (var tick = 0; tick < 96; tick++) {
      Occupant? first;
      for (final s in slots.nonNulls) {
        if (s.landed &&
            s.eater.left > 0 &&
            s.next <= feedTime &&
            (first == null || s.next < first.next)) {
          first = s;
        }
      }
      if (first == null) break;
      final e = first.eater,
          path = board.biteWithPath(e.color, board.origins![e.dock]);
      if (path != null) {
        e.left--;
        first.lastBite = first.next;
        if (effects && first.next + flightMs > feedTime) {
          trails.add(
            BiteTrail(path.first, e.color, e.dock, first.next, flightMs),
          );
        }
        if (e.left == 0) {
          first.exit = first.next + (effects ? flightMs + exitMs : 1);
        }
      }
      first.next =
          (path == null ? feedTime : first.next) + (effects ? 82 : 57) * speed;
    }
    if (board.left == 0 && slots.every((s) => s == null)) {
      outcome = Outcome.won;
      return;
    }
    if (free < 0 &&
        !traveling &&
        slots.nonNulls.every(
          (s) => s.eater.left > 0 && !board.accessible(s.eater.color),
        )) {
      stalled ??= now;
      if (now - stalled! > (effects ? 700 : 100)) outcome = Outcome.lost;
    } else {
      stalled = null;
    }
  }
}
