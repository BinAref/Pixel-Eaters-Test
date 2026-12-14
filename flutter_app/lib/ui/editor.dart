import 'dart:convert';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import '../data/custom_round.dart';
import 'design.dart';

class Editor extends StatefulWidget {
  const Editor({super.key, this.entry, this.slot});
  final Map? entry;
  final int? slot;
  @override
  State<Editor> createState() => _EditorState();
}

class _EditorState extends State<Editor> {
  late final title = TextEditingController(text: widget.entry?['name'] ?? '');
  late final place = TextEditingController(
    text: (widget.slot ?? widget.entry?['slot']) == null
        ? ''
        : '${(widget.slot ?? widget.entry!['slot']) + 1}',
  );
  Uint8List? file;
  late int difficulty = widget.entry?['level']['targetDifficulty'] ?? 25;
  late String detail = (widget.entry?['level']['pixelDetail'] ?? 'standard')
      .toString();
  bool busy = false;
  Msg? error;
  Future<void> save() async {
    if (busy) return;
    FocusScope.of(context).unfocus();
    final old = widget.entry;
    final p = context.player;
    final pos = int.tryParse(place.text.trim());
    if (place.text.trim().isNotEmpty &&
        (pos == null || pos < 1 || pos > 9007199254740990)) {
      setState(() => error = Msg.roundNumber);
      return;
    }
    final slot = pos == null ? null : pos - 1;
    if (p.custom.any(
      (e) => slot != null && e['slot'] == slot && e['id'] != old?['id'],
    )) {
      setState(() => error = Msg.slotTaken);
      return;
    }
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final original =
          file ??
          (old?['original'] == null ? null : base64Decode(old!['original']));
      if (original == null) throw const FormatException('image');
      final changed =
          file != null ||
          old == null ||
          difficulty != old['level']['targetDifficulty'] ||
          detail != (old['level']['pixelDetail'] ?? 'standard').toString();
      final level = changed
          ? await compute(createRound, (original, detail, difficulty))
          : old['level'];
      if (!mounted) return;
      final name = title.text.trim().isEmpty
          ? context.tr(Msg.customLevel)
          : title.text.trim();
      final entry = <String, dynamic>{
        if (old != null) ...Map<String, dynamic>.from(old),
        'id': old?['id'] ?? DateTime.now().microsecondsSinceEpoch.toString(),
        'createdAt': old?['createdAt'] ?? DateTime.now().millisecondsSinceEpoch,
        'name': name,
        'level': level,
        'original': base64Encode(original),
        'stars': old?['stars'] ?? 0,
        'slot': slot,
      };
      await p.saveRound(entry);
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) {
        setState(() {
          busy = false;
          error = e is StateError ? Msg.saveCustomError : Msg.customImageError;
        });
      }
    }
  }

  @override
  void dispose() {
    title.dispose();
    place.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext c) {
    final bytes =
        file ??
        (widget.entry == null
            ? null
            : base64Decode(widget.entry!['level']['thumb']));
    return PopScope(
      canPop: !busy,
      child: Frame(
        Column(
          children: [
            TopLine(
              c.tr(widget.entry == null ? Msg.createRound : Msg.editRound),
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  Center(
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 500),
                      child: Panel(
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            InkWell(
                              onTap: busy
                                  ? null
                                  : () async {
                                      context.tapSound();
                                      final selected = await FilePicker.platform
                                          .pickFiles(
                                            type: FileType.image,
                                            withData: true,
                                          );
                                      if (selected != null && mounted) {
                                        setState(
                                          () => file =
                                              selected.files.single.bytes,
                                        );
                                      }
                                    },
                              child: Semantics(
                                label: c.tr(Msg.selectImage),
                                button: true,
                                child: SizedBox(
                                  height: 135,
                                  child: bytes == null
                                      ? Column(
                                          mainAxisAlignment:
                                              MainAxisAlignment.center,
                                          children: [
                                            const Icon(
                                              Icons
                                                  .add_photo_alternate_outlined,
                                              size: 40,
                                            ),
                                            Text(c.tr(Msg.selectImage)),
                                          ],
                                        )
                                      : Image.memory(
                                          bytes,
                                          filterQuality: FilterQuality.none,
                                        ),
                                ),
                              ),
                            ),
                            TextField(
                              controller: title,
                              maxLength: 60,
                              decoration: InputDecoration(
                                labelText: c.tr(Msg.stageName),
                              ),
                            ),
                            TextField(
                              controller: place,
                              keyboardType: TextInputType.number,
                              decoration: InputDecoration(
                                labelText: c.tr(Msg.roundNumber),
                              ),
                            ),
                            DropdownButtonFormField<String>(
                              initialValue: detail,
                              decoration: InputDecoration(
                                labelText: c.tr(Msg.pixelDetail),
                              ),
                              items: [
                                for (final v in {
                                  'standard',
                                  '64',
                                  '96',
                                  '160',
                                  detail,
                                })
                                  DropdownMenuItem(
                                    value: v,
                                    child: Text(
                                      v == 'standard'
                                          ? c.tr(Msg.standardDetail)
                                          : v,
                                    ),
                                  ),
                              ],
                              onChanged: (v) => setState(() => detail = v!),
                            ),
                            Text('${c.tr(Msg.targetDifficulty)} · $difficulty'),
                            Slider(
                              value: difficulty.toDouble(),
                              min: 1,
                              max: 100,
                              divisions: 99,
                              onChanged: (v) =>
                                  setState(() => difficulty = v.round()),
                            ),
                            if (error != null)
                              Text(
                                c.tr(error!),
                                style: TextStyle(
                                  color: Theme.of(c).colorScheme.error,
                                ),
                              ),
                            if (busy) const LinearProgressIndicator(),
                            Center(
                              child: Candy(
                                c.tr(Msg.save),
                                const Icon(Icons.check),
                                busy ? null : save,
                                goldKey: true,
                                width: 100,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
