import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pixel_eaters/data/catalog.dart';
import 'package:pixel_eaters/data/player.dart';
import 'package:pixel_eaters/main.dart';
import 'package:pixel_eaters/ui/design.dart';
import 'package:pixel_eaters/ui/gallery.dart';
import 'package:pixel_eaters/ui/trail.dart';
import 'package:pixel_eaters/ui/render.dart';

void main() {
  final catalog = Catalog.parse(
    File('assets/data/levels.json').readAsStringSync(),
  );
  test('Each pixel flies from its cell to its own open mouth', () {
    const board = Rect.fromLTWH(10, 20, 120, 160);
    for (var i = 0; i < 6; i++) {
      final dock = Rect.fromLTWH(12 + i * 44, 200, 40, 50);
      Offset point(double t) => BiteOverlay.position(board, 6, 7, dock, t);
      expect(point(0), const Offset(40, 50));
      expect(point(1), dock.center + const Offset(0, 6));
      expect(point(.5), Offset.lerp(point(0), point(1), .5));
    }
  });
  for (final config in [
    (const Size(390, 844), 'ar', 'light'),
    (const Size(1366, 768), 'en', 'dark'),
  ]) {
    testWidgets('Home, map and practice entrance at ${config.$1}', (
      tester,
    ) async {
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = config.$1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final player = Player({
        'settings': {'language': config.$2, 'theme': config.$3, 'sound': false},
      }, persist: (_) async {});
      await tester.pumpWidget(PixelApp(player: player, catalog: catalog));
      await tester.pumpAndSettle();
      final play = player.ar ? Msg.startGame.arabic : Msg.startGame.english;
      await tester.tap(find.text(play));
      await tester.pumpAndSettle();
      expect(find.byType(Trail), findsOneWidget);
      expect(find.text('6'), findsOneWidget);
      expect(find.text('7'), findsNothing);
      final half = tester.getRect(find.byKey(const ValueKey('preview-stage')));
      expect(half.top, closeTo(64, .01));
      expect(half.bottom, lessThan(tester.getCenter(find.text('6')).dy));
      await tester.tap(find.byType(BackButtonIcon));
      await tester.pumpAndSettle();
      for (var i = 0; i < 9; i++) {
        await tester.tap(find.byKey(const ValueKey('game-logo')));
        await tester.pump(const Duration(milliseconds: 50));
      }
      expect(find.byType(Gallery), findsNothing);
      await tester.tap(find.byKey(const ValueKey('game-logo')));
      await tester.pumpAndSettle();
      expect(find.byType(Gallery), findsOneWidget);
      await tester.enterText(find.byType(TextField), '54');
      await tester.pumpAndSettle();
      expect(find.text('#54'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  }
}
