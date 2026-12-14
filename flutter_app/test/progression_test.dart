import 'dart:convert';
import 'dart:io';
import 'package:flutter_test/flutter_test.dart';
import 'package:pixel_eaters/data/catalog.dart';
import 'package:pixel_eaters/data/custom_round.dart';
import 'package:pixel_eaters/data/player.dart';
import 'package:pixel_eaters/game/controller.dart';

void main() {
  final catalog = Catalog.parse(
    File('assets/data/levels.json').readAsStringSync(),
  );
  test(
    'Rewards, storage failure and concurrent purchases are atomic',
    () async {
      late String saved;
      final p = Player({}, persist: (s) async => saved = s);
      await Future.wait([p.buy(products.first), p.buy(products[3])]);
      expect(p.coins, 9700);
      expect(p.stock(Aid.pick), 3);
      await p.win(0, 3);
      final before = saved;
      await p.win(53, 2, practice: true);
      expect(saved, before);
      final copy = Player(jsonDecode(saved));
      expect(copy.rating(0), 3);
      expect(copy.coins, 9750);
      final failing = Player(
        {},
        persist: (_) async => throw StateError('failed'),
      );
      await expectLater(failing.win(0, 3), throwsStateError);
      expect(failing.stars, isEmpty);
    },
  );
  test('A star gate replays the latest weakest stage, then unlocks', () async {
    final p = Player({'stars': List.filled(10, 2)}, persist: (_) async {});
    expect(p.gated(100), true);
    expect(p.target(100), 9);
    expect(p.unlocked(10, 100), false);
    for (var i = 0; i < 5; i++) {
      await p.win(i, 3);
    }
    expect(p.target(100), 10);
    expect(p.unlocked(10, 100), true);
  });
  test(
    'Flight reserves its dock, pause freezes both clocks and strict disables aids',
    () {
      final g = GameController(catalog.campaign.first);
      expect(g.launch(g.level.data['solution'][0]), true);
      expect(g.slots.first, isNotNull);
      g.paused = true;
      g.advance(8000);
      expect(g.now, 0);
      expect(g.feedTime, 0);
      g.paused = false;
      g.advance(720);
      expect(g.slots.first!.landed, true);
      final strict = GameController(catalog.challenges.last);
      expect(strict.capacity, 1);
      expect(strict.use(Aid.hint), false);
    },
  );
  test(
    'Custom artwork converts to a playable stage and retains slot 41',
    () async {
      final original = File(catalog.campaign.first.original).readAsBytesSync();
      final round = createRound((original, 'standard', 27));
      final stage = Stage(round), game = GameController(stage, effects: false);
      final p = Player({}, persist: (_) async {});
      await p.saveRound({
        'id': 'custom-test',
        'name': 'A',
        'level': round,
        'slot': 40,
      });
      await p.saveRound({...p.custom.single, 'name': 'B'});
      expect(p.custom.single['slot'], 40);
      await expectLater(
        p.saveRound({'id': 'other', 'slot': 40}),
        throwsStateError,
      );
      for (final int lane in round['solution']) {
        expect(game.launch(lane), true);
        for (var i = 0; i < 300; i++) {
          game.advance(60);
          if (game.slots.every((s) => s == null)) break;
        }
      }
      expect(game.outcome, Outcome.won);
    },
  );
}
