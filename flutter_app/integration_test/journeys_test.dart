import 'dart:convert';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:pixel_eaters/data/vault_native.dart';
import 'package:pixel_eaters/data/catalog.dart';
import 'package:pixel_eaters/data/player.dart';
import 'package:pixel_eaters/game/controller.dart';
import 'package:pixel_eaters/main.dart';
import 'package:pixel_eaters/ui/design.dart';
import 'package:pixel_eaters/ui/editor.dart';
import 'package:pixel_eaters/ui/gallery.dart';
import 'package:pixel_eaters/ui/render.dart';
import 'package:pixel_eaters/ui/trail.dart';

class _ImagePicker extends FilePicker {
  _ImagePicker(this.file);
  final Uint8List file;
  @override
  Future<FilePickerResult?> pickFiles({
    String? dialogTitle,
    String? initialDirectory,
    FileType type = FileType.any,
    List<String>? allowedExtensions,
    Function(FilePickerStatus)? onFileLoading,
    bool allowCompression = false,
    int compressionQuality = 0,
    bool allowMultiple = false,
    bool withData = false,
    bool withReadStream = false,
    bool lockParentWindow = false,
    bool readSequential = false,
  }) async => FilePickerResult([
    PlatformFile(name: 'penguin.png', size: file.length, bytes: file),
  ]);
}

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  late Catalog catalog;
  setUpAll(() async {
    catalog = await Catalog.load();
  });
  Future<void> show(WidgetTester t, Player p) async {
    await t.pumpWidget(const SizedBox());
    await t.pump();
    await t.pumpWidget(PixelApp(player: p, catalog: catalog));
    await t.pumpAndSettle();
  }

  Player player([Map<String, dynamic>? data]) => Player({
    'settings': {
      'language': 'en',
      'sound': false,
      'effects': false,
      'speed': 'fast',
    },
    ...?data,
  }, persist: (_) async {});
  Finder candy(Msg msg) =>
      find.byWidgetPredicate((w) => w is Candy && w.label == msg.english);
  Future<void> click(WidgetTester t, Finder f) async {
    for (var i = 0; i < 50 && f.evaluate().isEmpty; i++) {
      await t.pump(const Duration(milliseconds: 100));
    }
    expect(f, findsWidgets);
    await t.ensureVisible(f.first);
    await t.tap(f.first);
    await t.pump();
    await t.pump(const Duration(milliseconds: 400));
  }

  GameController game(WidgetTester t) => t
      .widgetList<CustomPaint>(find.byType(CustomPaint))
      .map((w) => w.painter)
      .whereType<BoardView>()
      .single
      .game;
  Future<void> finish(WidgetTester t, Stage level) async {
    final g = game(t);
    for (final int lane in level.data['solution']) {
      await click(t, find.byKey(ValueKey('queue-$lane-0')));
      for (var n = 0; n < 160 && g.slots.any((s) => s != null); n++) {
        await t.pump(const Duration(milliseconds: 50));
      }
      expect(g.outcome, isNot(Outcome.lost));
    }
    for (
      var i = 0;
      i < 40 && find.text(Msg.won.english).evaluate().isEmpty;
      i++
    ) {
      await t.pump(const Duration(milliseconds: 100));
    }
    expect(find.text(Msg.won.english), findsOneWidget);
  }

  testWidgets('First win awards 50 and reveals stage seven', (t) async {
    final p = player();
    await show(t, p);
    await click(t, candy(Msg.startGame));
    expect(find.text('7'), findsNothing);
    await click(t, candy(Msg.startGame));
    await finish(t, catalog.campaign.first);
    expect(p.coins, 50);
    expect(p.rating(0), 3);
    await click(t, candy(Msg.home));
    expect(find.byType(Trail), findsOneWidget);
    expect(find.text('7'), findsOneWidget);
  });
  testWidgets('Returning player opens 54, hints, pauses and resumes', (
    t,
  ) async {
    final p = player({'stars': List.filled(53, 3)});
    await show(t, p);
    await click(t, candy(Msg.startGame));
    await click(t, candy(Msg.startGame));
    final g = game(t);
    expect(g.level.code, catalog.campaign[53].code);
    await click(t, candy(Msg.hint));
    expect(g.hint, isNotNull);
    await click(t, candy(Msg.pauseAction));
    final frozen = g.now;
    await t.pump(const Duration(milliseconds: 850));
    expect(g.now, frozen);
    await click(t, candy(Msg.resume));
    expect(find.text(Msg.pause.english), findsNothing);
  });
  testWidgets('Live wallet, aid stock, consumption and four visible rows', (
    t,
  ) async {
    final p = player({'stars': List.filled(53, 3), 'coins': 450});
    await show(t, p);
    await click(t, candy(Msg.startGame));
    await click(t, candy(Msg.startGame));
    for (var lane = 0; lane < 4; lane++) {
      final rows = game(t).queues[lane].length.clamp(0, 4);
      for (var row = 0; row < rows; row++) {
        expect(
          find.byKey(ValueKey('queue-$lane-$row')).hitTestable(),
          findsOneWidget,
        );
      }
    }
    await click(t, find.byType(WalletButton));
    await click(t, find.byKey(const ValueKey('coins-10k')));
    expect(find.text(' 10450'), findsOneWidget);
    await click(t, find.byKey(const ValueKey('aid-hint')));
    expect(find.text(' 10050'), findsOneWidget);
    expect(
      t.widget<Text>(find.byKey(const ValueKey('stock-hint'))).data?.trim(),
      '5',
    );
    await click(
      t,
      find.descendant(of: find.byType(Dialog), matching: candy(Msg.close)),
    );
    expect(find.byType(Dialog), findsNothing);
    expect(find.text('10050'), findsOneWidget);
    void checkHints(int n) {
      final badge = t.widget<Badge>(find.byKey(const ValueKey<Aid?>(Aid.hint)));
      expect((badge.label as Text).data, '$n');
    }

    checkHints(8);
    for (var i = 1; i <= 4; i++) {
      await click(t, candy(Msg.hint));
      checkHints(8 - i);
    }
    expect(p.stock(Aid.hint), 4);
    expect(p.coins, 10050);
  });
  testWidgets('Hidden gallery search and practice win preserve progress', (
    t,
  ) async {
    final p = player();
    await show(t, p);
    final logo = find.byKey(const ValueKey('game-logo'));
    for (var i = 0; i < 9; i++) {
      await t.tap(logo);
      await t.pump();
    }
    expect(find.byType(Gallery), findsNothing);
    await click(t, logo);
    await t.enterText(find.byType(TextField), '2');
    await t.pump();
    await click(t, find.text('#2'));
    await finish(t, catalog.campaign[1]);
    expect(p.stars, isEmpty);
    expect(p.coins, 0);
    await click(t, candy(Msg.home));
    expect(find.text('#2'), findsOneWidget);
    expect(find.text('#1'), findsNothing);
  });
  testWidgets('Create, play, edit, cancel and reload community slot 41', (
    t,
  ) async {
    final bytes = await rootBundle.load(catalog.campaign.first.original);
    final originalPicker = FilePicker.platform;
    FilePicker.platform = _ImagePicker(
      bytes.buffer.asUint8List(bytes.offsetInBytes, bytes.lengthInBytes),
    );
    addTearDown(() => FilePicker.platform = originalPicker);
    final vault = NativeVault(
      'journey-${DateTime.now().microsecondsSinceEpoch}.db',
    );
    addTearDown(() async {
      await (await vault.database).close();
    });
    final p = Player({
      ...player().data,
      'personalFocus': 40,
    }, persist: vault.write);
    await show(t, p);
    await click(t, candy(Msg.community));
    await click(t, find.text('41'));
    await click(t, find.text(Msg.selectImage.english));
    await t.enterText(find.byType(TextField).first, 'First');
    await click(t, candy(Msg.save));
    for (var i = 0; i < 100 && find.byType(Editor).evaluate().isNotEmpty; i++) {
      await t.pump(const Duration(milliseconds: 100));
    }
    await t.pumpAndSettle();
    expect(p.custom.single['slot'], 40);
    await click(t, find.text('41'));
    for (var i = 0; i < 50 && candy(Msg.pauseAction).evaluate().isEmpty; i++) {
      await t.pump(const Duration(milliseconds: 100));
    }
    expect(candy(Msg.pauseAction), findsOneWidget);
    expect(game(t).level.name(false), 'First');
    await click(t, candy(Msg.close));
    await t.pumpAndSettle();
    await t.longPress(find.text('41'));
    await t.pumpAndSettle();
    expect(find.byType(Editor), findsOneWidget);
    await t.enterText(find.byType(TextField).first, 'Saved');
    await click(t, candy(Msg.save));
    await t.pumpAndSettle();
    expect(p.custom.single['name'], 'Saved');
    await click(t, candy(Msg.editRound));
    await t.pumpAndSettle();
    expect(find.byType(Editor), findsOneWidget);
    await t.enterText(find.byType(TextField).first, 'Cancelled');
    await click(t, candy(Msg.close));
    final restored = Player(
      jsonDecode((await vault.read())!),
      persist: vault.write,
    );
    await show(t, restored);
    await click(t, candy(Msg.community));
    expect(find.text('41'), findsOneWidget);
    expect(restored.custom.single['name'], 'Saved');
  });
  testWidgets('Packaged catalogs and original artwork load offline', (t) async {
    await show(t, player());
    expect(catalog.campaign.length, 100);
    expect(catalog.challenges.length, 938);
    expect(catalog.challenges.last.strict, true);
    for (final s in [
      catalog.campaign.first,
      catalog.challenges.first,
      catalog.challenges.last,
    ]) {
      expect(
        (await rootBundle.load(s.original)).lengthInBytes,
        greaterThan(100),
      );
      expect(s.thumb, isNotEmpty);
    }
  });
}
