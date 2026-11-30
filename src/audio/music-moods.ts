import type { MusicMood } from "../schema/config.ts";

export const INSTRUMENTS = ["pad", "pluck", "bell", "pulse", "drone"] as const;
export type Instrument = (typeof INSTRUMENTS)[number];

/** A chord as MIDI notes, lowest first; its first note is the root. */
export type Chord = readonly number[];

/** A mood as data: its progressions, a chord a bar, and what plays over them (decisions 014 and 058). */
export type MoodSpec = {
  /** Progressions in one key; each section of the music plays one, and the next plays another. */
  readonly progressions: readonly (readonly Chord[])[];
  /** Seconds a chord lasts: the tempo. */
  readonly bar: number;
  /** Bars in a section when the music is not told where its sections start, and the longest a section stays the same. */
  readonly sectionBars: number;
  /** A sustained chord under everything, at this gain. */
  readonly padGain?: number;
  /** The chord's root held an octave down, at this gain. */
  readonly droneGain?: number;
  readonly arpeggio: {
    readonly instrument: Instrument;
    readonly perBar: number;
    /** Semitones above the chord. */
    readonly octave: number;
    readonly length: number;
    readonly gain: number;
    /** Indexes into the chord; each section plays one, another than the section before. */
    readonly patterns: readonly (readonly number[])[];
  };
  /** A soft low thump on each beat. */
  readonly pulse?: { readonly perBar: number; readonly gain: number };
};

const beats = (bpm: number) => (4 * 60) / bpm;

// The moods' chords.
const CMAJ9: Chord = [48, 55, 59, 62, 64];
const AM9: Chord = [45, 52, 55, 59, 64];
const FMAJ9: Chord = [41, 48, 52, 55, 57];
const G6: Chord = [43, 50, 55, 59, 64];
const D: Chord = [50, 57, 62, 66, 69];
const A: Chord = [45, 52, 57, 61, 64];
const BM: Chord = [47, 54, 59, 62, 66];
const G: Chord = [43, 50, 55, 59, 62];
const DM9: Chord = [50, 53, 57, 60, 64];
const BBMAJ7: Chord = [46, 53, 57, 62];
const FMAJ7: Chord = [41, 48, 52, 57];
const C: Chord = [48, 55, 60, 64];
const EM7: Chord = [40, 47, 50, 55, 59];
const FSHARPM: Chord = [42, 49, 54, 57, 61];
const GM7: Chord = [43, 50, 55, 58, 62];
const AM7: Chord = [45, 52, 57, 60, 64];

export const MOODS: Readonly<Record<MusicMood, MoodSpec>> = {
  // The prototype: Cmaj9, Am9, Fmaj9, G6, 8 s a chord, with a high pluck six times a bar.
  // Then Fmaj9, G6, Em7, Am9, and Am9, Fmaj9, Cmaj9, G6: the same chords and one more, in other orders.
  calm: {
    progressions: [
      [CMAJ9, AM9, FMAJ9, G6],
      [FMAJ9, G6, EM7, AM9],
      [AM9, FMAJ9, CMAJ9, G6],
    ],
    bar: 8,
    sectionBars: 4,
    padGain: 0.06,
    arpeggio: {
      instrument: "pluck",
      perBar: 6,
      octave: 24,
      length: 2.5,
      gain: 0.05,
      // The first is the prototype's (every other chord tone); all stay within the chord's octave.
      patterns: [
        [0, 2, 4, 1, 3, 0],
        [0, 1, 2, 3, 4, 2],
        [4, 2, 0, 3, 1, 4],
      ],
    },
  },
  // D, A, Bm, G (I–V–vi–IV): a light pad, a bouncy eighth-note pluck and a pulse on the beat.
  // Then Bm, G, D, A (vi–IV–I–V), and G, A, F♯m, Bm (IV–V–iii–vi).
  upbeat: {
    progressions: [
      [D, A, BM, G],
      [BM, G, D, A],
      [G, A, FSHARPM, BM],
    ],
    bar: beats(100),
    sectionBars: 8,
    padGain: 0.035,
    arpeggio: {
      instrument: "pluck",
      perBar: 8,
      octave: 12,
      length: 0.8,
      gain: 0.05,
      patterns: [
        [0, 2, 4, 2, 1, 3, 4, 3],
        [0, 1, 2, 3, 4, 3, 2, 1],
        [0, 4, 2, 4, 1, 4, 3, 4],
      ],
    },
    pulse: { perBar: 4, gain: 0.12 },
  },
  // Dm9, B♭maj7, Fmaj7, C: sixteenth-note glassy notes over a held drone, no pad.
  // Then Gm7, Dm9, B♭maj7, C, and B♭maj7, C, Dm9, Am7.
  technical: {
    progressions: [
      [DM9, BBMAJ7, FMAJ7, C],
      [GM7, DM9, BBMAJ7, C],
      [BBMAJ7, C, DM9, AM7],
    ],
    bar: beats(110),
    sectionBars: 8,
    droneGain: 0.05,
    arpeggio: {
      instrument: "bell",
      perBar: 16,
      octave: 24,
      length: 0.4,
      gain: 0.035,
      patterns: [
        [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1, 2, 3],
        [0, 2, 1, 3, 2, 4, 3, 1, 0, 2, 1, 3, 2, 4, 3, 1],
        [0, 3, 1, 4, 2, 0, 3, 1, 4, 2, 0, 3, 1, 4, 2, 4],
      ],
    },
  },
};
