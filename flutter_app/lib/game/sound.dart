import 'dart:async';
import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/foundation.dart';
import '../data/player.dart';

enum Cue { tap, bite, launch, help, win, lose }

class Sound {
  Sound._();
  static final instance = Sound._();
  AudioPlayer? _music;
  bool _playing = false;
  int _lastBite = 0;
  Future<void> _queue = Future.value();
  void cue(Cue cue, Player player, [int color = 0]) {
    if (player.setting(Setting.sound) != true ||
        player.setting(Setting.volume) == 0) {
      return;
    }
    var name = cue.name;
    if (cue == Cue.bite) {
      final now = DateTime.now().millisecondsSinceEpoch;
      if (now - _lastBite < 92) return;
      _lastBite = now;
      name = 'bite${color.abs() % 5}';
    }
    unawaited(_effect(name, player.setting(Setting.volume) / 100 * .64));
  }

  Future<void> _effect(String name, double volume) async {
    final voice = AudioPlayer();
    try {
      final done = voice.onPlayerComplete.first.timeout(
        const Duration(seconds: 3),
        onTimeout: () {},
      );
      await Future.wait([
        done,
        voice.play(AssetSource('audio/$name.wav'), volume: volume),
      ], eagerError: true);
    } catch (e) {
      debugPrint('Audio effect: $e');
    } finally {
      await voice.dispose();
    }
  }

  void music(Player player, bool active) {
    final volume = player.setting(Setting.volume) / 100 * .37;
    final enabled =
        active && player.setting(Setting.music) == true && volume > 0;
    _queue = _queue
        .then((_) async {
          if (!enabled) {
            if (_playing) await _music?.stop();
            _playing = false;
            return;
          }
          final voice = _music ??= AudioPlayer();
          await voice.setVolume(volume);
          if (!_playing) {
            await voice.setReleaseMode(ReleaseMode.loop);
            await voice.play(AssetSource('audio/music.wav'));
            _playing = true;
          }
        })
        .catchError((Object e) {
          debugPrint('Game music: $e');
        });
  }
}
