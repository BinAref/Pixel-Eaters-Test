import 'dart:math' as math;
import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import '../data/catalog.dart';
import '../game/controller.dart';

class BoardView extends CustomPainter {
  BoardView(this.game, this.shape, this.dark, this.revision);
  final GameController game;
  final String shape;
  final bool dark;
  final int revision;
  static Rect bounds(Size size, int w, int h) {
    final n = math.min(size.width / w, size.height / h);
    return Rect.fromCenter(
      center: size.center(Offset.zero),
      width: w * n,
      height: h * n,
    );
  }

  @override
  void paint(Canvas canvas, Size s) {
    final b = game.board,
        r = bounds(s, b.width, b.height),
        u = r.width / b.width;
    final paint = Paint()..isAntiAlias = false;
    canvas.drawRRect(
      RRect.fromRectAndRadius(r, const Radius.circular(6)),
      paint..color = dark ? const Color(0xff29233b) : const Color(0xffeadff3),
    );
    for (int i = 0; i < b.cells.length; i++) {
      final x = i % b.width, y = i ~/ b.width, cell = b.cells[i];
      final rect = Rect.fromLTWH(
        r.left + x * u,
        r.top + y * u,
        u,
        u,
      ).deflate(u * .045);
      if (cell == 0) {
        if (b.walls[i] != 0) {
          canvas.drawRect(rect, paint..color = const Color(0xff71647b));
          canvas.drawLine(
            rect.bottomLeft,
            rect.topRight,
            paint..color = const Color(0xffab9eb6),
          );
        }
        continue;
      }
      final col = Color(game.level.colors[cell - 1]);
      paint.color = col;
      switch (shape) {
        case 'circle':
          canvas.drawCircle(rect.center, rect.width * .5, paint);
        case 'square':
          canvas.drawRect(rect, paint);
        case 'hex':
        case 'star':
        case 'jewel':
          final n = shape == 'star'
                  ? 10
                  : shape == 'hex'
                  ? 6
                  : 4,
              path = Path();
          for (int j = 0; j < n; j++) {
            final a = j * math.pi * 2 / n - math.pi / 2,
                rad = rect.width * (shape == 'star' && j.isOdd ? .26 : .51),
                p = rect.center + Offset(math.cos(a), math.sin(a)) * rad;
            if (j == 0) {
              path.moveTo(p.dx, p.dy);
            } else {
              path.lineTo(p.dx, p.dy);
            }
          }
          canvas.drawPath(path..close(), paint);
        default:
          canvas.drawRRect(
            RRect.fromRectAndRadius(rect, Radius.circular(u * .2)),
            paint,
          );
      }
      if (u > 6) {
        canvas.drawLine(
          rect.topLeft + Offset(u * .2, u * .1),
          rect.topRight + Offset(-u * .2, u * .1),
          paint..color = Colors.white30,
        );
      }
    }
    for (final t in game.trails) {
      final a = ((game.feedTime - t.time) / (260 * game.speed)).clamp(0.0, 1.0);
      final pos = a * t.path.length,
          j = pos.floor().clamp(0, t.path.length - 1),
          cell = t.path[j],
          k = t.path[math.min(j + 1, t.path.length - 1)];
      final p =
          Offset.lerp(
            Offset((cell % b.width + .5) * u, (cell ~/ b.width + .5) * u),
            Offset((k % b.width + .5) * u, (k ~/ b.width + .5) * u),
            pos - j,
          )! +
          r.topLeft;
      canvas.drawCircle(
        p,
        u * .35,
        paint..color = Color(game.level.colors[t.color - 1]),
      );
    }
  }

  @override
  bool shouldRepaint(BoardView old) =>
      old.revision != revision ||
      old.shape != shape ||
      old.dark != dark ||
      old.game != game;
}

const frames = <String, List<List<int>>>{
  'idle': [
    [196, 45, 185, 181],
  ],
  'back': [
    [612, 45, 185, 181],
  ],
  'walk': [
    [1030, 42, 155, 177],
    [1218, 42, 155, 177],
    [1400, 42, 157, 177],
    [1582, 42, 162, 177],
  ],
  'jump': [
    [193, 369, 151, 148],
    [358, 369, 146, 148],
    [518, 326, 147, 149],
    [673, 319, 149, 148],
    [832, 367, 151, 151],
  ],
  'bite': [
    [1173, 343, 171, 165],
    [1376, 343, 169, 165],
    [1576, 343, 169, 165],
  ],
  'sleep': [
    [155, 648, 154, 151],
    [327, 651, 153, 148],
    [492, 660, 157, 140],
    [662, 626, 164, 174],
  ],
  'exit': [
    [1026, 646, 148, 153],
    [1185, 646, 147, 153],
    [1334, 645, 150, 154],
    [1490, 653, 130, 147],
    [1623, 680, 126, 117],
  ],
};

class Sprite extends CustomPainter {
  Sprite(this.atlas, this.color, this.pose, [this.progress = 0]);
  final ui.Image atlas;
  final int color;
  final String pose;
  final double progress;
  @override
  void paint(Canvas canvas, Size size) {
    final f = frames[pose]!,
        a = f[(progress.clamp(0, .9999) * f.length).floor()];
    final src = Rect.fromLTWH(
          a[0].toDouble(),
          a[1].toDouble(),
          a[2].toDouble(),
          a[3].toDouble(),
        ),
        dst = applyBoxFit(BoxFit.contain, src.size, size).destination;
    final c = Color(color);
    final m = <double>[];
    for (final v in [c.r, c.g, c.b]) {
      m.addAll([.2126 * v, .7152 * v, .0722 * v, 0, 8]);
    }
    m.addAll([0, 0, 0, 1, 0]);
    canvas.drawImageRect(
      atlas,
      src,
      Rect.fromCenter(
        center: size.center(Offset.zero),
        width: dst.width,
        height: dst.height,
      ),
      Paint()
        ..filterQuality = FilterQuality.low
        ..colorFilter = ColorFilter.matrix(m),
    );
  }

  @override
  bool shouldRepaint(Sprite old) =>
      pose != old.pose || color != old.color || progress != old.progress;
}

Widget thumbnail(Stage level) => Image.memory(
  level.thumb,
  fit: BoxFit.contain,
  filterQuality: FilterQuality.none,
  gaplessPlayback: true,
);
