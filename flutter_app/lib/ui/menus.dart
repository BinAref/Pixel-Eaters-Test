import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../data/player.dart';
import 'design.dart';

Future<void> sheet(
  BuildContext c,
  Msg title,
  Widget Function(BuildContext) content, {
  WidgetBuilder? summary,
}) => showDialog<void>(
  context: c,
  builder: (ctx) => Dialog(
    backgroundColor: ctx.cream,
    child: ConstrainedBox(
      constraints: const BoxConstraints(maxWidth: 470, maxHeight: 700),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          TopLine(ctx.tr(title)),
          if (summary != null) summary(ctx),
          Flexible(
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(18, 4, 18, 20),
              child: content(ctx),
            ),
          ),
        ],
      ),
    ),
  ),
);
Future<void> settings(BuildContext c) => sheet(c, Msg.settings, (c) {
  final p = c.player;
  Widget choices(Setting key, Msg title, Map<String, Msg> values) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Text(c.tr(title)),
      Wrap(
        spacing: 6,
        children: [
          for (final e in values.entries)
            ChoiceChip(
              label: Text(c.tr(e.value)),
              selected: p.setting(key) == e.key,
              onSelected: (_) => p.option(key, e.key),
            ),
        ],
      ),
      const SizedBox(height: 10),
    ],
  );
  return Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      choices(Setting.language, Msg.lang, {'ar': Msg.ar, 'en': Msg.en}),
      choices(Setting.theme, Msg.theme, {'light': Msg.light, 'dark': Msg.dark}),
      choices(Setting.shape, Msg.shape, {
        'round': Msg.round,
        'square': Msg.square,
        'circle': Msg.circle,
        'star': Msg.star,
        'jewel': Msg.jewel,
        'hex': Msg.hex,
      }),
      choices(Setting.speed, Msg.speed, {
        'normal': Msg.normal,
        'fast': Msg.fast,
      }),
      for (final e in {
        Setting.sound: Msg.sound,
        Setting.music: Msg.music,
        Setting.effects: Msg.effects,
        Setting.vibration: Msg.vibration,
      }.entries)
        SwitchListTile(
          contentPadding: EdgeInsets.zero,
          title: Text(c.tr(e.value)),
          value: p.setting(e.key) == true,
          onChanged: (v) => p.option(e.key, v),
        ),
      Text(c.tr(Msg.volume)),
      Slider(
        value: (p.setting(Setting.volume) as num).toDouble(),
        max: 100,
        onChanged: (v) => p.option(Setting.volume, v.round()),
      ),
      TextButton(
        onPressed: () =>
            showLicensePage(context: c, applicationName: 'Pixel Eaters'),
        child: Text(MaterialLocalizations.of(c).licensesPageTitle),
      ),
    ],
  );
});
Future<void> profile(BuildContext c) =>
    sheet(c, Msg.profile, (ctx) => _Profile(ctx.player.name));

class _Profile extends StatefulWidget {
  const _Profile(this.initial);
  final String initial;
  @override
  State<_Profile> createState() => _ProfileState();
}

class _ProfileState extends State<_Profile> {
  late final name = TextEditingController(text: widget.initial);
  @override
  void dispose() {
    name.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext c) {
    final p = c.player;
    return Column(
      children: [
        art('avatar', height: 74),
        TextField(
          controller: name,
          maxLength: 24,
          decoration: InputDecoration(labelText: c.tr(Msg.playerName)),
        ),
        for (final e in {
          Msg.coins: p.coins,
          Msg.totalStars: p.stars.fold<int>(0, (s, x) => s + (x as int? ?? 0)),
          Msg.stagesCleared: p.frontier(c.catalog.campaign.length),
          Msg.createdStages: p.custom.length,
        }.entries)
          ListTile(title: Text(c.tr(e.key)), trailing: Text('${e.value}')),
        Candy(c.tr(Msg.save), const Icon(Icons.check_rounded), () async {
          await p.change((d) => d['profile'] = name.text.trim());
          if (c.mounted) Navigator.pop(c);
        }, goldKey: true),
      ],
    );
  }
}

Future<void> shop(BuildContext c) async {
  final status = ValueNotifier<Msg?>(null);
  try {
    await sheet(
      c,
      Msg.store,
      (c) {
        final p = c.player;
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(c.tr(Msg.storeFree), textAlign: TextAlign.center),
            for (final item in products) ...[
              if (item == products[0] ||
                  item == products[3] ||
                  item == products[6])
                Padding(
                  padding: const EdgeInsets.only(top: 14),
                  child: Text(
                    c.tr(
                      item == products[0]
                          ? Msg.coinPacks
                          : item == products[3]
                          ? Msg.aidPacks
                          : Msg.bundles,
                    ),
                    style: const TextStyle(fontWeight: FontWeight.bold),
                  ),
                ),
              ListTile(
                contentPadding: EdgeInsets.zero,
                leading: art(
                  item.picture == 'aid-shuffle'
                      ? 'aid-shuffle.svg'
                      : item.picture,
                  width: 44,
                ),
                title: Text(
                  [
                    if (item.coins > 0) '${item.coins} ${c.tr(Msg.coins)}',
                    for (final e in item.aids.entries)
                      '${c.tr(Msg.values.byName(e.key.name))} ×${e.value}',
                  ].join(' · '),
                ),
                subtitle: item.price > 0
                    ? Text('${item.price} ${c.tr(Msg.coins)}')
                    : null,
                trailing: Candy(
                  c.tr(Msg.buy),
                  const Icon(Icons.add),
                  () async {
                    try {
                      await p.buy(item);
                      if (c.mounted) status.value = Msg.bought;
                    } catch (_) {
                      if (c.mounted) status.value = Msg.notEnoughCoins;
                    }
                  },
                  key: ValueKey(item.id),
                  goldKey: true,
                ),
              ),
            ],
          ],
        );
      },
      summary: (c) => Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 0, 12, 8),
            child: FittedBox(
              fit: BoxFit.scaleDown,
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  art('coin', width: 26),
                  Text(
                    ' ${c.player.coins}',
                    key: const ValueKey('shop-coins'),
                    style: TextStyle(
                      color: c.ink,
                      fontWeight: FontWeight.w900,
                      fontSize: 18,
                    ),
                  ),
                  for (final a in [Aid.hint, Aid.pick, Aid.shuffle]) ...[
                    const SizedBox(width: 12),
                    aidArt(a, 24),
                    Text(
                      ' ${c.player.stock(a)}',
                      key: ValueKey('stock-${a.name}'),
                      semanticsLabel:
                          '${c.tr(Msg.values.byName(a.name))} · ${c.tr(Msg.inBag).replaceAll("{n}", "${c.player.stock(a)}")}',
                      style: TextStyle(
                        color: c.ink,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
          ValueListenableBuilder<Msg?>(
            valueListenable: status,
            builder: (c, msg, _) => Semantics(
              liveRegion: true,
              child: Text(
                msg == null ? '' : c.tr(msg),
                style: TextStyle(
                  color: msg == Msg.notEnoughCoins
                      ? Theme.of(c).colorScheme.error
                      : c.ink,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  } finally {
    status.dispose();
  }
}

void registerCredits() {
  LicenseRegistry.addLicense(() async* {
    yield LicenseEntryWithLineBreaks([
      'Pixel Eaters',
    ], await rootBundle.loadString('assets/LICENSES.txt'));
  });
}
