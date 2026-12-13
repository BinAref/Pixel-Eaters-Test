import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter_localizations/flutter_localizations.dart';
import 'data/catalog.dart';
import 'data/player.dart';
import 'ui/design.dart';
import 'ui/gallery.dart';
import 'ui/menus.dart';
import 'ui/trail.dart';

void main() {
  final binding = WidgetsFlutterBinding.ensureInitialized();
  if (kIsWeb) {
    binding.ensureSemantics();
  }
  registerCredits();
  runApp(const Boot());
}

class Boot extends StatefulWidget {
  const Boot({super.key});
  @override
  State<Boot> createState() => _BootState();
}

class _BootState extends State<Boot> {
  late Future<(Player, Catalog)> loading = load();
  Future<(Player, Catalog)> load() => (Player.load(), Catalog.load()).wait;
  @override
  Widget build(BuildContext c) => FutureBuilder(
    future: loading,
    builder: (c, s) {
      if (s.hasData) return PixelApp(player: s.data!.$1, catalog: s.data!.$2);
      return MaterialApp(
        home: Scaffold(
          body: Center(
            child: s.hasError
                ? IconButton(
                    tooltip: Msg.restart.arabic,
                    icon: const Icon(Icons.refresh),
                    onPressed: () => setState(() => loading = load()),
                  )
                : const CircularProgressIndicator(),
          ),
        ),
      );
    },
  );
}

class PixelApp extends StatelessWidget {
  const PixelApp({super.key, required this.player, required this.catalog});
  final Player player;
  final Catalog catalog;
  @override
  Widget build(BuildContext c) => GameScope(
    player: player,
    catalog: catalog,
    child: ListenableBuilder(
      listenable: player,
      builder: (c, _) => MaterialApp(
        title: 'Pixel Eaters',
        debugShowCheckedModeBanner: false,
        locale: Locale(player.ar ? 'ar' : 'en'),
        localizationsDelegates: GlobalMaterialLocalizations.delegates,
        supportedLocales: const [Locale('ar'), Locale('en')],
        theme: ThemeData(
          colorScheme: ColorScheme.fromSeed(
            seedColor: violet,
            brightness: player.dark ? Brightness.dark : Brightness.light,
          ),
          fontFamily: player.ar ? 'Cairo' : 'SpaceGrotesk',
          useMaterial3: true,
        ),
        home: const Home(),
      ),
    ),
  );
}

class Home extends StatefulWidget {
  const Home({super.key});
  @override
  State<Home> createState() => _HomeState();
}

class _HomeState extends State<Home> {
  final gate = TapGate();
  @override
  Widget build(BuildContext c) {
    Widget shortcut(Msg label, String icon, VoidCallback tap) =>
        Candy(c.tr(label), art(icon, width: 40, height: 40), tap, size: 58);
    return Frame(
      Column(
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
            child: Row(
              children: [
                shortcut(Msg.profile, 'avatar', () => profile(c)),
                const SizedBox(width: 8),
                Candy(
                  c.tr(Msg.coins),
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      art('coin', width: 24),
                      const SizedBox(width: 5),
                      Flexible(
                        child: Text(
                          '${c.player.coins}',
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    ],
                  ),
                  () => shop(c),
                  width: 94,
                  size: 44,
                ),
                const Spacer(),
                shortcut(Msg.settings, 'gear', () => settings(c)),
              ],
            ),
          ),
          Expanded(
            child: LayoutBuilder(
              builder: (c, b) {
                final landscape = b.maxWidth > 750 && b.maxHeight < 560;
                final logo = Semantics(
                  label: 'Pixel Eaters',
                  button: true,
                  child: GestureDetector(
                    key: const ValueKey('game-logo'),
                    onTap: () {
                      if (gate.tap()) openPage(c, const Gallery());
                    },
                    child: art(
                      'logo',
                      height: (b.maxHeight * .48).clamp(100, 326),
                      width: 380,
                    ),
                  ),
                );
                final controls = Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Candy(
                      c.tr(Msg.startGame),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          const Icon(Icons.play_arrow_rounded),
                          const SizedBox(width: 4),
                          Flexible(
                            child: FittedBox(
                              fit: BoxFit.scaleDown,
                              child: Text(
                                c.tr(Msg.startGame),
                                style: const TextStyle(
                                  fontSize: 22,
                                  color: Color(0xff49324d),
                                  fontWeight: FontWeight.w900,
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                      () => openPage(c, const Trail()),
                      width: 230,
                      size: 58,
                      goldKey: true,
                    ),
                    const SizedBox(height: 14),
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        shortcut(
                          Msg.community,
                          'community',
                          () => openPage(c, const Trail(personal: true)),
                        ),
                        const SizedBox(width: 18),
                        shortcut(Msg.store, 'store', () => shop(c)),
                      ],
                    ),
                  ],
                );
                return Center(
                  child: SingleChildScrollView(
                    child: landscape
                        ? Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              logo,
                              const SizedBox(width: 24),
                              controls,
                            ],
                          )
                        : Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              logo,
                              const SizedBox(height: 26),
                              controls,
                              const SizedBox(height: 12),
                            ],
                          ),
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}
