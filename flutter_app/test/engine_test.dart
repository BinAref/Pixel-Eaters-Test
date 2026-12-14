import 'dart:convert';
import 'dart:io';
import 'package:flutter_test/flutter_test.dart';
import 'package:pixel_eaters/engine/board.dart';
import 'package:pixel_eaters/engine/solver.dart';

void main() {
  test(
    'Every solution eats exactly the original JavaScript sequence',
    () {
      final data = jsonDecode(
        File('assets/data/levels.json').readAsStringSync(),
      );
      final trace = jsonDecode(
        File('test/fixtures/bites.json').readAsStringSync(),
      );
      expect(data['campaign'].length, greaterThanOrEqualTo(100));
      expect(data['challenges'].length, 938);
      for (final level in [...data['campaign'], ...data['challenges']]) {
        final board = boardFor(level),
            reference = base64Decode(
              trace['${level['source']}/${level['code']}'],
            );
        final heads = [0, 0, 0, 0];
        var offset = 0, step = 0;
        for (final int lane in level['solution']) {
          final data = level['queues'][lane][heads[lane]++];
          final origin = (
            x: (((step++ * 7 + lane) % 6 + .5) / 6) * board.width - .5,
            gap: 1.0,
          );
          for (var i = 0; i < data[1]; i++) {
            final path = board.biteWithPath(data[0], origin);
            final want = reference[offset++] | (reference[offset++] << 8);
            if (path == null || path.first != want) {
              fail(
                '${level['code']} step $step: expected $want, got ${path?.first}',
              );
            }
          }
        }
        expect(board.left, 0);
        expect(offset, reference.length);
      }
    },
    timeout: const Timeout(Duration(minutes: 4)),
  );
  test('Walls, ordered frontier, solver and difficulty', () {
    final b = Board(3, 2, [1, 1, 2, 0, 0, 0]);
    expect(b.reachableCount(1), 2);
    expect(b.left, 3);
    expect(
      solve(
        b,
        [
          [Eater(1, 1, 2)],
          [Eater(2, 2, 1)],
          [],
          [],
        ],
        [],
        5,
      ),
      [1, 2],
    );
    expect(
      [
        1,
        10,
        11,
        20,
        21,
        30,
        31,
        50,
        51,
        80,
        81,
        90,
        91,
        95,
      ].map(campaignDifficulty),
      [10, 30, 31, 50, 51, 70, 70, 80, 81, 90, 90, 95, 96, 100],
    );
  });
}
