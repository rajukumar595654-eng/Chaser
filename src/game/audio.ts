export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private musicEnabled = true;

  // Dynamic Chase Music Sequencer
  private musicPlaying = false;
  private musicTimerId: number | null = null;
  private nextNoteTime = 0;
  private stepIndex = 0;
  private chaseIntensity = 0.5; // 0 = far/slower, 1 = close/faster

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (this.ctx && !this.noiseBuffer) {
      // Pre-generate 1.5s white noise buffer once for zero-latency SFX
      const sampleRate = this.ctx.sampleRate;
      const len = Math.floor(sampleRate * 1.5);
      const buf = this.ctx.createBuffer(1, len, sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopMusic();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (!enabled) {
      this.stopMusic();
    }
  }

  public isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  public setChaseIntensity(intensity: number): void {
    this.chaseIntensity = Math.max(0, Math.min(1, intensity));
  }

  // === 1. CONTINUOUS DYNAMIC CHASE BGM (Fast Movie Drums + Tension Bass) ===
  public startMusic(): void {
    this.unlock();
    if (this.muted || !this.musicEnabled || !this.ctx || this.musicPlaying) return;

    this.musicPlaying = true;
    this.stepIndex = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.04;

    const scheduleAhead = () => {
      if (!this.musicPlaying || !this.ctx || this.muted || !this.musicEnabled) return;

      // Dynamic BPM: 112 BPM when Chor is far -> 162 BPM when Chor is very close!
      const bpm = 112 + this.chaseIntensity * 50;
      const sixteenthDur = 60 / bpm / 4;

      while (this.nextNoteTime < this.ctx.currentTime + 0.14) {
        this.scheduleMusicStep(this.stepIndex, this.nextNoteTime, sixteenthDur);
        this.nextNoteTime += sixteenthDur;
        this.stepIndex = (this.stepIndex + 1) % 16;
      }
      this.musicTimerId = window.setTimeout(scheduleAhead, 35);
    };

    scheduleAhead();
  }

  public stopMusic(): void {
    this.musicPlaying = false;
    if (this.musicTimerId !== null) {
      window.clearTimeout(this.musicTimerId);
      this.musicTimerId = null;
    }
  }

  private scheduleMusicStep(step: number, time: number, dur: number): void {
    if (!this.ctx) return;

    // Punchy movie chase Kick on 0, 4, 8, 12 (+ syncopated 10 when intense)
    if (step % 4 === 0 || (this.chaseIntensity > 0.55 && step === 10)) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(135, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);
      gain.gain.setValueAtTime(0.24, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.13);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(time);
      osc.stop(time + 0.14);
    }

    // Crisp Snare on 4, 12 + ghost hits on 7, 15
    if (step === 4 || step === 12 || (this.chaseIntensity > 0.4 && (step === 7 || step === 15))) {
      const vol = step === 4 || step === 12 ? 0.14 : 0.06;
      this.playNoiseBurst(time, 0.09, 'bandpass', 1900, vol);
    }

    // Driving Hi-Hat on every 2 steps (or every step when Chor is close!)
    if (step % 2 === 0 || this.chaseIntensity > 0.65) {
      this.playNoiseBurst(time, 0.03, 'highpass', 6200, step % 2 === 0 ? 0.05 : 0.028);
    }

    // Tense Indian/Action Movie Chase Bass Pulse (E minor / Phrygian pattern)
    const bassNotes = [82.41, 82.41, 98.0, 82.41, 87.31, 82.41, 110.0, 98.0];
    if (step % 2 === 0) {
      const freq = bassNotes[(step / 2) % bassNotes.length];
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, time);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(340 + this.chaseIntensity * 420, time);
      gain.gain.setValueAtTime(0.09, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + dur * 1.7);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(time);
      osc.stop(time + dur * 1.8);
    }
  }

  private playNoiseBurst(
    startTime: number,
    duration: number,
    filterType: BiquadFilterType,
    filterFreq: number,
    volume: number,
    endFreq?: number,
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, startTime);
    if (endFreq !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), startTime + duration);
    }

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(startTime);
    src.stop(startTime + duration + 0.02);
  }

  // Synthesize instant expressive vocal syllable ("Aah!", "Oh!", Scream) via formant filters
  private playFormantVoice(
    startTime: number,
    duration: number,
    startPitch: number,
    endPitch: number,
    formantHz: number,
    volume: number,
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(startPitch, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(55, endPitch), startTime + duration);

    const formant1 = this.ctx.createBiquadFilter();
    formant1.type = 'bandpass';
    formant1.frequency.setValueAtTime(formantHz, startTime);
    formant1.Q.value = 3.2;

    const formant2 = this.ctx.createBiquadFilter();
    formant2.type = 'lowpass';
    formant2.frequency.setValueAtTime(formantHz * 2.1, startTime);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.01, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(formant1);
    formant1.connect(formant2);
    formant2.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  // === 5a. RUNNING FOOTSTEPS ("tap-tap-tap", faster with speed) ===
  public playFootstep(speedRatio: number): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = 115 + speedRatio * 34 + (Math.random() - 0.5) * 14;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(44, now + 0.045);
    gain.gain.setValueAtTime(0.085, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
    this.playNoiseBurst(now, 0.035, 'bandpass', 950, 0.035);
  }

  // === 5b. JUMP ("Whoosh") ===
  public playJump(): void {
    this.unlock();
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playNoiseBurst(now, 0.22, 'bandpass', 420, 0.2, 2200);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.16);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  // === 5c. SLIDE ("Sssss") ===
  public playSlide(): void {
    this.unlock();
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playNoiseBurst(now, 0.42, 'highpass', 2600, 0.22, 1100);
    this.playNoiseBurst(now, 0.36, 'bandpass', 4400, 0.14);
  }

  // === 5d. COLLECTING COIN ("Ting!") ===
  public playCoin(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [1318.5, 1975.5].forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playLaneSwitch(): void {
    // Silent/minimal air swish on swipe so no UI button clicks exist during gameplay
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    this.playNoiseBurst(this.ctx.currentTime, 0.07, 'bandpass', 1200, 0.06, 1800);
  }

  // === 5f. GIRLFRIEND SLAP IN INTRO ("CHAT!" + Girlfriend Shout) ===
  public playSlap(): void {
    this.unlock();
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;

    // Sharp "CHAT!" slap crack
    this.playNoiseBurst(now, 0.11, 'bandpass', 2400, 0.42, 650);
    const slapPunch = this.ctx.createOscillator();
    const slapGain = this.ctx.createGain();
    slapPunch.type = 'triangle';
    slapPunch.frequency.setValueAtTime(480, now);
    slapPunch.frequency.exponentialRampToValueAtTime(95, now + 0.09);
    slapGain.gain.setValueAtTime(0.28, now);
    slapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    slapPunch.connect(slapGain);
    slapGain.connect(this.ctx.destination);
    slapPunch.start(now);
    slapPunch.stop(now + 0.11);

    // Girlfriend shouting right after slap ("Aah! Bachao!")
    this.playFormantVoice(now + 0.09, 0.34, 590, 410, 1250, 0.26);
    this.playFormantVoice(now + 0.45, 0.28, 520, 640, 1350, 0.22);
  }

  public playKick(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.12);
    gain.gain.setValueAtTime(0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
    this.playNoiseBurst(now, 0.08, 'bandpass', 1400, 0.14);
  }

  // === 2. CHOR GETS HIT ("THAK!" + Chor shouts "Aah! Oh!") ===
  public playChorHit(isSecondHit: boolean): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // "THAK!" hard ball-hitting-body thud
    const thak = this.ctx.createOscillator();
    const thakGain = this.ctx.createGain();
    thak.type = 'triangle';
    thak.frequency.setValueAtTime(280, now);
    thak.frequency.exponentialRampToValueAtTime(52, now + 0.12);
    thakGain.gain.setValueAtTime(0.42, now);
    thakGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    thak.connect(thakGain);
    thakGain.connect(this.ctx.destination);
    thak.start(now);
    thak.stop(now + 0.15);
    this.playNoiseBurst(now, 0.09, 'bandpass', 1600, 0.34, 480);

    // Chor shouts "Aah! Oh!"
    this.playFormantVoice(now + 0.03, 0.2, 315, 205, 920, 0.3);
    this.playFormantVoice(now + 0.24, 0.24, 245, 160, 740, 0.28);

    if (isSecondHit) {
      this.playWinCelebration(now + 0.35);
    }
  }

  // === 5e. CATCHING CHOR (Police Siren + Crowd Clapping + "Chor Pakda Gaya!" Voice) ===
  private playWinCelebration(startAt: number): void {
    if (!this.ctx || this.muted) return;

    // Police Siren ("Wee-oo wee-oo")
    const sirenOsc = this.ctx.createOscillator();
    const sirenGain = this.ctx.createGain();
    sirenOsc.type = 'sine';
    sirenOsc.frequency.setValueAtTime(620, startAt);
    sirenOsc.frequency.linearRampToValueAtTime(980, startAt + 0.35);
    sirenOsc.frequency.linearRampToValueAtTime(620, startAt + 0.7);
    sirenOsc.frequency.linearRampToValueAtTime(980, startAt + 1.05);
    sirenOsc.frequency.linearRampToValueAtTime(620, startAt + 1.4);
    sirenGain.gain.setValueAtTime(0.01, startAt);
    sirenGain.gain.linearRampToValueAtTime(0.16, startAt + 0.1);
    sirenGain.gain.setValueAtTime(0.16, startAt + 1.15);
    sirenGain.gain.exponentialRampToValueAtTime(0.001, startAt + 1.45);
    sirenOsc.connect(sirenGain);
    sirenGain.connect(this.ctx.destination);
    sirenOsc.start(startAt);
    sirenOsc.stop(startAt + 1.5);

    // Crowd Clapping (rhythmic burst of filtered hand claps)
    for (let i = 0; i < 18; i++) {
      const clapT = startAt + 0.15 + i * 0.11 + (Math.random() - 0.5) * 0.03;
      this.playNoiseBurst(clapT, 0.06, 'bandpass', 1750 + (i % 3) * 350, 0.14);
    }

    // "Chor Pakda Gaya!" spoken celebration voice
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance('Chor Pakda Gaya!');
        utter.lang = 'hi-IN';
        utter.rate = 1.02;
        utter.pitch = 1.1;
        utter.volume = 0.95;
        window.setTimeout(() => {
          if (!this.muted) window.speechSynthesis.speak(utter);
        }, 380);
      }
    } catch {
      // Ignore speech synthesis errors on restricted browsers
    }
  }

  public playSpeedBack(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.25);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  // === 3. BOY HITS OBSTACLE ("Aaaah!" loud scream + "DHADAM!" heavy fall + dust sound) ===
  public playBoyFall(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Loud Boy Scream "Aaaah!"
    this.playFormantVoice(now, 0.36, 365, 195, 1020, 0.34);

    // Big heavy ground impact "DHADAM!" (~0.13s later)
    const impactT = now + 0.13;
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(125, impactT);
    sub.frequency.exponentialRampToValueAtTime(32, impactT + 0.28);
    subGain.gain.setValueAtTime(0.45, impactT);
    subGain.gain.exponentialRampToValueAtTime(0.001, impactT + 0.3);
    sub.connect(subGain);
    subGain.connect(this.ctx.destination);
    sub.start(impactT);
    sub.stop(impactT + 0.32);

    // Dust & gravel scatter sound
    this.playNoiseBurst(impactT, 0.38, 'lowpass', 950, 0.3, 240);
  }

  // Chor tripping on obstacle (smaller thud + grunt)
  public playObstacleHit(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.24);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.27);
    this.playNoiseBurst(now, 0.25, 'lowpass', 800, 0.18);
  }

  // === 4. FALLS IN WATER ("CHHAPAK!" splash + 1 second of bubbling!) ===
  public playWaterFall(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Big "CHHAPAK!" water splash burst
    this.playNoiseBurst(now, 0.36, 'bandpass', 1550, 0.42, 420);
    this.playNoiseBurst(now + 0.03, 0.32, 'highpass', 2200, 0.24, 900);
    const splashDrop = this.ctx.createOscillator();
    const dropGain = this.ctx.createGain();
    splashDrop.type = 'sine';
    splashDrop.frequency.setValueAtTime(760, now);
    splashDrop.frequency.exponentialRampToValueAtTime(180, now + 0.18);
    dropGain.gain.setValueAtTime(0.24, now);
    dropGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    splashDrop.connect(dropGain);
    dropGain.connect(this.ctx.destination);
    splashDrop.start(now);
    splashDrop.stop(now + 0.21);

    // 1 second of underwater bubbling blips!
    for (let b = 0; b < 9; b++) {
      const bt = now + 0.16 + b * 0.095 + (Math.random() - 0.5) * 0.03;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const baseF = 240 + (b % 4) * 75 + Math.random() * 60;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseF, bt);
      osc.frequency.exponentialRampToValueAtTime(baseF * 1.95, bt + 0.065);
      g.gain.setValueAtTime(0.11, bt);
      g.gain.exponentialRampToValueAtTime(0.001, bt + 0.075);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(bt);
      osc.stop(bt + 0.08);
    }
  }

  public playCrumble(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(88, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.28);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.31);
    this.playNoiseBurst(now, 0.32, 'lowpass', 480, 0.16);
  }

  public playGameOver(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [392, 349.23, 311.13, 261.63].forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const t = now + idx * 0.13;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.13, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public dispose(): void {
    this.stopMusic();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
