import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  frameWindows,
  lettersToWords,
  planFrames,
  seededNoise,
  toAlphabet,
  toPieces,
} from "./ema-timeline.ts";

const ALPHABET = new Set([..." !\"'(),-.:;?abcdefghijklmnopqrstuvwxyzçöüğış"]);

describe("toAlphabet", () => {
  it("lowercases the Turkish way and keeps Turkish letters", () => {
    expect(toAlphabet("IŞIK İzmir'de Çok Güzel", ALPHABET)).toBe("ışık izmir'de çok güzel");
  });

  it("takes accents off other letters and turns what the model lacks into spaces", () => {
    expect(toAlphabet("Café → naïve 100€‮", ALPHABET)).toBe("cafe naive");
  });

  it("turns typographic quotes and dashes into plain ones", () => {
    expect(toAlphabet("“Evet” – dedi…", ALPHABET)).toBe('"evet" - dedi...');
  });
});

describe("toPieces", () => {
  it("keeps a short text whole, ending it as a sentence, with no pause after", () => {
    expect(toPieces("merhaba dünya", 1)).toEqual([{ text: "merhaba dünya.", pause: 0 }]);
  });

  it("cuts a long text after a sentence, with a pause, before cutting at a word", () => {
    const sentence = `${"kelime ".repeat(20).trim()}.`;
    const pieces = toPieces(`${sentence} ${sentence} ${sentence}`, 1);
    expect(pieces.length).toBeGreaterThan(1);
    expect(pieces[0]).toEqual({ text: sentence, pause: 0.25 });
    expect(pieces.at(-1)?.pause).toBe(0);
  });

  it("makes smaller pieces when the speech is slower", () => {
    const text = "bir iki üç dört beş altı yedi sekiz dokuz on ".repeat(8);
    expect(toPieces(text, 0.5).length).toBeGreaterThan(toPieces(text, 1).length);
  });

  it("loses no word and makes no piece longer than it may be", () => {
    fc.assert(
      fc.property(
        fc.array(fc.stringMatching(/^[a-zçğıöşü]{1,12}$/), { minLength: 1, maxLength: 80 }),
        fc.constantFrom(0.5, 1, 2),
        (words, speed) => {
          const pieces = toPieces(words.join(" "), speed);
          const back = pieces.map((p) => p.text.replace(/\.$/, "")).join(" ");
          expect(back.split(" ")).toEqual(words);
          for (const p of pieces) expect(p.text.length).toBeLessThanOrEqual(251);
        },
      ),
    );
  });
});

describe("lettersToWords", () => {
  it("gives a space to the word before it, as the package does", () => {
    expect(lettersToWords("ab cd")).toEqual({ word: [0, 0, 0, 1, 1], wordStart: [0, 0, 0, 3, 3] });
  });
});

describe("planFrames", () => {
  const { word, wordStart } = lettersToWords("ab cd");

  it("gives each word its letters' frames, rounded, and each frame its word", () => {
    const plan = planFrames(word, wordStart, [2, 2, 1, 2, 2.4], 1);
    expect(plan.frames).toBe(9);
    expect([...plan.frameWord]).toEqual([0, 0, 0, 0, 0, 1, 1, 1, 1]);
  });

  it("makes fewer frames when faster, and at least one a word", () => {
    expect(planFrames(word, wordStart, [2, 2, 1, 2, 2], 2).frames).toBe(5);
    expect(planFrames(word, wordStart, [0, 0, 0, 0, 0], 1).frames).toBe(2);
  });

  it("places letters and frames in order, within their words", () => {
    const plan = planFrames(word, wordStart, [2, 2, 1, 2, 2], 1);
    const sorted = (values: Float32Array) =>
      [...values].every((v, i, a) => i === 0 || v >= (a[i - 1] ?? 0));
    expect(sorted(plan.framePosition)).toBe(true);
    expect(sorted(plan.letterPosition)).toBe(true);
    expect(plan.framePosition[0]).toBe(0);
    expect(plan.letterPosition.at(-1)).toBeLessThanOrEqual(5);
  });
});

describe("frameWindows", () => {
  it("covers every frame once", () => {
    expect(frameWindows(250, 100)).toEqual([
      [0, 100],
      [100, 200],
      [200, 250],
    ]);
    expect(frameWindows(0, 100)).toEqual([]);
  });
});

describe("seededNoise", () => {
  it("is the same for the same seed and different for another", () => {
    expect(seededNoise(7, 9)).toEqual(seededNoise(7, 9));
    expect(seededNoise(7, 9)).not.toEqual(seededNoise(8, 9));
  });

  it("is about standard normal", () => {
    const noise = seededNoise(1, 20_000);
    const mean = noise.reduce((a, b) => a + b, 0) / noise.length;
    const variance = noise.reduce((a, b) => a + (b - mean) ** 2, 0) / noise.length;
    expect(Math.abs(mean)).toBeLessThan(0.05);
    expect(Math.abs(variance - 1)).toBeLessThan(0.05);
  });
});
