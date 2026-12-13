import 'dart:convert';
import 'dart:js_interop';
import 'dart:js_interop_unsafe';
import 'package:web/web.dart' as web;
import 'vault_web.dart';

Future<Map<String, dynamic>> legacyData() async {
  final storage = web.window.localStorage;
  dynamic read(String key, dynamic fallback) {
    try {
      return jsonDecode(storage.getItem('pixel-eaters-$key') ?? 'null') ??
          fallback;
    } on FormatException {
      return fallback;
    }
  }

  final db = await openDatabase('pixel-eaters-custom', (db) {
    db
        .createObjectStore(
          'levels',
          web.IDBObjectStoreParameters(keyPath: 'id'.toJS),
        )
        .createIndex('slot', 'slot'.toJS, web.IDBIndexParameters(unique: true));
  });
  final custom = <Map<String, dynamic>>[];
  try {
    final all =
        await requestResult(
              db.transaction('levels'.toJS).objectStore('levels').getAll(),
            )
            as JSArray<JSObject>;
    for (final record in all.toDart) {
      final entry = <String, dynamic>{
        for (final key in ['id', 'createdAt', 'name', 'level', 'stars', 'slot'])
          key: record[key]?.dartify(),
      };
      final original = record['original'];
      if (original != null) {
        entry['original'] = original.isA<JSString>()
            ? (original as JSString).toDart
            : base64Encode(
                (await (original as web.Blob).arrayBuffer().toDart).toDart
                    .asUint8List(),
              );
      }
      custom.add(entry);
    }
  } finally {
    db.close();
  }
  final profile = read('profile', {});
  return {
    'coins': read('coins', 0),
    'ratings': read('ratings', {}),
    'stars': read('campaign-stars', []),
    'progress': read('progress', []),
    'bag': read('aid-bag', {}),
    'purchases': read('purchases', {}),
    'profile': profile is Map ? profile['name'] ?? '' : '',
    'custom': custom,
    'settings': {
      'theme': storage.getItem('pixel-eaters-theme') ?? 'light',
      'shape': storage.getItem('pixel-eaters-shape') ?? 'round',
    },
  };
}
