import type { Song } from '../types';
import { audioEngine } from './audioEngine';

type Scheduled = { source: AudioBufferSourceNode; song: Song; start: number; end: number };
type Hooks = {
  url: (id: number) => Promise<string>;
  next: () => Song | null;
  advance: (song: Song) => void;
  fallback: () => void;
  progress: (time: number, duration: number) => void;
};

// Keep both tracks on the same audio clock. Large or unknown sources use the streaming decks.
export class Gapless {
  private output = audioEngine.gaplessOutput();
  private gain = this.output.context.createGain();
  private active?: Scheduled;
  private queued?: Scheduled;
  private controller?: AbortController;
  private timer = 0;
  private stopped = false;

  constructor(private hooks: Hooks, volume: number) {
    this.gain.gain.value = volume;
    this.gain.connect(this.output.destination);
  }
  setVolume(value: number) { this.gain.gain.value = value; }

  private async decode(song: Song) {
    if (!song.duration || song.duration > 360) throw new Error('Stream long tracks');
    const controller = new AbortController();
    this.controller?.abort();
    this.controller = controller;
    const url = await this.hooks.url(song.id);
    try {
      const response = await fetch(url, { signal: controller.signal });
      const bytes = Number(response.headers.get('Content-Length'));
      if (!response.ok || !bytes || bytes > 12 * 1024 * 1024) {
        controller.abort();
        throw new Error('Use streaming');
      }
      const buffer = await this.output.context.decodeAudioData(await response.arrayBuffer());
      if (this.stopped || controller.signal.aborted) throw new Error('Cancelled');
      return buffer;
    } finally {
      if (url.startsWith('blob:')) URL.revokeObjectURL(url);
    }
  }

  private schedule(song: Song, buffer: AudioBuffer, at: number, offset = 0): Scheduled {
    const source = this.output.context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.gain);
    source.start(at, offset);
    const scheduled = { source, song, start: at - offset, end: at - offset + buffer.duration };
    source.onended = () => {
      source.disconnect();
      if (this.stopped || this.active !== scheduled) return;
      if (!this.queued) { this.stop(); this.hooks.fallback(); return; }
      this.active = this.queued;
      this.queued = undefined;
      this.hooks.advance(this.active.song);
      this.tick();
      // React commits the new track before planning the following one.
    };
    return scheduled;
  }

  async start(song: Song, position: number) {
    const buffer = await this.decode(song);
    this.active = this.schedule(song, buffer, this.output.context.currentTime, position < buffer.duration ? position : 0);
    this.timer = window.setInterval(() => this.tick(), 150);
    this.tick();
  }

  private tick() {
    if (!this.active) return;
    const { start, end } = this.active;
    this.hooks.progress(Math.max(0, this.output.context.currentTime - start), end - start);
  }

  async plan() {
    if (!this.active || this.stopped) return;
    this.controller?.abort();
    this.queued?.source.stop();
    this.queued = undefined;
    const next = this.hooks.next();
    if (!next) return;
    const current = this.active;
    try {
      const buffer = await this.decode(next);
      if (!this.stopped && current === this.active && current.end > this.output.context.currentTime)
        this.queued = this.schedule(next, buffer, current.end);
    } catch { /* The end handler switches to streaming if decoding fails. */ }
  }

  stop() {
    this.stopped = true;
    this.controller?.abort();
    clearInterval(this.timer);
    this.active?.source.stop();
    this.queued?.source.stop();
    this.gain.disconnect();
  }
}
