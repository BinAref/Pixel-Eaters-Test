import 'dart:math' as math;
import 'package:flutter/material.dart';

enum GameSymbol { profile, settings, hint, coin }

/// All outlines and highlights fit inside the same square view box.
class GameIcon extends StatelessWidget {
  const GameIcon(this.symbol, {super.key, this.size = 38});
  final GameSymbol symbol;
  final double size;
  @override
  Widget build(BuildContext context) =>
      CustomPaint(size: Size.square(size), painter: _SymbolPainter(symbol));
}

class _SymbolPainter extends CustomPainter {
  const _SymbolPainter(this.symbol);
  final GameSymbol symbol;
  static const _outline = Color(0xff56206e);
  static const _grape = [
    Color(0xffedabff),
    Color(0xffad4bf4),
    Color(0xff7e25b1),
  ];
  static const _sun = [Color(0xffffef8c), Color(0xffffca16), Color(0xffff920e)];

  @override
  void paint(Canvas canvas, Size size) {
    canvas.save();
    canvas.scale(size.shortestSide / 48);
    final line = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.3
      ..strokeJoin = StrokeJoin.round
      ..strokeCap = StrokeCap.round
      ..color = _outline;
    void fill(Path path, List<Color> colors, {Color border = _outline}) {
      final paint = Paint()
        ..shader = LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: colors,
        ).createShader(path.getBounds());
      canvas.drawPath(path, paint);
      canvas.drawPath(path, line..color = border);
    }

    void gleam(Offset center, double radius) {
      canvas.drawArc(
        Rect.fromCircle(center: center, radius: radius),
        math.pi * 1.12,
        .78,
        false,
        line..color = Colors.white.withValues(alpha: .85),
      );
    }

    switch (symbol) {
      case GameSymbol.profile:
        final body = Path()
          ..moveTo(6, 38)
          ..cubicTo(6, 21, 42, 21, 42, 38)
          ..quadraticBezierTo(42, 43, 36, 43)
          ..lineTo(12, 43)
          ..quadraticBezierTo(6, 43, 6, 38)
          ..close();
        fill(body, _grape);
        const head = Offset(24, 16);
        fill(
          Path()..addOval(Rect.fromCircle(center: head, radius: 11)),
          _grape,
        );
        gleam(head, 7.5);
      case GameSymbol.settings:
        final gear = Path()..fillType = PathFillType.evenOdd;
        for (var tooth = 0; tooth < 8; tooth++) {
          for (final point in const [
            (-.5, 15.0),
            (-.31, 15.5),
            (-.23, 20.5),
            (.23, 20.5),
            (.31, 15.5),
          ]) {
            final angle = (tooth + point.$1) * math.pi / 4;
            final x = 24 + point.$2 * math.cos(angle),
                y = 24 + point.$2 * math.sin(angle);
            if (tooth == 0 && point.$1 == -.5) {
              gear.moveTo(x, y);
            } else {
              gear.lineTo(x, y);
            }
          }
        }
        gear.close();
        gear.addOval(Rect.fromCircle(center: const Offset(24, 24), radius: 7));
        fill(gear, _sun, border: const Color(0xffae4a15));
        gleam(const Offset(24, 24), 11);
      case GameSymbol.hint:
        final bulb = Path()
          ..moveTo(17, 32)
          ..cubicTo(17, 28, 10, 27, 10, 17)
          ..cubicTo(10, -1, 38, -1, 38, 17)
          ..cubicTo(38, 27, 31, 28, 31, 32)
          ..close();
        fill(bulb, _sun, border: const Color(0xffb95d17));
        fill(
          Path()..addRRect(
            RRect.fromRectAndRadius(
              const Rect.fromLTWH(16, 32, 16, 11),
              const Radius.circular(5),
            ),
          ),
          _grape,
        );
        gleam(const Offset(24, 17), 9);
        canvas.drawLine(
          const Offset(17, 37),
          const Offset(31, 37),
          line..color = _outline,
        );
      case GameSymbol.coin:
        const center = Offset(24, 24);
        fill(
          Path()..addOval(Rect.fromCircle(center: center, radius: 21)),
          _sun,
          border: const Color(0xffb75d16),
        );
        canvas.drawCircle(center, 15, line..color = const Color(0xffdc8513));
        gleam(center, 18);
        fill(
          Path()
            ..moveTo(15, 20)
            ..lineTo(20, 24)
            ..lineTo(24, 17)
            ..lineTo(28, 24)
            ..lineTo(33, 20)
            ..lineTo(30, 30)
            ..lineTo(18, 30)
            ..close(),
          _sun,
          border: const Color(0xffd57c14),
        );
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(_SymbolPainter old) => old.symbol != symbol;
}
