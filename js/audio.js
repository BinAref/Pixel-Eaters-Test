(() => {
  'use strict';

  const cues = {
    tap: [[587, 465, .055, .13, 'sine']],
    navigate: [[392, 523, .11, .17], [659, 698, .13, .12, 'sine', .055]],
    open: [[330, 492, .15, .16], [523, 660, .18, .12, 'sine', .065]],
    close: [[520, 293, .12, .14]],
    launch: [[160, 395, .19, .27], [310, 610, .13, .15, 'sine', .075]],
    land: [[164, 92, .11, .24], [466, 330, .085, .12, 'sine']],
    clear: [[523, 587, .13, .18], [784, 880, .22, .13, 'sine', .06]],
    help: [[440, 550, .13, .18], [698, 880, .18, .14, 'sine', .055]],
    hint: [[523, 660, .1, .14], [784, 990, .21, .15, 'sine', .075]],
    slot: [[196, 391, .17, .21], [392, 523, .16, .16, 'triangle', .095], [784, 1046, .25, .11, 'sine', .18]],
    shuffle: [[330, 660, .17, .14], [523, 261, .18, .14, 'triangle', .055], [494, 660, .18, .16, 'sine', .15]],
    blocked: [[196, 154, .11, .21], [164, 123, .16, .15, 'triangle', .1]],
    win: [[392, 392, .19, .22], [494, 494, .19, .2, 'triangle', .11], [587, 587, .19, .2, 'triangle', .22],
      [784, 784, .51, .22, 'triangle', .34], [494, 494, .45, .12, 'sine', .34], [587, 587, .48, .12, 'sine', .34],
      [988, 1046, .36, .13, 'sine', .45]],
    lose: [[392, 349, .24, .19], [330, 293, .25, .16, 'triangle', .13],
      [247, 196, .42, .15, 'triangle', .27], [131, 98, .47, .13, 'sine', .27]],
  };

  const progression = [
    [130.81, 261.63, 329.63, 392, 523.25, 440, 392, 329.63],
    [110, 220, 261.63, 329.63, 440, 392, 329.63, 261.63],
    [87.31, 261.63, 349.23, 440, 523.25, 440, 349.23, 261.63],
    [98, 293.66, 392, 493.88, 587.33, 493.88, 392, 293.66],
  ];

  class GameAudio {
    constructor() {
      this.config = { sound: true, music: false, volume: 65 };
      this.last = new Map();
      this.musicVoices = new Set();
      this.musicStep = 0;
      this.visible = !document.hidden;
      document.addEventListener('visibilitychange', () => {
        this.visible = !document.hidden;
        this.apply();
      });
    }

    configure(values) {
      Object.assign(this.config, values);
      this.apply();
    }

    async unlock() {
      if (!this.config.volume || (!this.config.sound && !this.config.music)) return false;
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return false;
      try {
        if (!this.context) {
          this.context = new Audio();
          const compressor = this.context.createDynamicsCompressor();
          compressor.threshold.value = -14;
          compressor.ratio.value = 6;
          this.sfx = this.context.createGain();
          this.music = this.context.createGain();
          this.sfx.connect(compressor);
          this.music.connect(compressor);
          compressor.connect(this.context.destination);
          this.texture = this.context.createBuffer(1, this.context.sampleRate * .15, this.context.sampleRate);
          const samples = this.texture.getChannelData(0);
          for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
          this.apply();
        }
        if (this.context.state !== 'running') await this.context.resume();
        this.apply();
        return this.context.state === 'running';
      } catch {
        return false;
      }
    }

    get ready() {
      return this.context?.state === 'running' && this.visible;
    }

    apply() {
      if (!this.context) return;
      const now = this.context.currentTime;
      const amount = this.visible ? Number(this.config.volume) / 100 : 0;
      this.sfx.gain.setTargetAtTime(this.config.sound ? amount * .64 : 0, now, .018);
      this.music.gain.setTargetAtTime(this.config.music && this.musicPlaying ? amount * .37 : 0, now, .045);
      if (this.ready && this.config.music && this.musicPlaying && amount > 0 && !this.timer) {
        this.musicAt = now + .05;
        this.schedule();
        this.timer = window.setInterval(() => this.schedule(), 90);
      } else if ((!this.ready || !this.config.music || !this.musicPlaying || !amount) && this.timer) {
        clearInterval(this.timer);
        this.timer = null;
        for (const note of this.musicVoices) note.stop(now + .07);
        this.musicVoices.clear();
      }
    }

    setPlaying(playing) {
      if (this.musicPlaying === playing) return;
      this.musicPlaying = playing;
      this.apply();
    }

    play(name, variation = 0) {
      if (!this.ready || !this.config.sound || !this.config.volume) return;
      const now = this.context.currentTime;
      const delay = { bite: .092, tap: .055, land: .04, blocked: .4, clear: .06 }[name] || 0;
      if (now - (this.last.get(name) ?? -Infinity) < delay) return;
      this.last.set(name, now);
      if (name === 'bite') {
        const pitch = [215, 243, 267, 286, 320][Math.abs(variation) % 5];
        this.tone(now, pitch * 1.38, pitch * .78, .071, .14, 'sine', this.sfx);
        this.noise(now, .036, .13, 1280 + pitch * 3);
        return;
      }
      if (name === 'launch' || name === 'shuffle' || name === 'land' || name === 'clear') {
        this.noise(now, name === 'launch' ? .14 : .07, .065, name === 'land' ? 460 : 1800);
      }
      for (const [start, end, duration, gain, type = 'triangle', offset = 0] of cues[name] || []) {
        this.tone(now + offset, start, end, duration, gain, type, this.sfx);
      }
    }

    tone(at, from, to, duration, volume, type, near) {
      const oscillator = this.context.createOscillator();
      const envelope = this.context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(from, at);
      oscillator.frequency.exponentialRampToValueAtTime(to, at + duration);
      envelope.gain.setValueAtTime(.0001, at);
      envelope.gain.exponentialRampToValueAtTime(volume, at + Math.min(.017, duration * .2));
      envelope.gain.exponentialRampToValueAtTime(.0001, at + duration);
      oscillator.connect(envelope).connect(near);
      if (near === this.music) this.musicVoices.add(oscillator);
      oscillator.onended = () => {
        oscillator.disconnect();
        envelope.disconnect();
        this.musicVoices.delete(oscillator);
      };
      oscillator.start(at);
      oscillator.stop(at + duration + .015);
    }

    noise(at, duration, volume, frequency) {
      const source = this.context.createBufferSource();
      const filter = this.context.createBiquadFilter();
      const envelope = this.context.createGain();
      source.buffer = this.texture;
      filter.type = 'bandpass';
      filter.frequency.value = frequency;
      filter.Q.value = 1.15;
      envelope.gain.setValueAtTime(volume, at);
      envelope.gain.exponentialRampToValueAtTime(.0001, at + duration);
      source.connect(filter).connect(envelope).connect(this.sfx);
      source.onended = () => {
        source.disconnect();
        filter.disconnect();
        envelope.disconnect();
      };
      source.start(at);
      source.stop(at + duration);
    }

    schedule() {
      if (!this.ready) return;
      const now = this.context.currentTime;
      if (this.musicAt < now) this.musicAt = now + .035;
      while (this.musicAt < now + .2) {
        const measure = progression[Math.floor(this.musicStep / 8) % progression.length];
        const beat = this.musicStep % 8;
        if (beat === 0) this.tone(this.musicAt, measure[0], measure[0], 1.42, .21, 'sine', this.music);
        if (![3, 6].includes(beat)) {
          const pitch = measure[1 + beat % 7];
          this.tone(this.musicAt, pitch, pitch, .47, beat % 2 ? .085 : .14, 'triangle', this.music);
          this.tone(this.musicAt + .12, pitch * 2, pitch * 2, .45, .028, 'sine', this.music);
        }
        this.musicAt += .30;
        this.musicStep++;
      }
    }
  }

  window.PixelAudio = GameAudio;
})();
