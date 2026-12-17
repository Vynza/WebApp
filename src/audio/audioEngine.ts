export const EQ_FREQUENCIES = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

export const EQ_LABELS = ['32', '64', '125', '250', '500', '1K', '2K', '4K', '8K', '16K'] as const;

export type EqPresetName =
  | 'Flat'
  | 'Audiophile'
  | 'Bass Boost'
  | 'Electronic'
  | 'Vocal Clarity'
  | 'Rock'
  | 'Acoustic';

export const EQ_PRESETS: Record<EqPresetName, number[]> = {
  Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  Audiophile: [3, 2, 1, 0, -1, 0, 2, 3, 4, 3],
  'Bass Boost': [8, 7, 5, 2, 0, 0, 0, 1, 2, 2],
  Electronic: [6, 5, 2, 0, -2, 0, 2, 4, 6, 5],
  'Vocal Clarity': [-2, -2, -1, 1, 4, 5, 4, 3, 1, 0],
  Rock: [5, 4, 2, 0, -1, 1, 3, 4, 5, 4],
  Acoustic: [3, 2, 1, 1, 2, 1, 2, 3, 3, 2],
};

class VynzaAudioEngine {
  private ctx: AudioContext | null = null;
  private sourceA: MediaElementAudioSourceNode | null = null;
  private sourceB: MediaElementAudioSourceNode | null = null;
  private deckAGain: GainNode | null = null;
  private deckBGain: GainNode | null = null;
  private connectedElA: HTMLAudioElement | null = null;
  private connectedElB: HTMLAudioElement | null = null;

  private mixBus: GainNode | null = null;
  private eqFilters: BiquadFilterNode[] = [];
  private bassBoostFilter: BiquadFilterNode | null = null;
  private dryGain: GainNode | null = null;
  private spatialGain: GainNode | null = null;
  private spatialDelayL: DelayNode | null = null;
  private spatialDelayR: DelayNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;

  private bandGains: number[] = [...EQ_PRESETS.Flat];
  private bassBoostDb = 0;
  private spatialAmount = 0; // 0..100
  private limiterEnabled = true;

  public initDecks(elA: HTMLAudioElement, elB: HTMLAudioElement) {
    if (this.connectedElA === elA && this.connectedElB === elB && this.ctx) {
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }

    if (!this.mixBus) {
      this.setupDspChain();
    }

    if (this.connectedElA !== elA) {
      try {
        this.sourceA?.disconnect();
      } catch {
        // ignore
      }
      this.connectedElA = elA;
      this.sourceA = this.ctx.createMediaElementSource(elA);
      this.deckAGain = this.ctx.createGain();
      this.deckAGain.gain.value = 1;
      this.sourceA.connect(this.deckAGain);
      this.deckAGain.connect(this.mixBus!);
    }

    if (this.connectedElB !== elB) {
      try {
        this.sourceB?.disconnect();
      } catch {
        // ignore
      }
      this.connectedElB = elB;
      this.sourceB = this.ctx.createMediaElementSource(elB);
      this.deckBGain = this.ctx.createGain();
      this.deckBGain.gain.value = 0;
      this.sourceB.connect(this.deckBGain);
      this.deckBGain.connect(this.mixBus!);
    }
  }

  public gaplessOutput() {
    if (!this.ctx || !this.mixBus) throw new Error('Audio engine not ready');
    return { context: this.ctx, destination: this.mixBus };
  }

  private setupDspChain() {
    if (!this.ctx) return;

    this.mixBus = this.ctx.createGain();
    this.mixBus.gain.value = 1;

    // 10-band EQ chain
    this.eqFilters = EQ_FREQUENCIES.map((freq, idx) => {
      const filter = this.ctx!.createBiquadFilter();
      if (idx === 0) {
        filter.type = 'lowshelf';
      } else if (idx === EQ_FREQUENCIES.length - 1) {
        filter.type = 'highshelf';
      } else {
        filter.type = 'peaking';
        filter.Q.value = 1.4;
      }
      filter.frequency.value = freq;
      filter.gain.value = this.bandGains[idx];
      return filter;
    });

    // Dedicated sub-bass punch filter
    this.bassBoostFilter = this.ctx.createBiquadFilter();
    this.bassBoostFilter.type = 'lowshelf';
    this.bassBoostFilter.frequency.value = 85;
    this.bassBoostFilter.gain.value = this.bassBoostDb;

    // Spatial 3D stereo widener
    this.dryGain = this.ctx.createGain();
    this.dryGain.gain.value = 1;

    this.spatialGain = this.ctx.createGain();
    this.spatialGain.gain.value = (this.spatialAmount / 100) * 0.45;

    const splitter = this.ctx.createChannelSplitter(2);
    const merger = this.ctx.createChannelMerger(2);
    this.spatialDelayL = this.ctx.createDelay(0.05);
    this.spatialDelayR = this.ctx.createDelay(0.05);
    this.spatialDelayL.delayTime.value = 0.011;
    this.spatialDelayR.delayTime.value = 0.019;

    // Smart Peak Limiter
    this.limiter = this.ctx.createDynamicsCompressor();
    this.updateLimiterParams();

    // High-resolution FFT Analyser for 60fps visualizer
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.82;

    // Connect chain: mixBus -> eqFilters -> bassBoostFilter
    let currentNode: AudioNode = this.mixBus;
    for (const filter of this.eqFilters) {
      currentNode.connect(filter);
      currentNode = filter;
    }
    currentNode.connect(this.bassBoostFilter);

    // Dry path
    this.bassBoostFilter.connect(this.dryGain);
    this.dryGain.connect(this.limiter);

    // Spatial wet path
    this.bassBoostFilter.connect(splitter);
    splitter.connect(this.spatialDelayL, 0);
    splitter.connect(this.spatialDelayR, 1);
    this.spatialDelayL.connect(merger, 0, 1);
    this.spatialDelayR.connect(merger, 0, 0);
    merger.connect(this.spatialGain);
    this.spatialGain.connect(this.limiter);

    // Limiter -> Analyser -> Destination
    this.limiter.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);
  }

  public setActiveDeckImmediate(deck: 'A' | 'B') {
    if (!this.ctx || !this.deckAGain || !this.deckBGain) return;
    const now = this.ctx.currentTime;
    this.deckAGain.gain.cancelScheduledValues(now);
    this.deckBGain.gain.cancelScheduledValues(now);
    this.deckAGain.gain.setValueAtTime(deck === 'A' ? 1 : 0, now);
    this.deckBGain.gain.setValueAtTime(deck === 'B' ? 1 : 0, now);
  }

  public crossfadeToDeck(targetDeck: 'A' | 'B', durationSec: number) {
    if (!this.ctx || !this.deckAGain || !this.deckBGain) return;
    const now = this.ctx.currentTime;
    const incoming = targetDeck === 'A' ? this.deckAGain : this.deckBGain;
    const outgoing = targetDeck === 'A' ? this.deckBGain : this.deckAGain;

    incoming.gain.cancelScheduledValues(now);
    outgoing.gain.cancelScheduledValues(now);

    incoming.gain.setValueAtTime(0.001, now);
    outgoing.gain.setValueAtTime(Math.max(0.001, outgoing.gain.value), now);

    // Smooth equal-power-like linear ramp
    incoming.gain.linearRampToValueAtTime(1, now + durationSec);
    outgoing.gain.linearRampToValueAtTime(0, now + durationSec);
  }

  public async resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  public setBandGain(index: number, db: number) {
    const clamped = Math.max(-12, Math.min(12, db));
    this.bandGains[index] = clamped;
    if (this.eqFilters[index] && this.ctx) {
      this.eqFilters[index].gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.02);
    }
  }

  public getBandGains(): number[] {
    return [...this.bandGains];
  }

  public applyPreset(preset: EqPresetName) {
    const gains = EQ_PRESETS[preset];
    gains.forEach((g, idx) => this.setBandGain(idx, g));
  }

  public setBassBoost(db: number) {
    this.bassBoostDb = Math.max(0, Math.min(12, db));
    if (this.bassBoostFilter && this.ctx) {
      this.bassBoostFilter.gain.setTargetAtTime(this.bassBoostDb, this.ctx.currentTime, 0.02);
    }
  }

  public getBassBoost(): number {
    return this.bassBoostDb;
  }

  public setSpatial(percent: number) {
    this.spatialAmount = Math.max(0, Math.min(100, percent));
    if (this.spatialGain && this.ctx) {
      this.spatialGain.gain.setTargetAtTime((this.spatialAmount / 100) * 0.45, this.ctx.currentTime, 0.02);
    }
  }

  public getSpatial(): number {
    return this.spatialAmount;
  }

  public setLimiterEnabled(enabled: boolean) {
    this.limiterEnabled = enabled;
    this.updateLimiterParams();
  }

  public isLimiterEnabled(): boolean {
    return this.limiterEnabled;
  }

  private updateLimiterParams() {
    if (!this.limiter || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.limiterEnabled) {
      this.limiter.threshold.setValueAtTime(-2.0, now);
      this.limiter.knee.setValueAtTime(6.0, now);
      this.limiter.ratio.setValueAtTime(12.0, now);
      this.limiter.attack.setValueAtTime(0.003, now);
      this.limiter.release.setValueAtTime(0.15, now);
    } else {
      this.limiter.threshold.setValueAtTime(0, now);
      this.limiter.ratio.setValueAtTime(1.0, now);
    }
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }
}

export const audioEngine = new VynzaAudioEngine();
