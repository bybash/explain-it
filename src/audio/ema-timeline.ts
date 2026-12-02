/**
 * EMA Lightning's text handling and frame timeline, as pure functions: what
 * the ema-lightning package does in Python (frontend.py, chunker.py and
 * engine.py, Apache-2.0, https://github.com/canberk7/ema-lightning) and its
 * ONNX export does in JavaScript (web/tts.js, Apache-2.0,
 * https://huggingface.co/ozcancelik/ema-lightning-onnx). The graphs hold only
 * the network; this is the bookkeeping between them (decision 062).
 */

const TURKISH = new Set("çğıöşüÇĞİÖŞÜ");
const TYPOGRAPHY: Readonly<Record<string, string>> = {
  "’": "'",
  "‘": "'",
  ʼ: "'",
  "´": "'",
  "`": "'",
  "“": '"',
  "”": '"',
  "„": '"',
  "«": '"',
  "»": '"',
  "–": "-",
  "—": "-",
  "−": "-",
  "…": "...",
};
// Control characters and bidirectional marks, which would reach the model as letters.
// biome-ignore lint/suspicious/noControlCharactersInRegex: matching control characters is the point.
const UNSAFE = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f؜‎‏‪-‮⁦-⁩]/g;

/**
 * Text in the model's own alphabet: lowercased the Turkish way (İ → i,
 * I → ı), accents taken off every letter but Turkish ones, and anything
 * else the vocabulary lacks turned into a space.
 */
export const toAlphabet = (text: string, alphabet: ReadonlySet<string>): string => {
  const typed = [...text.replace(UNSAFE, " ")].map((ch) => TYPOGRAPHY[ch] ?? ch).join("");
  const lower = typed.replace(/İ/g, "i").replace(/I/g, "ı").toLocaleLowerCase("tr");
  let out = "";
  for (const letter of lower) {
    const plain = TURKISH.has(letter) ? letter : letter.normalize("NFKD").replace(/\p{M}/gu, "");
    out += plain !== "" && [...plain].every((c) => alphabet.has(c)) ? plain : " ";
  }
  return out.replace(/\s+/g, " ").trim();
};

/** How much a piece may hold: about ten seconds of speech, at most 250 letters. */
const LETTERS_PER_SECOND = 18;
const MAX_SECONDS = 10;
const MAX_LETTERS = 250;
/** The silence after a piece cut at a sentence, or at a clause or word, in seconds. */
const SENTENCE_PAUSE = 0.25;
const CLAUSE_PAUSE = 0.12;
/** Where a long text is cut, best first: after a sentence, a clause, or any word. */
const CUTS: readonly (readonly [RegExp, number])[] = [
  [/[.!?]+["')]*(?= )/g, SENTENCE_PAUSE],
  [/[,;:](?= )/g, CLAUSE_PAUSE],
  [/\S(?= )/g, CLAUSE_PAUSE],
];

/** A piece of text the model speaks in one go, and the silence after it. */
export type Piece = { readonly text: string; readonly pause: number };

/** A piece always ends with a sentence's end, so the model closes it as one. */
const finished = (piece: string): string =>
  /[.!?]$/.test(piece.replace(/["')]+$/, "")) ? piece : `${piece.replace(/[,;:\- ]+$/, "")}.`;

/** Cuts text into pieces of about ten seconds of speech at this speed. */
export const toPieces = (text: string, speed: number): Piece[] => {
  const limit = Math.floor(Math.min(MAX_LETTERS, LETTERS_PER_SECOND * MAX_SECONDS * speed));
  const pieces: { text: string; pause: number }[] = [];
  let rest = text.trim();
  while (rest !== "") {
    let cut = rest.length;
    let pause = 0;
    if (rest.length > limit) {
      cut = limit;
      const head = rest.slice(0, limit + 1);
      for (const [pattern, gap] of CUTS) {
        const ends = [...head.matchAll(pattern)].map((m) => m.index + m[0].length);
        const last = ends.at(-1);
        if (last !== undefined) {
          cut = last;
          pause = gap;
          break;
        }
      }
    }
    const piece = rest.slice(0, cut).trim();
    rest = rest.slice(cut).trim();
    if (/\p{L}/u.test(piece)) pieces.push({ text: finished(piece), pause });
  }
  const last = pieces.at(-1);
  if (last) last.pause = 0;
  return pieces;
};

/** Each letter's word, counting a space as part of the word before it, and where that word starts. */
export const lettersToWords = (
  piece: string,
): { readonly word: readonly number[]; readonly wordStart: readonly number[] } => {
  const starts: number[] = [];
  for (let i = 0; i < piece.length; i++)
    if (piece[i] !== " " && (i === 0 || piece[i - 1] === " ")) starts.push(i);
  if (starts.length === 0) starts.push(0);
  const bounds = [0, ...starts.slice(1), piece.length];
  const word: number[] = [];
  const wordStart: number[] = [];
  for (let w = 0; w + 1 < bounds.length; w++)
    for (let i = bounds[w] ?? 0; i < (bounds[w + 1] ?? 0); i++) {
      word.push(w);
      wordStart.push(bounds[w] ?? 0);
    }
  return { word, wordStart };
};

/** Adds to one entry of a typed array. */
const add = (values: Float32Array | Float64Array, at: number, amount: number) => {
  values[at] = (values[at] ?? 0) + amount;
};

/** The most frames a word, and a piece, may take (25 frames a second). */
const MAX_WORD_FRAMES = 250;
const MAX_FRAMES = 3000;

/** The frames a piece is made of: each frame's word, and the letters' and frames' positions. */
export type FramePlan = {
  readonly frames: number;
  /** Each frame's word. */
  readonly frameWord: Int32Array;
  /** Each letter's position, counted in letters across the piece. */
  readonly letterPosition: Float32Array;
  /** Each frame's position, counted in letters across the piece. */
  readonly framePosition: Float32Array;
};

/**
 * Lays a piece's frames out from the model's per-letter durations (in
 * frames): each word gets its letters' frames, rounded, and every letter and
 * frame a position measured in letters, which the model's aligner reads.
 */
export const planFrames = (
  word: readonly number[],
  wordStart: readonly number[],
  durations: ArrayLike<number>,
  speed: number,
): FramePlan => {
  const letters = word.length;
  const words = (word.at(-1) ?? 0) + 1;
  const d = Float32Array.from({ length: letters }, (_, i) => (durations[i] ?? 0) / speed);
  const sums = new Float64Array(words);
  for (let i = 0; i < letters; i++) add(sums, word[i] ?? 0, d[i] ?? 0);
  const counts = Array.from(sums, (s) => Math.min(MAX_WORD_FRAMES, Math.max(1, Math.round(s))));
  const frames = Math.min(
    counts.reduce((a, b) => a + b, 0),
    MAX_FRAMES,
  );
  const frameWord = new Int32Array(frames);
  const withinWord = new Float32Array(frames);
  for (let w = 0, f = 0; w < words; w++) {
    const count = counts[w] ?? 1;
    for (let j = 0; j < count && f < frames; j++, f++) {
      frameWord[f] = w;
      withinWord[f] = j / count;
    }
  }
  // Where each letter sits inside its word, by duration.
  const c = Float32Array.from(d, (x) => Math.max(x, 1e-4));
  const done = new Float32Array(letters);
  const total = new Float32Array(words);
  for (let i = 0, acc = 0; i < letters; i++) {
    acc += c[i] ?? 0;
    done[i] = acc;
    add(total, word[i] ?? 0, c[i] ?? 0);
  }
  const before = (i: number) => (done[i] ?? 0) - (c[i] ?? 0);
  // Each word's length and where it starts, counted in letters.
  const length = new Float32Array(words);
  for (const w of word) add(length, w, 1);
  const offset = new Float32Array(words);
  for (let w = 1; w < words; w++)
    offset[w] = (offset[w - 1] ?? 0) + Math.max(length[w - 1] ?? 0, 1);
  const letterPosition = new Float32Array(letters);
  for (let i = 0; i < letters; i++) {
    const w = word[i] ?? 0;
    const inWord =
      ((done[i] ?? 0) - before(wordStart[i] ?? 0) - 0.5 * (c[i] ?? 0)) /
      Math.max(total[w] ?? 0, 1e-8);
    letterPosition[i] =
      (offset[w] ?? 0) + Math.min(1, Math.max(0, inWord)) * Math.max(length[w] ?? 0, 1);
  }
  const framePosition = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    const w = frameWord[f] ?? 0;
    framePosition[f] = (offset[w] ?? 0) + (withinWord[f] ?? 0) * Math.max(length[w] ?? 0, 1);
  }
  return { frames, frameWord, letterPosition, framePosition };
};

/** The decoder's windows of frames, `size` at a time: [start, end) pairs covering every frame. */
export const frameWindows = (frames: number, size: number): (readonly [number, number])[] => {
  const spans: (readonly [number, number])[] = [];
  for (let start = 0; start < frames; start += size)
    spans.push([start, Math.min(frames, start + size)]);
  return spans;
};

/**
 * Seeded standard normal noise (mulberry32 and Box–Muller): the same seed
 * gives the same noise, so the same line gives the same speech.
 */
export const seededNoise = (seed: number, count: number): Float32Array => {
  let state = seed >>> 0;
  const uniform = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = new Float32Array(count);
  for (let i = 0; i < count; i += 2) {
    const r = Math.sqrt(-2 * Math.log(1 - uniform()));
    const angle = 2 * Math.PI * uniform();
    out[i] = r * Math.cos(angle);
    if (i + 1 < count) out[i + 1] = r * Math.sin(angle);
  }
  return out;
};
