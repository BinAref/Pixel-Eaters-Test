import 'dart:async';
import 'dart:convert';
import 'dart:math' as math;
import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import '../data/catalog.dart';
import '../data/player.dart';
import '../engine/solver.dart';
import '../game/controller.dart';
import 'design.dart';
import 'menus.dart';
import 'render.dart';
import '../game/sound.dart';

class Play extends StatefulWidget {
  const Play(
    this.stage,
    this.index, {
    super.key,
    this.practice = false,
    this.entry,
    this.series,
  });
  final Stage stage;
  final int index;
  final bool practice;
  final Map? entry;
  final List<Stage>? series;
  @override
  State<Play> createState() => _PlayState();
}

class _PlayState extends State<Play>
    with SingleTickerProviderStateMixin, WidgetsBindingObserver {
  late GameController game;
  late Stage stage;
  late int index;
  late Player player;
  late Ticker ticker;
  late Duration last;
  final boardKey = GlobalKey(),
      field = GlobalKey(),
      dockKeys = List.generate(6, (_) => GlobalKey()),
      laneKeys = List.generate(4, (_) => GlobalKey());
  ui.Image? atlas;
  bool modal = false, inactive = false, leaving = false;
  int revision = 0;
  Size? layout;
  final flightFrom = <int, Offset>{};
  @override
  void initState() {
    super.initState();
    stage = widget.stage;
    index = widget.index;
    game = GameController(stage);
    last = Duration.zero;
    ticker = createTicker(tick)..start();
    WidgetsBinding.instance.addObserver(this);
    loadAtlas();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    player = context.player;
    Sound.instance.music(player, !modal && !inactive);
    game.fast = player.setting(Setting.speed) == 'fast';
    game.effects =
        player.setting(Setting.effects) == true &&
        !MediaQuery.disableAnimationsOf(context);
  }

  Future<void> loadAtlas() async {
    final bytes = await rootBundle.load('assets/ui/character-frames.png');
    final codec = await ui.instantiateImageCodec(
      bytes.buffer.asUint8List(bytes.offsetInBytes, bytes.lengthInBytes),
    );
    final img = (await codec.getNextFrame()).image;
    codec.dispose();
    if (mounted) {
      setState(() => atlas = img);
    } else {
      img.dispose();
    }
  }

  void tick(Duration time) {
    final dt = (time - last).inMicroseconds / 1000;
    last = time;
    if (modal || inactive || leaving || game.outcome != Outcome.playing) return;
    if (game.slots.every((s) => s == null) && game.boost == 1) return;
    final left = game.board.left;
    game.advance(dt);
    if (!mounted) return;
    if (left != game.board.left) {
      Sound.instance.cue(Cue.bite, player, game.trails.lastOrNull?.color ?? 0);
    }
    setState(() => revision++);
    if (game.outcome != Outcome.playing) {
      modal = true;
      WidgetsBinding.instance.addPostFrameCallback((_) => result());
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    inactive = state != AppLifecycleState.resumed;
    if (inactive) {
      Sound.instance.music(player, false);
    } else if (!modal) {
      Sound.instance.music(player, true);
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    ticker.dispose();
    atlas?.dispose();
    Sound.instance.music(player, false);
    super.dispose();
  }

  Rect? bounds(GlobalKey key) {
    final obj = key.currentContext?.findRenderObject();
    if (obj is! RenderBox || !obj.hasSize) return null;
    return obj.localToGlobal(Offset.zero) & obj.size;
  }

  void geometry() {
    final box = bounds(boardKey);
    if (box == null) return;
    final b = game.board,
        r = BoardView.bounds(box.size, b.width, b.height).shift(box.topLeft);
    final u = r.width / b.width;
    for (var i = 0; i < (game.level.strict ? 1 : 6); i++) {
      final d = bounds(dockKeys[i]);
      if (d != null) {
        game.board.origins![i] = (
          x: (d.center.dx - r.left) / u - .5,
          gap: math.max(0.0, (d.center.dy - r.bottom) / u),
        );
      }
    }
  }

  void launch(int lane, [int at = 0, BuildContext? source]) {
    if (modal || leaving) return;
    geometry();
    final e = lane < game.queues.length && at < game.queues[lane].length
        ? game.queues[lane][at]
        : null;
    if (e == null) return;
    final origin = source?.findRenderObject();
    final rect = bounds(laneKeys[lane]);
    if (game.launch(lane, at)) {
      if (rect != null) {
        flightFrom[e.id] = origin is RenderBox && origin.hasSize
            ? origin.localToGlobal(origin.size.center(Offset.zero))
            : Offset(rect.center.dx, rect.top + 20);
      }
      Sound.instance.cue(Cue.launch, player);
      if (player.setting(Setting.vibration) == true) {
        HapticFeedback.selectionClick();
      }
      setState(() => revision++);
    }
  }

  Future<void> hold(Future<void> Function() action) async {
    if (modal || leaving) return;
    modal = true;
    Sound.instance.music(player, false);
    try {
      await action();
    } finally {
      modal = false;
      if (mounted && !leaving) Sound.instance.music(player, true);
    }
  }

  Future<void> refund() async {
    final amounts = {
      for (final a in Aid.values)
        if ((game.borrowed[a] ?? 0) > 0 && game.remaining[a]! > 0)
          a: math.min(game.borrowed[a]!, game.remaining[a]!),
    };
    if (amounts.isNotEmpty) {
      await player.change((m) {
        final b = m['bag'] ??= {};
        for (final e in amounts.entries) {
          b[e.key.name] = (b[e.key.name] ?? 0) + e.value;
        }
      });
      game.borrowed.clear();
    }
  }

  Future<void> leave() async {
    if (leaving) return;
    leaving = true;
    try {
      await refund();
      if (mounted) Navigator.pop(context);
    } catch (_) {
      leaving = false;
      if (mounted) notice(context, context.tr(Msg.saveCustomError));
    }
  }

  void reset() {
    game = GameController(
      stage,
      effects:
          player.setting(Setting.effects) == true &&
          !MediaQuery.disableAnimationsOf(context),
      fast: player.setting(Setting.speed) == 'fast',
    );
    flightFrom.clear();
    setState(() => revision++);
  }

  Future<void> pause() async => hold(() async {
    final c = context;
    final value = await showDialog<String>(
      context: c,
      builder: (d) => AlertDialog(
        title: Text(d.tr(Msg.pause)),
        content: art('mascot-happy', height: 90),
        actionsAlignment: MainAxisAlignment.center,
        actions: [
          Candy(
            d.tr(Msg.settings),
            const Icon(Icons.settings),
            () => settings(d),
          ),
          Candy(
            d.tr(Msg.resume),
            const Icon(Icons.play_arrow),
            () => Navigator.pop(d, 'play'),
            goldKey: true,
          ),
          Candy(
            d.tr(Msg.restart),
            const Icon(Icons.refresh),
            () => Navigator.pop(d, 'restart'),
          ),
          Candy(
            d.tr(Msg.home),
            const Icon(Icons.home),
            () => Navigator.pop(d, 'leave'),
          ),
        ],
      ),
    );
    if (value == 'restart') {
      await refund();
      reset();
    } else if (value == 'leave') {
      await leave();
    }
  });
  Future<void> use(Aid a) async {
    if (modal ||
        game.traveling ||
        game.outcome != Outcome.playing ||
        stage.strict) {
      return;
    }
    if (game.remaining[a] == 0) {
      if (a == Aid.slot) return;
      final fromBag = player.stock(a) > 0;
      modal = true;
      try {
        if (!fromBag) {
          final ok = await showDialog<bool>(
            context: context,
            builder: (d) => AlertDialog(
              title: Text(d.tr(Msg.getOneAid)),
              content: Text('100 ${d.tr(Msg.coins)}'),
              actions: [
                Candy(
                  d.tr(Msg.close),
                  const Icon(Icons.close),
                  () => Navigator.pop(d, false),
                ),
                Candy(
                  d.tr(Msg.buy),
                  const Icon(Icons.check),
                  () => Navigator.pop(d, true),
                  goldKey: true,
                ),
              ],
            ),
          );
          if (ok != true) return;
        }
        await player.change((m) {
          if (fromBag) {
            final bag = m['bag'];
            if ((bag?[a.name] ?? 0) < 1) throw StateError('bag');
            bag[a.name]--;
          } else {
            if ((m['coins'] ?? 0) < 100) throw StateError('coins');
            m['coins'] -= 100;
          }
        });
        game.remaining[a] = 1;
        game.borrowed[a] = (game.borrowed[a] ?? 0) + 1;
      } catch (_) {
        if (mounted) notice(context, context.tr(Msg.notEnoughCoins));
        return;
      } finally {
        modal = false;
      }
    }
    if (game.use(a)) {
      Sound.instance.cue(Cue.help, player);
      setState(() => revision++);
    } else if (mounted) {
      notice(
        context,
        context.tr(a == Aid.hint ? Msg.hintUnavailable : Msg.wait),
      );
    }
  }

  Future<void> result() async {
    if (!mounted) return;
    final won = game.outcome == Outcome.won;
    bool rewarded = false;
    if (won) {
      try {
        await player.win(
          index,
          game.stars,
          customId: widget.entry?['id'],
          practice: widget.practice,
        );
        rewarded = !widget.practice;
      } catch (_) {
        if (mounted) notice(context, context.tr(Msg.saveCustomError));
      }
    }
    if (!mounted) return;
    Sound.instance.cue(won ? Cue.win : Cue.lose, player);
    final canNext =
        won &&
        widget.series != null &&
        index + 1 < widget.series!.length &&
        (widget.practice || player.unlocked(index + 1, widget.series!.length));
    final next = await showDialog<String>(
      context: context,
      barrierDismissible: false,
      builder: (d) => PopScope(
        canPop: false,
        child: AlertDialog(
          title: Text(
            d.tr(won ? Msg.won : Msg.lost),
            textAlign: TextAlign.center,
          ),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (won)
                SizedBox(
                  height: 110,
                  child: widget.entry?['original'] != null
                      ? Image.memory(base64Decode(widget.entry!['original']))
                      : Image.asset(
                          stage.original,
                          errorBuilder: (_, e, s) => thumbnail(stage),
                        ),
                )
              else
                art('mascot-happy', height: 90),
              if (won)
                Text(
                  '★' * game.stars,
                  style: const TextStyle(color: gold, fontSize: 30),
                ),
              Text(
                won
                    ? '${d.tr(Msg.moves)} ${game.moves}${rewarded ? '  ·  +50' : ''}'
                    : d.tr(Msg.blocked),
                textAlign: TextAlign.center,
              ),
            ],
          ),
          actionsAlignment: MainAxisAlignment.center,
          actions: [
            Candy(
              d.tr(Msg.home),
              const Icon(Icons.home),
              () => Navigator.pop(d, 'leave'),
            ),
            if (!won && !stage.strict && !game.extra)
              Candy(
                d.tr(Msg.rescueAction),
                const Icon(Icons.add),
                () => Navigator.pop(d, 'rescue'),
                goldKey: true,
              ),
            Candy(
              d.tr(canNext ? Msg.next : Msg.retry),
              Icon(canNext ? Icons.skip_next : Icons.refresh),
              () => Navigator.pop(d, canNext ? 'next' : 'retry'),
              goldKey: won,
            ),
          ],
        ),
      ),
    );
    if (!mounted) return;
    if (next == 'leave') {
      await leave();
      return;
    }
    if (next == 'rescue') {
      game.use(Aid.slot);
    } else {
      await refund();
      if (canNext && next == 'next') stage = widget.series![++index];
      reset();
    }
    modal = false;
    setState(() => revision++);
  }

  Widget monster(
    Eater e,
    String pose,
    double amount, {
    double size = Sprite.dockSize,
  }) => SizedBox.square(
    dimension: size,
    child: atlas == null
        ? Icon(Icons.circle, color: Color(stage.colors[e.color - 1]))
        : CustomPaint(
            painter: Sprite(atlas!, stage.colors[e.color - 1], pose, amount),
          ),
  );
  Widget dockRow() => Directionality(
    textDirection: TextDirection.ltr,
    child: Row(
      children: [
        for (int i = 0; i < (stage.strict ? 1 : 6); i++)
          Expanded(
            child: Container(
              key: dockKeys[i],
              height: 51,
              margin: const EdgeInsets.symmetric(horizontal: 2),
              decoration: BoxDecoration(
                color: i == 5 && !game.extra
                    ? Colors.transparent
                    : context.cream,
                borderRadius: BorderRadius.circular(13),
                border: Border.all(color: context.edge),
              ),
              child: Builder(
                builder: (c) {
                  final s = game.slots[i];
                  if (s == null) {
                    return Icon(
                      i == 5 && !game.extra ? Icons.lock_outline : Icons.adjust,
                      color: c.edge,
                    );
                  }
                  if (!s.landed) {
                    return const Icon(Icons.trip_origin, color: gold);
                  }
                  final waiting = !game.board.accessible(s.eater.color),
                      t = game.feedTime - s.lastBite,
                      biting = game.effects && t < game.flightMs,
                      exiting = s.eater.left == 0 && !biting;
                  return Stack(
                    alignment: Alignment.center,
                    children: [
                      monster(
                        s.eater,
                        biting
                            ? 'bite'
                            : exiting
                            ? 'exit'
                            : waiting
                            ? 'sleep'
                            : 'idle',
                        biting
                            ? .5
                            : exiting
                            ? (t - game.flightMs) / game.exitMs
                            : 0,
                      ),
                      Align(
                        alignment: Alignment.bottomCenter,
                        child: count(s.eater.left),
                      ),
                    ],
                  );
                },
              ),
            ),
          ),
      ],
    ),
  );
  Widget count(int n) => DecoratedBox(
    decoration: BoxDecoration(
      color: gold,
      borderRadius: BorderRadius.circular(8),
    ),
    child: Padding(
      padding: const EdgeInsets.symmetric(horizontal: 4),
      child: Text(
        '$n',
        style: const TextStyle(
          color: Color(0xff39213d),
          fontSize: 11,
          height: 1.1,
          fontWeight: FontWeight.bold,
        ),
      ),
    ),
  );
  Widget lanes() => Directionality(
    textDirection: TextDirection.ltr,
    child: Row(
      children: [
        for (var l = 0; l < 4; l++)
          Expanded(
            child: Container(
              key: laneKeys[l],
              margin: const EdgeInsets.symmetric(horizontal: 3),
              decoration: BoxDecoration(
                color: context.cream,
                borderRadius: BorderRadius.circular(13),
                border: Border.all(color: context.edge),
              ),
              child: Column(
                children: [
                  Expanded(
                    child: LayoutBuilder(
                      builder: (context, box) {
                        const visibleRows = 4;
                        final rowHeight = box.maxHeight / visibleRows;
                        return ListView.builder(
                          key: ValueKey(game.picking),
                          primary: false,
                          padding: EdgeInsets.zero,
                          physics: game.picking
                              ? null
                              : const NeverScrollableScrollPhysics(),
                          itemCount: game.queues[l].length,
                          itemExtent: rowHeight,
                          itemBuilder: (c, i) {
                            final e = game.queues[l][i];
                            return Semantics(
                              key: ValueKey('queue-$l-$i'),
                              button: true,
                              label: '${c.tr(Msg.lane)} ${l + 1} · ${e.left}',
                              child: Builder(
                                builder: (itemContext) => InkWell(
                                  onTap: i == 0 || game.picking
                                      ? () => launch(l, i, itemContext)
                                      : null,
                                  child: ColoredBox(
                                    color: e.id == game.hint
                                        ? gold.withValues(alpha: .7)
                                        : Colors.transparent,
                                    child: Row(
                                      mainAxisAlignment:
                                          MainAxisAlignment.center,
                                      children: [
                                        Flexible(
                                          child: monster(
                                            e,
                                            i == 0 ? 'idle' : 'back',
                                            0,
                                            size: math.min(42.0, rowHeight - 3),
                                          ),
                                        ),
                                        count(e.left),
                                      ],
                                    ),
                                  ),
                                ),
                              ),
                            );
                          },
                        );
                      },
                    ),
                  ),
                  Text(
                    '${game.queues[l].length}',
                    style: TextStyle(fontSize: 11, color: context.ink),
                    semanticsLabel:
                        '${context.tr(Msg.remaining)} ${game.queues[l].length}',
                  ),
                ],
              ),
            ),
          ),
      ],
    ),
  );
  Widget aids({bool vertical = false}) => Wrap(
    direction: vertical ? Axis.vertical : Axis.horizontal,
    alignment: WrapAlignment.center,
    spacing: vertical ? 16 : 10,
    runSpacing: 10,
    children: [
      for (final a in [null, Aid.hint, Aid.pick, Aid.shuffle, Aid.slot])
        Badge(
          key: ValueKey(a),
          label: Text(
            a == null
                ? game.boost > 1
                      ? '${game.boost}×'
                      : '∞'
                : '${game.remaining[a]! + player.stock(a)}',
          ),
          child: Candy(
            context.tr(a == null ? Msg.boost : Msg.values.byName(a.name)),
            a == null ? art('aid-boost.svg', width: 28) : aidArt(a, 28),
            a == null ? () => setState(game.accelerate) : () => use(a),
            goldKey: a == Aid.pick && game.picking,
          ),
        ),
    ],
  );
  @override
  Widget build(BuildContext c) {
    final header = Row(
      children: [
        Candy(c.tr(Msg.close), const BackButtonIcon(), leave),
        const SizedBox(width: 5),
        Candy(c.tr(Msg.pauseAction), const Icon(Icons.pause), pause),
        Expanded(
          child: Text(
            index < 0
                ? stage.name(player.ar)
                : '${index + 1} · ${stage.name(player.ar)}',
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            textAlign: TextAlign.center,
            style: TextStyle(color: c.ink, fontWeight: FontWeight.w900),
          ),
        ),
        if (!stage.strict) WalletButton(() => hold(() => shop(c))),
      ],
    );
    final info = Row(
      children: [
        Text('${((game.total - game.board.left) * 100 / game.total).floor()}%'),
        const SizedBox(width: 8),
        Expanded(
          child: LinearProgressIndicator(
            value: 1 - game.board.left / game.total,
            color: violet,
          ),
        ),
        const SizedBox(width: 8),
        Icon(
          Icons.grid_view_rounded,
          size: 16,
          semanticLabel: c.tr(Msg.remaining),
        ),
        Text(' ${game.board.left}  '),
        Icon(Icons.touch_app_rounded, size: 16, semanticLabel: c.tr(Msg.moves)),
        Text(' ${game.moves}'),
      ],
    );
    return PopScope(
      canPop: leaving,
      onPopInvokedWithResult: (popped, _) {
        if (!popped && !modal) leave();
      },
      child: CallbackShortcuts(
        bindings: {
          for (int i = 0; i < 4; i++)
            SingleActivator(
              [
                LogicalKeyboardKey.digit1,
                LogicalKeyboardKey.digit2,
                LogicalKeyboardKey.digit3,
                LogicalKeyboardKey.digit4,
              ][i],
            ): () =>
                launch(i),
          const SingleActivator(LogicalKeyboardKey.keyP): pause,
          const SingleActivator(LogicalKeyboardKey.escape): pause,
        },
        child: Focus(
          autofocus: true,
          child: Frame(
            LayoutBuilder(
              builder: (c, b) {
                final wide =
                        b.maxWidth >= 600 && b.maxWidth / b.maxHeight > 1.25,
                    lh = (b.maxHeight * .23).clamp(
                      b.maxHeight < 500 ? 108.0 : 144.0,
                      200.0,
                    );
                if (layout != b.biggest) {
                  layout = b.biggest;
                  WidgetsBinding.instance.addPostFrameCallback(
                    (_) => geometry(),
                  );
                }
                final board = Padding(
                  padding: const EdgeInsets.all(5),
                  child: CustomPaint(
                    key: boardKey,
                    painter: BoardView(
                      game,
                      player.setting(Setting.shape),
                      c.night,
                      revision,
                    ),
                    child: const SizedBox.expand(),
                  ),
                );
                final center = Column(
                  children: [
                    if (!wide) header,
                    if (!wide)
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 5),
                        child: info,
                      ),
                    Expanded(child: board),
                    dockRow(),
                    const SizedBox(height: 7),
                    SizedBox(height: lh, child: lanes()),
                    if (!wide && !stage.strict)
                      Padding(
                        padding: const EdgeInsets.only(top: 8),
                        child: FittedBox(fit: BoxFit.scaleDown, child: aids()),
                      ),
                  ],
                );
                return Stack(
                  key: field,
                  children: [
                    Padding(
                      padding: const EdgeInsets.all(9),
                      child: wide
                          ? Row(
                              textDirection: TextDirection.ltr,
                              children: [
                                SizedBox(
                                  width: b.maxWidth > 900 ? 148 : 74,
                                  child: stage.strict
                                      ? null
                                      : Center(
                                          child: FittedBox(
                                            fit: BoxFit.scaleDown,
                                            child: aids(vertical: true),
                                          ),
                                        ),
                                ),
                                Expanded(child: center),
                                SizedBox(
                                  width: b.maxWidth > 900 ? 320 : 250,
                                  child: Column(
                                    mainAxisAlignment: MainAxisAlignment.center,
                                    children: [
                                      header,
                                      const SizedBox(height: 12),
                                      info,
                                    ],
                                  ),
                                ),
                              ],
                            )
                          : center,
                    ),
                    if (game.effects && game.trails.isNotEmpty)
                      Positioned.fill(
                        child: IgnorePointer(
                          child: CustomPaint(
                            painter: BiteOverlay(
                              game,
                              () => bounds(field),
                              () => bounds(boardKey),
                              (i) => bounds(dockKeys[i]),
                            ),
                          ),
                        ),
                      ),
                    for (final s in game.slots.nonNulls)
                      if (!s.landed &&
                          flightFrom[s.eater.id] != null &&
                          bounds(dockKeys[s.eater.dock]) != null &&
                          bounds(field) != null)
                        Builder(
                          builder: (_) {
                            final t =
                                    ((game.now - s.start) /
                                            (s.arrival - s.start))
                                        .clamp(0.0, 1.0),
                                at =
                                    Offset.lerp(
                                      flightFrom[s.eater.id],
                                      bounds(dockKeys[s.eater.dock])!.center,
                                      t,
                                    )! -
                                    bounds(field)!.topLeft;
                            return Positioned(
                              left: at.dx - 20,
                              top: at.dy - 20 - 28 * math.sin(t * math.pi),
                              child: IgnorePointer(
                                child: monster(
                                  s.eater,
                                  t < .25 ? 'walk' : 'jump',
                                  t,
                                ),
                              ),
                            );
                          },
                        ),
                  ],
                );
              },
            ),
          ),
        ),
      ),
    );
  }
}
