import 'dart:convert';
import 'dart:math' as math;
import 'package:flutter/foundation.dart';
import 'vault_native.dart' if (dart.library.js_interop) 'vault_web.dart';
import 'legacy_stub.dart' if (dart.library.js_interop) 'legacy_web.dart';

enum Aid { slot, shuffle, pick, hint }

enum Setting {
  language,
  theme,
  shape,
  speed,
  effects,
  sound,
  music,
  volume,
  vibration,
}

const defaults = {
  'language': 'ar',
  'theme': 'light',
  'shape': 'round',
  'speed': 'normal',
  'effects': true,
  'sound': true,
  'music': false,
  'volume': 65,
  'vibration': false,
};

class Product {
  const Product(this.id, this.picture, this.coins, this.price, this.aids);
  final String id, picture;
  final int coins, price;
  final Map<Aid, int> aids;
}

const products = [
  Product('coins-10k', 'coins-s', 10000, 0, {}),
  Product('coins-50k', 'coins-m', 50000, 0, {}),
  Product('coins-100k', 'coins-pot', 100000, 0, {}),
  Product('aid-pick', 'mascot-happy', 0, 300, {Aid.pick: 3}),
  Product('aid-hint', 'aid-hint', 0, 400, {Aid.hint: 5}),
  Product('aid-shuffle', 'aid-shuffle', 0, 300, {Aid.shuffle: 3}),
  Product('pack-basic', 'coins-l', 20000, 0, {
    Aid.hint: 1,
    Aid.pick: 1,
    Aid.shuffle: 1,
  }),
  Product('pack-plus', 'chest-violet', 50000, 0, {
    Aid.hint: 2,
    Aid.pick: 2,
    Aid.shuffle: 1,
  }),
  Product('pack-top', 'chest-gold', 100000, 0, {
    Aid.hint: 4,
    Aid.pick: 3,
    Aid.shuffle: 3,
  }),
];

class Player extends ChangeNotifier {
  Player(this.data, {this.persist = writeSave});
  Map<String, dynamic> data;
  final Future<void> Function(String) persist;
  Future<void> _pending = Future.value();
  static Future<Player> load() async {
    final old = await readSave();
    final p = Player(old == null ? await legacyData() : jsonDecode(old));
    if (old == null) await writeSave(jsonEncode(p.data));
    return p;
  }

  Future<void> change(void Function(Map<String, dynamic>) action) {
    final job = _pending.then((_) async {
      final next = Map<String, dynamic>.from(jsonDecode(jsonEncode(data)));
      action(next);
      await persist(jsonEncode(next));
      data = next;
      notifyListeners();
    });
    _pending = job.catchError((Object _) {});
    return job;
  }

  dynamic setting(Setting s) =>
      (data['settings'] ?? {})[s.name] ?? defaults[s.name];
  bool get ar => setting(Setting.language) == 'ar';
  bool get dark => setting(Setting.theme) == 'dark';
  int get coins => (data['coins'] ?? 0) as int;
  String get name => data['profile'] ?? '';
  List get stars => data['stars'] ?? [];
  List get custom => data['custom'] ?? [];
  int rating(int i) => i < stars.length ? (stars[i] ?? 0) : 0;
  int frontier(int count) {
    var i = 0;
    while (i < count && rating(i) > 0) {
      i++;
    }
    return i;
  }

  int blockStars(int from) =>
      List.generate(10, (i) => rating(from + i)).fold(0, (s, v) => s + v);
  bool gated(int count) {
    final f = frontier(count);
    return f > 0 && f < count && f % 10 == 0 && blockStars(f - 10) < 25;
  }

  int target(int count) {
    final f = frontier(count);
    if (!gated(count)) return math.min(f, count - 1);
    var best = f - 10;
    for (var i = best; i < f; i++) {
      if (rating(i) <= rating(best)) best = i;
    }
    return best;
  }

  bool unlocked(int i, int count) =>
      i < frontier(count) || (i == frontier(count) && !gated(count));
  int stock(Aid a) => (data['bag'] ?? {})[a.name] ?? 0;
  Future<void> option(Setting s, dynamic value) =>
      change((m) => (m['settings'] ??= {})[s.name] = value);
  Future<void> buy(Product item) => change((m) {
    if ((m['coins'] ?? 0) < item.price) throw StateError('coins');
    m['coins'] = (m['coins'] ?? 0) + item.coins - item.price;
    final b = m['bag'] ??= {};
    for (final e in item.aids.entries) {
      b[e.key.name] = (b[e.key.name] ?? 0) + e.value;
    }
    final log = m['purchases'] ??= {};
    log[item.id] = (log[item.id] ?? 0) + 1;
  });
  Future<void> win(
    int index,
    int score, {
    String? customId,
    bool practice = false,
  }) async {
    if (practice) return;
    await change((m) {
      if (customId == null) {
        final a = m['stars'] ??= [];
        while (a.length <= index) {
          a.add(0);
        }
        a[index] = math.max<int>(a[index] ?? 0, score);
      } else {
        final e = (m['custom'] as List).firstWhere((v) => v['id'] == customId);
        e['stars'] = math.max<int>(e['stars'] ?? 0, score);
      }
      m['coins'] = (m['coins'] ?? 0) + 50;
    });
  }

  Future<void> saveRound(Map<String, dynamic> entry) => change((m) {
    final list = m['custom'] ??= [];
    final slot = entry['slot'];
    if (slot != null) m['personalFocus'] = slot;
    if (slot != null &&
        list.any((x) => x['id'] != entry['id'] && x['slot'] == slot)) {
      throw StateError('slot');
    }
    final i = list.indexWhere((x) => x['id'] == entry['id']);
    if (i < 0) {
      list.add(entry);
    } else {
      list[i] = entry;
    }
  });
}
