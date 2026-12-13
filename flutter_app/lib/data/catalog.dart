import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import '../engine/board.dart';

class Stage {
  Stage(this.data);
  final Map<String, dynamic> data;
  String get code => data['code'];
  String get source => data['source'] ?? 'custom';
  String name(bool ar) {
    final n = data['name'];
    return n is List ? n[ar ? 0 : 1] : n.toString();
  }

  int get difficulty => data['difficulty'] ?? 1;
  String get category => data['category'] ?? 'custom';
  bool get strict => data['strict'] == true;
  late final Uint8List thumb = base64Decode(data['thumb']);
  late final List<int> colors = [
    for (final String c in data['colors'])
      0xff000000 | int.parse(c.substring(1), radix: 16),
  ];
  Board board() => boardFor(data);
  String get original => 'assets/$source/$code.png';
}

class Catalog {
  Catalog(this.campaign, this.challenges);
  final List<Stage> campaign, challenges;
  static Catalog parse(String json) {
    final m = jsonDecode(json);
    List<Stage> list(List data) => [
      for (final e in data) Stage(Map<String, dynamic>.from(e)),
    ];
    return Catalog(list(m['campaign']), list(m['challenges']));
  }

  static Future<Catalog> load() async =>
      compute(parse, await rootBundle.loadString('assets/data/levels.json'));
}
