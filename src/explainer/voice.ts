import { VOICE_WAV_PREFIX } from "../schema/explainer.ts";
import type { VoiceSpan } from "../share/explainer.ts";

/** How far the voice may drift from the clock before it is put back, in seconds. */
const DRIFT = 0.2;
/** How long a voice plays before it is held to the clock, in seconds. */
const SETTLING = 0.5;

/**
 * The page's voice (decision 061): off until the reader turns it on, then
 * saying what each move asks for and stopping where that ends. A browser's
 * uncompressed WAV can act as the clock when it is playing.
 */
export class Voice {
  readonly carried: boolean;
  private on = false;
  private readonly audio: HTMLAudioElement;
  private readonly audioClock: boolean;
  private span: VoiceSpan | undefined;
  private watching = false;

  /** The voice in `audio`, when the page carries one; the subtitles show what it says. */
  constructor(audio: HTMLAudioElement, src: string | undefined) {
    this.audio = audio;
    this.carried = src !== undefined;
    this.audioClock = src?.startsWith(VOICE_WAV_PREFIX) ?? false;
    if (src) audio.src = src;
  }

  /** Turns the voice on or off, saying `span` once on; returns whether it is on. */
  toggle(span: VoiceSpan | undefined): boolean {
    this.on = !this.on;
    this.say(span);
    return this.on;
  }

  /** Turns the voice off, as a presenter speaks for it. */
  off(): void {
    this.on = false;
    this.say(undefined);
  }

  /** Says `span` when the voice is on, or falls silent. */
  say(span: VoiceSpan | undefined): void {
    if (!this.carried || !this.on || !span) {
      this.audio.pause();
      this.span = undefined;
      return;
    }
    this.audio.currentTime = span.from;
    this.span = span;
    // A browser that refuses to play leaves the page silent, never broken.
    this.audio.play().catch(() => {});
    if (!this.watching) {
      this.watching = true;
      requestAnimationFrame(this.watch);
    }
  }

  /** An armed, playing WAV supplies the time; silent playback keeps the animation clock. */
  time(): number | undefined {
    return this.audioClock &&
      this.on &&
      this.span &&
      !this.audio.paused &&
      !this.audio.ended &&
      !this.audio.seeking &&
      this.audio.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
      this.audio.error === null
      ? this.audio.currentTime
      : undefined;
  }

  /**
   * Keeps the voice with the clock while the page plays. Not in its first
   * moments: a voice that starts late would be put forward past its first
   * words.
   */
  follow(t: number): void {
    const under = this.audio.currentTime - (this.span?.from ?? 0);
    if (
      !this.audioClock &&
      this.on &&
      !this.audio.paused &&
      under > SETTLING &&
      Math.abs(this.audio.currentTime - t) > DRIFT
    )
      this.audio.currentTime = t;
  }

  /** Stops the voice where its span ends, checked every frame while it plays. */
  private readonly watch = (): void => {
    const end = this.span?.to;
    if (this.audio.paused || end === undefined) {
      this.watching = false;
      return;
    }
    if (this.audio.currentTime >= end) {
      this.audio.pause();
      this.span = undefined;
      this.watching = false;
      return;
    }
    requestAnimationFrame(this.watch);
  };
}
