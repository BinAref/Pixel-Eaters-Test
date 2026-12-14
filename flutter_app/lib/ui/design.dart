import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';
import '../data/player.dart';
import '../data/catalog.dart';
import '../game/sound.dart';
import 'words.dart';
import 'symbols.dart';
export 'words.dart';

class GameScope extends InheritedNotifier<Player> {
  const GameScope({
    super.key,
    required Player player,
    required this.catalog,
    required super.child,
  }) : super(notifier: player);
  final Catalog catalog;
  static GameScope of(BuildContext c) =>
      c.dependOnInheritedWidgetOfExactType<GameScope>()!;
}

extension GameContext on BuildContext {
  void tapSound() => Sound.instance.cue(Cue.tap, player);
  Player get player => GameScope.of(this).notifier!;
  Catalog get catalog => GameScope.of(this).catalog;
  String tr(Msg m) => player.ar ? m.arabic : m.english;
  bool get night => Theme.of(this).brightness == Brightness.dark;
  Color get ink => night ? const Color(0xfff6ecff) : const Color(0xff381c61);
  Color get cream => night ? const Color(0xff3b295d) : const Color(0xfffffaff);
  Color get edge => night ? const Color(0xff7959a8) : const Color(0xffcfb7e7);
}

const violet = Color(0xff7b44bd), gold = Color(0xffffbf16);
Widget art(
  String name, {
  double? width,
  double? height,
  BoxFit fit = BoxFit.contain,
}) {
  final symbol = switch (name) {
    'gear' => GameSymbol.settings,
    'avatar' => GameSymbol.profile,
    'coin' => GameSymbol.coin,
    'aid-hint' => GameSymbol.hint,
    _ => null,
  };
  if (symbol != null) return GameIcon(symbol, size: width ?? height ?? 38);
  if (name.endsWith('.svg')) {
    return SvgPicture.asset(
      'assets/ui/$name',
      width: width,
      height: height,
      fit: fit,
    );
  }
  return Image.asset(
    'assets/ui/$name.webp',
    width: width,
    height: height,
    fit: fit,
    filterQuality: FilterQuality.high,
    excludeFromSemantics: true,
  );
}

class WalletButton extends StatelessWidget {
  const WalletButton(this.open, {super.key});
  final VoidCallback open;
  @override
  Widget build(BuildContext c) => Candy(
    '${c.tr(Msg.coins)} · ${c.player.coins}',
    Padding(
      padding: const EdgeInsets.symmetric(horizontal: 7),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          art('coin', width: 23),
          const SizedBox(width: 4),
          Flexible(
            child: FittedBox(
              fit: BoxFit.scaleDown,
              child: Text(
                '${c.player.coins}',
                style: TextStyle(color: c.ink, fontWeight: FontWeight.w900),
              ),
            ),
          ),
        ],
      ),
    ),
    open,
    width: 94,
  );
}

Widget aidArt(Aid aid, double width) => art(switch (aid) {
  Aid.hint => 'aid-hint',
  Aid.pick => 'mascot-happy',
  Aid.shuffle => 'aid-shuffle.svg',
  Aid.slot => 'aid-slot',
}, width: width);

class Candy extends StatelessWidget {
  const Candy(
    this.label,
    this.child,
    this.onTap, {
    super.key,
    this.goldKey = false,
    this.size = 48,
    this.width,
    this.onHold,
  });
  final String label;
  final Widget child;
  final VoidCallback? onTap, onHold;
  final bool goldKey;
  final double size;
  final double? width;
  @override
  Widget build(BuildContext c) {
    final radius = BorderRadius.circular(math.min(21, size * .31));
    VoidCallback? audible(VoidCallback? action) => action == null
        ? null
        : () {
            c.tapSound();
            action();
          };
    final tap = audible(onTap), hold = audible(onHold);
    return Semantics(
      label: label,
      button: true,
      enabled: onTap != null,
      onTap: tap,
      onLongPress: hold,
      child: Tooltip(
        excludeFromSemantics: true,
        message: label,
        child: ExcludeSemantics(
          child: DecoratedBox(
            decoration: BoxDecoration(
              borderRadius: radius,
              border: Border.all(
                color: goldKey ? const Color(0xffd68e23) : c.edge,
                width: 1.4,
              ),
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: goldKey
                    ? [const Color(0xffffe38a), gold]
                    : [
                        c.cream,
                        c.night
                            ? const Color(0xff4e3670)
                            : const Color(0xffede0fb),
                      ],
              ),
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: .16),
                  offset: const Offset(0, 3),
                  blurRadius: 2,
                ),
              ],
            ),
            child: Material(
              color: Colors.transparent,
              child: InkWell(
                onTap: tap,
                onLongPress: hold,
                borderRadius: radius,
                child: SizedBox(
                  width: width ?? size,
                  height: size,
                  child: Center(
                    child: IconTheme(
                      data: IconThemeData(
                        color: goldKey ? const Color(0xff4c285e) : c.ink,
                        size: size * .48,
                      ),
                      child: child,
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class Frame extends StatelessWidget {
  const Frame(this.child, {super.key});
  final Widget child;
  @override
  Widget build(BuildContext c) => Scaffold(
    body: DecoratedBox(
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: c.night
              ? [
                  const Color(0xff231b3e),
                  const Color(0xff3d285d),
                  const Color(0xff24253d),
                ]
              : [
                  const Color(0xffe9dafa),
                  const Color(0xfff6eafa),
                  const Color(0xffdcd9f8),
                ],
        ),
      ),
      child: Stack(
        fit: StackFit.expand,
        children: [
          IgnorePointer(child: CustomPaint(painter: _Sky(c.night))),
          SafeArea(child: child),
        ],
      ),
    ),
  );
}

class _Sky extends CustomPainter {
  _Sky(this.dark);
  final bool dark;
  @override
  void paint(Canvas canvas, Size s) {
    final rng = math.Random(71),
        p = Paint()
          ..color = (dark ? Colors.white : violet).withValues(alpha: .045);
    for (var i = 0; i < 32; i++) {
      final side = 5 + rng.nextDouble() * 16;
      final r = Rect.fromLTWH(
        rng.nextDouble() * s.width,
        rng.nextDouble() * s.height,
        side,
        side,
      );
      canvas.drawRRect(RRect.fromRectAndRadius(r, const Radius.circular(4)), p);
    }
  }

  @override
  bool shouldRepaint(_Sky old) => old.dark != dark;
}

class Panel extends StatelessWidget {
  const Panel(this.child, {super.key, this.padding = const EdgeInsets.all(12)});
  final Widget child;
  final EdgeInsets padding;
  @override
  Widget build(BuildContext c) => Container(
    padding: padding,
    decoration: BoxDecoration(
      color: c.cream,
      borderRadius: BorderRadius.circular(20),
      border: Border.all(color: c.edge),
      boxShadow: [
        BoxShadow(
          color: violet.withValues(alpha: .1),
          blurRadius: 12,
          offset: const Offset(0, 4),
        ),
      ],
    ),
    child: child,
  );
}

class TopLine extends StatelessWidget {
  const TopLine(this.title, {super.key, this.end, this.onSecret});
  final String title;
  final Widget? end;
  final VoidCallback? onSecret;
  @override
  Widget build(BuildContext c) => Padding(
    padding: const EdgeInsets.all(8),
    child: Row(
      children: [
        Candy(
          c.tr(Msg.close),
          const BackButtonIcon(),
          () => Navigator.maybePop(c),
        ),
        Expanded(
          child: GestureDetector(
            onTap: onSecret,
            child: Text(
              title,
              textAlign: TextAlign.center,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 22,
                fontWeight: FontWeight.w900,
                color: c.ink,
              ),
            ),
          ),
        ),
        end ?? const SizedBox(width: 48),
      ],
    ),
  );
}

Future<T?> openPage<T>(BuildContext c, Widget page) =>
    Navigator.of(c).push<T>(MaterialPageRoute(builder: (_) => page));
void notice(BuildContext c, String text) {
  ScaffoldMessenger.of(c)
    ..hideCurrentSnackBar()
    ..showSnackBar(
      SnackBar(content: Text(text), duration: const Duration(seconds: 2)),
    );
}

class TapGate {
  final times = <DateTime>[];
  bool tap() {
    final now = DateTime.now();
    times.removeWhere((t) => now.difference(t).inMilliseconds > 10000);
    times.add(now);
    if (times.length < 10) return false;
    times.clear();
    return true;
  }
}
