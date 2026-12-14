import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../data/catalog.dart';
import 'design.dart';
import 'editor.dart';
import 'gallery.dart';
import 'play.dart';

Stage personalStage(Map entry) => Stage({
  ...Map<String, dynamic>.from(entry['level']),
  'code': entry['id'],
  'name': entry['name'],
  'source': 'custom',
});

class Trail extends StatefulWidget {
  const Trail({super.key, this.personal = false});
  final bool personal;
  @override
  State<Trail> createState() => _TrailState();
}

class _TrailState extends State<Trail> {
  final gate = TapGate();
  ScrollController? scroll;
  double _step = 0;
  void _focus(int index) {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final controller = scroll;
      if (!mounted || controller == null || !controller.hasClients) return;
      final offset = math.max(0, index - 1) * _step;
      controller.jumpTo(offset.clamp(0, controller.position.maxScrollExtent));
    });
  }

  @override
  void dispose() {
    scroll?.dispose();
    super.dispose();
  }

  Future<void> visit(int index, {bool edit = false}) async {
    final p = context.player;
    if (widget.personal) {
      final entry =
          p.custom.where((v) => v['slot'] == index).firstOrNull as Map?;
      if (p.data['personalFocus'] != index) {
        await p.change((m) => m['personalFocus'] = index);
      }
      if (!mounted) return;
      if (edit || entry == null) {
        await openPage(context, Editor(slot: index, entry: entry));
        if (mounted) _focus(p.data['personalFocus'] ?? index);
      } else {
        await openPage(
          context,
          Play(personalStage(entry), index, entry: entry),
        );
      }
    } else {
      final stages = context.catalog.campaign;
      if (p.unlocked(index, stages.length)) {
        final before = p.frontier(stages.length);
        await openPage(context, Play(stages[index], index, series: stages));
        if (mounted && p.frontier(stages.length) > before) {
          _focus(p.target(stages.length) + 1);
        }
      } else {
        final frontier = p.frontier(stages.length);
        notice(
          context,
          p.gated(stages.length)
              ? context
                    .tr(Msg.starGate)
                    .replaceAll('{need}', '25')
                    .replaceAll('{from}', '${frontier - 9}')
                    .replaceAll('{to}', '$frontier')
                    .replaceAll('{next}', '${frontier + 1}')
              : context.tr(Msg.lockedHint).replaceAll('{n}', '$index'),
        );
      }
    }
  }

  @override
  Widget build(BuildContext c) {
    final p = c.player, levels = c.catalog.campaign, personal = widget.personal;
    final target = personal
        ? (p.data['personalFocus'] as int? ?? 0)
        : p.target(levels.length);
    final count = personal
        ? null
        : math.min(levels.length, p.frontier(levels.length) + 6);
    final slots = {for (final e in p.custom) e['slot']: e};
    const headerHeight = 64.0;
    final header = TopLine(
      c.tr(personal ? Msg.myLevels : Msg.campaignTrail),
      onSecret: personal
          ? null
          : () {
              if (gate.tap()) openPage(c, const Gallery());
            },
      end: personal
          ? Candy(
              c.tr(Msg.myGallery),
              const Icon(Icons.collections_rounded),
              () => openPage(c, const Gallery(personal: true)),
            )
          : null,
    );
    final hasPreview = !personal && count != levels.length;
    return Frame(
      Stack(
        children: [
          Column(
            children: [
              const SizedBox(height: headerHeight),
              Expanded(
                child: LayoutBuilder(
                  builder: (c, box) {
                    final step = math.max(54.0, box.maxHeight / 6.5);
                    if (_step != 0 && step != _step) {
                      _focus(personal ? target : target + 1);
                    }
                    _step = step;
                    scroll ??= ScrollController(
                      initialScrollOffset:
                          math.max(0, personal ? target - 1 : target) * step,
                    );
                    return Stack(
                      children: [
                        Align(
                          child: ConstrainedBox(
                            constraints: const BoxConstraints(maxWidth: 500),
                            child: ListView.builder(
                              key: PageStorageKey(
                                personal ? 'personalTrail' : 'campaignTrail',
                              ),
                              controller: scroll,
                              reverse: true,
                              itemExtentBuilder: (index, _) =>
                                  index == count ? step / 2 : step,
                              padding: EdgeInsets.zero,
                              physics: const ClampingScrollPhysics(),
                              itemCount: count == null ? null : count + 1,
                              itemBuilder: (c, i) {
                                final side = i.isEven ? -.36 : .36;
                                final size = math.min(62.0, step - 5);
                                final width = size * 1.28;
                                final road = _Road(
                                  side,
                                  c.edge,
                                  width,
                                  first: i == 0,
                                  last:
                                      i == count ||
                                      (!personal && i == levels.length - 1),
                                );
                                if (i == count) {
                                  if (!hasPreview) {
                                    return const Center(
                                      child: Icon(
                                        Icons.flag_rounded,
                                        color: violet,
                                      ),
                                    );
                                  }
                                  return ClipRect(
                                    key: const ValueKey('preview-stage'),
                                    child: OverflowBox(
                                      alignment: Alignment.bottomCenter,
                                      minHeight: step,
                                      maxHeight: step,
                                      child: CustomPaint(
                                        painter: road,
                                        child: Align(
                                          alignment: Alignment(side, 0),
                                          child: ExcludeSemantics(
                                            child: IgnorePointer(
                                              child: Candy(
                                                '',
                                                const Icon(
                                                  Icons.lock_outline_rounded,
                                                ),
                                                null,
                                                size: size,
                                                width: width,
                                              ),
                                            ),
                                          ),
                                        ),
                                      ),
                                    ),
                                  );
                                }
                                final active = personal
                                    ? slots[i] != null
                                    : p.unlocked(i, levels.length);
                                final label = '${c.tr(Msg.mapRound)} ${i + 1}';
                                return CustomPaint(
                                  painter: road,
                                  child: Stack(
                                    alignment: Alignment.center,
                                    children: [
                                      Align(
                                        alignment: Alignment(side, 0),
                                        child: Candy(
                                          label,
                                          Row(
                                            mainAxisSize: MainAxisSize.min,
                                            children: [
                                              if (!active)
                                                Icon(
                                                  personal
                                                      ? Icons.add
                                                      : Icons.lock_outline,
                                                  size: 13,
                                                ),
                                              Text(
                                                '${i + 1}',
                                                style: TextStyle(
                                                  fontSize: size * .37,
                                                  fontWeight: FontWeight.w900,
                                                  color: i == target
                                                      ? const Color(0xff49324d)
                                                      : c.ink,
                                                ),
                                              ),
                                              if ((personal
                                                      ? (slots[i]?['stars'] ??
                                                            0)
                                                      : p.rating(i)) >
                                                  0)
                                                const Icon(
                                                  Icons.star_rounded,
                                                  color: Color(0xffc68114),
                                                  size: 13,
                                                ),
                                            ],
                                          ),
                                          () => visit(i),
                                          size: size,
                                          width: width,
                                          goldKey: i == target,
                                          onHold: personal && slots[i] != null
                                              ? () => visit(i, edit: true)
                                              : null,
                                        ),
                                      ),
                                      if (personal && slots[i] != null)
                                        Align(
                                          alignment: Alignment(
                                            side < 0 ? .32 : -.32,
                                            0,
                                          ),
                                          child: Candy(
                                            c.tr(Msg.editRound),
                                            const Icon(Icons.edit_rounded),
                                            () => visit(i, edit: true),
                                            size: 44,
                                          ),
                                        ),
                                    ],
                                  ),
                                );
                              },
                            ),
                          ),
                        ),
                      ],
                    );
                  },
                ),
              ),
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 10),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    if (!personal && p.gated(levels.length))
                      Text(
                        '★ ${p.blockStars(p.frontier(levels.length) - 10)} / 25',
                        semanticsLabel: c.tr(Msg.improveStars),
                      ),
                    Candy(
                      c.tr(personal ? Msg.createRound : Msg.startGame),
                      Text(
                        c
                            .tr(personal ? Msg.createRound : Msg.playStage)
                            .replaceAll('{n}', '${target + 1}'),
                        style: const TextStyle(
                          color: Color(0xff49324d),
                          fontWeight: FontWeight.w900,
                          fontSize: 19,
                        ),
                      ),
                      personal
                          ? () async {
                              final saved = await openPage<bool>(
                                c,
                                const Editor(),
                              );
                              if (saved == true && mounted) {
                                _focus(p.data['personalFocus'] ?? target);
                              }
                            }
                          : () => visit(target),
                      goldKey: true,
                      width: 222,
                      size: 54,
                    ),
                  ],
                ),
              ),
            ],
          ),
          if (personal || hasPreview)
            Positioned(
              top: 0,
              left: 0,
              right: 0,
              height: headerHeight + (personal ? 26 : 35),
              child: IgnorePointer(
                child: RepaintBoundary(
                  child: CustomPaint(
                    painter: _Cloud(c.night, personal ? 47 : 11),
                  ),
                ),
              ),
            ),
          header,
        ],
      ),
    );
  }
}

class _Road extends CustomPainter {
  _Road(
    this.side,
    this.color,
    this.width, {
    required this.first,
    required this.last,
  });
  final double side, width;
  final bool first, last;
  final Color color;
  @override
  void paint(Canvas c, Size s) {
    final mid = Offset((s.width + (s.width - width) * side) / 2, s.height / 2);
    final path = Path()..moveTo(mid.dx, mid.dy);
    if (!last) path.lineTo(s.width / 2, 0);
    if (!first) {
      path.moveTo(mid.dx, mid.dy);
      path.lineTo(s.width / 2, s.height);
    }
    c.drawPath(
      path,
      Paint()
        ..color = color
        ..style = PaintingStyle.stroke
        ..strokeWidth = 7
        ..strokeJoin = StrokeJoin.round,
    );
    c.drawPath(
      path,
      Paint()
        ..color = Colors.white.withValues(alpha: .4)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2,
    );
  }

  @override
  bool shouldRepaint(_Road old) =>
      side != old.side ||
      color != old.color ||
      first != old.first ||
      last != old.last ||
      width != old.width;
}

class _Cloud extends CustomPainter {
  const _Cloud(this.dark, this.seed);
  final bool dark;
  final int seed;
  static const _day = [
    0xffffffff,
    0xffdcb4f6,
    0xffb9d0fb,
    0xffbd92ec,
    0xfff6c1e9,
  ];
  static const _night = [
    0xff9a7ad8,
    0xff7b4fba,
    0xff5f73d4,
    0xff6747aa,
    0xffa768cc,
  ];
  // Match the web map's seeded generator on both Dart VM and JS.
  static int _mul32(int x, int y) =>
      (((x & 65535) * y) + (((x >>> 16) * y & 65535) << 16)).toUnsigned(32);
  @override
  void paint(Canvas c, Size s) {
    var state = seed;
    double random() {
      state = (state + 0x6d2b79f5).toUnsigned(32);
      var value = _mul32(state ^ (state >>> 15), 1 | state);
      value = ((value + _mul32(value ^ (value >>> 7), 61 | value)) ^ value)
          .toUnsigned(32);
      return (value ^ (value >>> 14)).toUnsigned(32) / 4294967296;
    }

    final cell = s.width < 520 ? 12.0 : 14.0;
    final phases = List.generate(3, (_) => random() * 6.3);
    final palette = dark ? _night : _day;
    final cloud = <({double size, Offset center, Color tint})>[];
    for (
      var i = (s.width * s.height / (cell * cell) * 1.6).round();
      i > 0;
      i--
    ) {
      final x = random() * s.width, y = random() * s.height, u = x / cell;
      final edge =
          s.height *
          (.61 +
              .16 * math.sin(u * .23 + phases[0]) +
              .1 * math.sin(u * .61 + phases[1]) +
              .06 * math.sin(u * 1.37 + phases[2]));
      final depth = (y - edge) / cell;
      if (random() > (depth < 0 ? .95 : .78 * math.exp(-depth * .7))) continue;
      final size =
          cell * (depth < -1.2 ? .45 + random() * .85 : .26 + random() * .55);
      final tint = Color(palette[(random() * 5).floor()]);
      final title = (1 - (x - s.width / 2).abs() / 100).clamp(0.0, 1.0);
      final alpha =
          (depth < -1.2 ? .55 + random() * .36 : .3 + random() * .44) *
          (1 - title * .72);
      final gleam = random() < .05;
      cloud.add((
        size: size,
        center: Offset(x, y),
        tint: tint.withValues(alpha: gleam ? 1 : alpha),
      ));
    }
    cloud.sort((a, b) => b.size.compareTo(a.size));
    c.clipRect(Offset.zero & s);
    final paint = Paint();
    for (final pixel in cloud) {
      final rect = Rect.fromCenter(
        center: pixel.center,
        width: pixel.size,
        height: pixel.size,
      );
      c.drawRRect(
        RRect.fromRectAndRadius(rect, Radius.circular(pixel.size * .24)),
        paint..color = pixel.tint,
      );
    }
  }

  @override
  bool shouldRepaint(_Cloud old) => dark != old.dark || seed != old.seed;
}
