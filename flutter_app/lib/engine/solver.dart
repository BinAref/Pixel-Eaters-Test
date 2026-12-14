import 'board.dart';

class Eater {
  Eater(this.id, this.color, this.left, {this.dock = -1});
  final int id, color;
  int left, dock;
  Eater copy() => Eater(id, color, left, dock: dock);
}

List<Eater> settle(Board board, List<Eater> active) {
  bool changed;
  do {
    changed = false;
    for (final e in active) {
      if (e.left > 0 && board.bite(e.color, board.origins?[e.dock]) != -1) {
        e.left--;
        changed = true;
      }
    }
  } while (changed);
  return active.where((e) => e.left > 0).toList();
}

List<int>? solve(
  Board board,
  List<List<Eater>> queues,
  List<Eater> active,
  int slots, {
  bool unrestricted = false,
  int budget = 500,
}) {
  List<int>? search(Board b, List<List<Eater>> lanes, List<Eater> parked) {
    if (b.left == 0) return [];
    if (budget-- <= 0 || parked.length >= slots) return null;
    final seen = <(int, int)>{}, choices = <Eater>[];
    for (final lane in lanes) {
      for (final e in unrestricted ? lane : lane.take(1)) {
        if (!unrestricted || seen.add((e.color, e.left))) choices.add(e);
      }
    }
    final ordered = [
      ...choices.where((e) => b.accessible(e.color)),
      if (!unrestricted) ...choices.where((e) => !b.accessible(e.color)),
    ];
    for (final e in ordered) {
      if (budget <= 0) break;
      final next = b.clone(), launch = e.copy();
      launch.dock = List.generate(
        slots,
        (i) => i,
      ).firstWhere((i) => parked.every((p) => p.dock != i));
      final remaining = settle(next, [...parked.map((e) => e.copy()), launch]);
      if (!unrestricted && next.left == b.left && remaining.length >= slots) {
        continue;
      }
      final rest = search(next, [
        for (final l in lanes) l.where((p) => p.id != e.id).toList(),
      ], remaining);
      if (rest != null) return [e.id, ...rest];
    }
    return null;
  }

  final current = board.clone();
  return search(
    current,
    queues,
    settle(current, active.map((e) => e.copy()).toList()),
  );
}
