import 'dart:convert';
import 'package:sqflite/sqflite.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Profile and artwork changes commit together, including a custom win's reward.
class NativeVault {
  NativeVault(this.filename);
  final String filename;
  Future<Database>? _connection;
  Future<Database> get database => _connection ??= openDatabase(
    filename,
    version: 1,
    onCreate: (db, _) async {
      await db.execute(
        'CREATE TABLE profile (id INTEGER PRIMARY KEY, payload TEXT NOT NULL)',
      );
      await db.execute(
        'CREATE TABLE rounds (id TEXT PRIMARY KEY, slot INTEGER UNIQUE, payload TEXT NOT NULL)',
      );
    },
  );
  Future<String?> read() async {
    final db = await database;
    return db.transaction((tx) async {
      final header = await tx.query('profile', limit: 1);
      if (header.isEmpty) return null;
      final profile = jsonDecode(header.single['payload'] as String) as Map;
      profile['custom'] = [
        for (final row in await tx.query(
          'rounds',
          columns: ['payload'],
          orderBy: 'rowid',
        ))
          jsonDecode(row['payload'] as String),
      ];
      return jsonEncode(profile);
    });
  }

  Future<void> write(String encoded) async {
    final data = jsonDecode(encoded) as Map<String, dynamic>;
    final entries = data.remove('custom') as List? ?? [];
    final db = await database;
    await db.transaction((tx) async {
      final old = {
        for (final r in await tx.query('rounds')) r['id']: r['payload'],
      };
      final next = {for (final e in entries) e['id'] as String: jsonEncode(e)};
      // Remove changed placements before inserting, including moves between slots.
      for (final id in old.keys) {
        if (old[id] != next[id]) {
          await tx.delete('rounds', where: 'id = ?', whereArgs: [id]);
        }
      }
      for (final e in entries) {
        final id = e['id'];
        if (old[id] != next[id]) {
          await tx.insert('rounds', {
            'id': id,
            'slot': e['slot'],
            'payload': next[id],
          });
        }
      }
      await tx.insert('profile', {
        'id': 1,
        'payload': jsonEncode(data),
      }, conflictAlgorithm: ConflictAlgorithm.replace);
    });
  }
}

final _vault = NativeVault('pixel-eaters.db');
Future<String?> readSave() async {
  final saved = await _vault.read();
  if (saved != null) return saved;
  final previous = (await SharedPreferences.getInstance()).getString(
    'pixel-eaters-flutter-v1',
  );
  if (previous != null) await _vault.write(previous);
  return previous;
}

Future<void> writeSave(String json) => _vault.write(json);
