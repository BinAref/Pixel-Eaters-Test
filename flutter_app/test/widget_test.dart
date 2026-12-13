import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pixel_eaters/data/catalog.dart';
import 'package:pixel_eaters/data/player.dart';
import 'package:pixel_eaters/main.dart';
import 'package:pixel_eaters/ui/design.dart';
import 'package:pixel_eaters/ui/gallery.dart';
import 'package:pixel_eaters/ui/trail.dart';

void main() {
  final catalog = Catalog.parse(
    File('assets/data/levels.json').readAsStringSync(),
  );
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
        'settings': {'language': config.$2, 'theme': config.$3},
      }, persist: (_) async {});
      await tester.pumpWidget(PixelApp(player: player, catalog: catalog));
      await tester.pumpAndSettle();
      final play = player.ar ? Msg.startGame.arabic : Msg.startGame.english;
      await tester.tap(find.text(play));
      await tester.pumpAndSettle();
      expect(find.byType(Trail), findsOneWidget);
      expect(find.text('6'), findsOneWidget);
      expect(find.text('7'), findsNothing);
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
