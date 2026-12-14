import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../data/catalog.dart';
import 'design.dart';
import 'play.dart';
import 'render.dart';
import 'editor.dart';
import 'trail.dart' show personalStage;

class Gallery extends StatefulWidget {
  const Gallery({super.key, this.personal = false});
  final bool personal;
  @override
  State<Gallery> createState() => _GalleryState();
}

typedef _Row = ({Stage level, int index, Map? entry});

class _GalleryState extends State<Gallery> {
  bool challenges = false, filters = false;
  final search = TextEditingController(), scroll = ScrollController();
  String query = '',
      category = '',
      grade = '',
      order = 'numberUp',
      placement = '';
  @override
  void dispose() {
    search.dispose();
    scroll.dispose();
    super.dispose();
  }

  void fresh(VoidCallback change) {
    setState(change);
    if (scroll.hasClients) scroll.jumpTo(0);
  }

  @override
  Widget build(BuildContext c) {
    final p = c.player,
        personal = widget.personal,
        source = challenges ? c.catalog.challenges : c.catalog.campaign;
    final all = personal
        ? [
            for (final e in p.custom)
              (
                level: personalStage(e),
                index: e['slot'] as int? ?? -1,
                entry: e as Map?,
              ),
          ]
        : [
            for (var i = 0; i < source.length; i++)
              (level: source[i], index: i, entry: null as Map?),
          ];
    final needle = query.trim().toLowerCase().replaceAllMapped(
      RegExp('[٠-٩]'),
      (m) => (m[0]!.codeUnitAt(0) - 0x660).toString(),
    );
    final rows = all.where((r) {
      final d = r.level.difficulty;
      final matchesGrade =
          grade.isEmpty ||
          (grade.startsWith('=')
              ? d == int.parse(grade.substring(1))
              : (d - 1) ~/ 10 == int.parse(grade));
      return matchesGrade &&
          (category.isEmpty || r.level.category == category) &&
          (placement.isEmpty || (r.index >= 0) == (placement == 'placed')) &&
          (needle.isEmpty ||
              r.level.name(true).toLowerCase().contains(needle) ||
              r.level.name(false).toLowerCase().contains(needle) ||
              '${r.index + 1}' == needle);
    }).toList();
    rows.sort((a, b) {
      final d = order.startsWith('grade')
          ? a.level.difficulty.compareTo(b.level.difficulty)
          : 0;
      final cmp = d != 0 ? d : a.index.compareTo(b.index);
      return order.endsWith('Down') ? -cmp : cmp;
    });
    void play(_Row r) => openPage(
      c,
      Play(
        r.level,
        r.index,
        entry: r.entry,
        practice: !personal,
        series: personal ? null : source,
      ),
    );
    Widget menu(
      String value,
      String label,
      Map<String, String> choices,
      ValueChanged<String> onSelect,
    ) => DropdownButton<String>(
      value: choices.containsKey(value) ? value : '',
      underline: const SizedBox(),
      items: [
        for (final e in choices.entries)
          DropdownMenuItem(value: e.key, child: Text(e.value)),
      ],
      onChanged: (v) => fresh(() => onSelect(v!)),
      hint: Text(label),
    );
    String keyText(String s) =>
        Msg.values.where((m) => m.name == s).map(c.tr).firstOrNull ?? s;
    return Frame(
      Column(
        children: [
          TopLine(
            c.tr(personal ? Msg.myGallery : Msg.stageGallery),
            end: Candy(
              c.tr(Msg.random),
              const Icon(Icons.casino_outlined),
              rows.isEmpty
                  ? null
                  : () => play(rows[math.Random().nextInt(rows.length)]),
            ),
          ),
          if (!personal)
            SegmentedButton<bool>(
              segments: [
                ButtonSegment(value: false, label: Text(c.tr(Msg.stages))),
                ButtonSegment(value: true, label: Text(c.tr(Msg.challenges))),
              ],
              selected: {challenges},
              onSelectionChanged: (v) => fresh(() {
                challenges = v.single;
                category = '';
                grade = '';
              }),
            ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 780),
              child: Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: search,
                      onChanged: (v) => fresh(() => query = v),
                      decoration: InputDecoration(
                        filled: true,
                        fillColor: c.cream,
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(16),
                        ),
                        isDense: true,
                        prefixIcon: const Icon(Icons.search),
                        labelText: c.tr(Msg.searchCustom),
                      ),
                    ),
                  ),
                  IconButton(
                    tooltip: c.tr(Msg.filters),
                    isSelected: filters,
                    icon: const Icon(Icons.tune),
                    onPressed: () {
                      c.tapSound();
                      setState(() => filters = !filters);
                    },
                  ),
                ],
              ),
            ),
          ),
          if (filters)
            LimitedBox(
              maxHeight: 110,
              child: SingleChildScrollView(
                child: Wrap(
                  spacing: 12,
                  alignment: WrapAlignment.center,
                  children: [
                    menu(order, c.tr(Msg.order), {
                      for (final k in [
                        Msg.numberUp,
                        Msg.numberDown,
                        Msg.gradeUp,
                        Msg.gradeDown,
                      ])
                        k.name: c.tr(k),
                    }, (v) => order = v),
                    menu(category, c.tr(Msg.category), {
                      '': c.tr(Msg.category),
                      for (final x in all.map((r) => r.level.category).toSet())
                        x: keyText(x),
                    }, (v) => category = v),
                    menu(grade, c.tr(Msg.difficulty), {
                      '': c.tr(Msg.allGrades),
                      for (var i = 0; i < 10; i++)
                        '$i': '${i * 10 + 1}–${i * 10 + 10}',
                      for (final d
                          in (all
                              .map((r) => r.level.difficulty)
                              .toSet()
                              .toList()
                            ..sort()))
                        '=$d': '$d',
                    }, (v) => grade = v),
                    if (personal)
                      menu(placement, c.tr(Msg.placement), {
                        '': c.tr(Msg.allPlacements),
                        'placed': c.tr(Msg.assignedOnly),
                        'free': c.tr(Msg.unassigned),
                      }, (v) => placement = v),
                  ],
                ),
              ),
            ),
          Expanded(
            child: rows.isEmpty
                ? Center(
                    child: Text(
                      c.tr(
                        personal && all.isEmpty ? Msg.noCustom : Msg.noResults,
                      ),
                    ),
                  )
                : GridView.builder(
                    controller: scroll,
                    padding: const EdgeInsets.all(12),
                    gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                      crossAxisCount: (MediaQuery.sizeOf(c).width / 190)
                          .floor()
                          .clamp(2, 6),
                      mainAxisExtent: 165,
                      crossAxisSpacing: 9,
                      mainAxisSpacing: 9,
                    ),
                    itemCount: rows.length,
                    itemBuilder: (c, i) {
                      final r = rows[i], name = r.level.name(p.ar);
                      return Semantics(
                        button: true,
                        label: name,
                        child: Material(
                          color: c.cream,
                          borderRadius: BorderRadius.circular(18),
                          clipBehavior: Clip.antiAlias,
                          child: InkWell(
                            onTap: () {
                              c.tapSound();
                              play(r);
                            },
                            onLongPress: personal
                                ? () => openPage(c, Editor(entry: r.entry))
                                : null,
                            child: Padding(
                              padding: const EdgeInsets.all(8),
                              child: Column(
                                children: [
                                  Row(
                                    children: [
                                      Text(
                                        r.index < 0 ? '—' : '#${r.index + 1}',
                                        style: TextStyle(
                                          color: c.ink,
                                          fontWeight: FontWeight.bold,
                                        ),
                                      ),
                                      const Spacer(),
                                      if (personal)
                                        IconButton(
                                          tooltip: c.tr(Msg.editRound),
                                          icon: const Icon(
                                            Icons.edit,
                                            size: 18,
                                          ),
                                          onPressed: () {
                                            c.tapSound();
                                            openPage(c, Editor(entry: r.entry));
                                          },
                                        )
                                      else
                                        Text(
                                          '${r.level.difficulty}/100',
                                          style: const TextStyle(fontSize: 12),
                                        ),
                                    ],
                                  ),
                                  Expanded(
                                    child: Padding(
                                      padding: const EdgeInsets.all(4),
                                      child: thumbnail(r.level),
                                    ),
                                  ),
                                  Text(
                                    name,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                ],
                              ),
                            ),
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
