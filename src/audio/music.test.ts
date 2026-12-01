import { describe, expect, it } from "vitest";
import { MUSIC_MOODS } from "../schema/config.ts";
import { AUDIO_RATE } from "./level.ts";
import { MUSIC_RMS_DB, musicPlan, renderMusic, samplePlan } from "./music.ts";
import { MOODS } from "./music-moods.ts";

const db = (x: number) => 20 * Math.log10(x);
const peak = (samples: Float32Array) => samples.reduce((max, s) => Math.max(max, Math.abs(s)), 0);
const rms = (samples: Float32Array) =>
  Math.sqrt(samples.reduce((sum, s) => sum + s * s, 0) / samples.length);

describe("musicPlan", () => {
  it("is the same for the same mood, seed and length", () => {
    for (const mood of MUSIC_MOODS)
      expect(musicPlan({ mood, seed: 3, seconds: 30 })).toEqual(
        musicPlan({ mood, seed: 3, seconds: 30 }),
      );
  });

  it("differs between seeds and between moods", () => {
    const calm = musicPlan({ mood: "calm", seed: 1, seconds: 30 });
    expect(musicPlan({ mood: "calm", seed: 2, seconds: 30 })).not.toEqual(calm);
    expect(musicPlan({ mood: "upbeat", seed: 1, seconds: 30 })).not.toEqual(calm);
  });

  it("plays more notes a second when upbeat or technical than when calm", () => {
    const rate = (mood: (typeof MUSIC_MOODS)[number]) =>
      musicPlan({ mood, seed: 1, seconds: 60 }).notes.length / 60;
    expect(rate("upbeat")).toBeGreaterThan(2 * rate("calm"));
    expect(rate("technical")).toBeGreaterThan(rate("upbeat"));
  });

  it("does not loop: most bars play notes no other bar plays", () => {
    // Over three minutes, a bar is its notes above the pad (pitch, instrument and where in the bar).
    for (const mood of MUSIC_MOODS) {
      const plan = musicPlan({ mood, seed: 4, seconds: 180 });
      const bar = MOODS[mood].bar;
      const bars = new Map<number, string[]>();
      for (const note of plan.notes) {
        if (note.instrument === "pad" || note.instrument === "drone" || note.at < 0) continue;
        const index = Math.floor(note.at / bar + 1e-6);
        const within = (note.at - index * bar).toFixed(3);
        bars.set(index, [...(bars.get(index) ?? []), `${note.midi}${note.instrument}${within}`]);
      }
      const distinct = new Set([...bars.values()].map((notes) => notes.sort().join()));
      expect(distinct.size / bars.size, mood).toBeGreaterThan(0.5);
    }
  });

  it("starts a new section at each scene, on the bar nearest it, unlike the one before, and splits long ones", () => {
    for (const mood of MUSIC_MOODS) {
      const bar = MOODS[mood].bar;
      const plan = musicPlan({ mood, seed: 7, seconds: 120, sections: [0, 4.1 * bar, 9.6 * bar] });
      const starts = plan.sections.map((s) => s.start);
      expect(starts, mood).toEqual(expect.arrayContaining([0, 4 * bar, 10 * bar]));
      // A section longer than the mood's is split, so a long scene moves on too.
      for (const [i, start] of starts.entries())
        expect((starts[i + 1] ?? 120) - start, mood).toBeLessThanOrEqual(
          MOODS[mood].sectionBars * bar + 1e-9,
        );
      for (const [i, section] of plan.sections.entries()) {
        const before = plan.sections[i - 1];
        if (!before) continue;
        const same =
          section.progression === before.progression &&
          section.pattern === before.pattern &&
          section.fullness === before.fullness;
        expect(same, `${mood} section ${i}`).toBe(false);
      }
    }
  });

  it("builds up: the intro plays fewer notes a bar than the full ending", () => {
    for (const mood of MUSIC_MOODS)
      for (const seed of [1, 2, 3]) {
        const bar = MOODS[mood].bar;
        const plan = musicPlan({ mood, seed, seconds: 12 * bar, sections: [0, 2 * bar] });
        const [intro, ...rest] = plan.sections;
        const last = rest.at(-1);
        if (!intro || !last) throw new Error("expected sections");
        expect([intro.fullness, last.fullness]).toEqual(["intro", "full"]);
        const perBar = (from: number, to: number) =>
          plan.notes.filter((n) => n.instrument !== "pad" && n.at >= from && n.at < to).length /
          ((to - from) / bar);
        expect(perBar(0, 2 * bar), `${mood} ${seed}`).toBeLessThan(perBar(last.start, 12 * bar));
      }
  });

  it("is full all through when it is one section, as a short video's music is", () => {
    for (const mood of MUSIC_MOODS)
      expect(
        musicPlan({ mood, seed: 1, seconds: MOODS[mood].bar * 1.5 }).sections.map(
          (s) => s.fullness,
        ),
      ).toEqual(["full"]);
  });

  it("never keeps a section longer than the mood's, whatever is left of a scene", () => {
    for (const mood of MUSIC_MOODS) {
      const { bar, sectionBars } = MOODS[mood];
      // A scene of one section and a bit, then one of one section and a half: remainders either way.
      const scenes = [0, (sectionBars + 3) * bar];
      const seconds = (2.5 * sectionBars + 3) * bar;
      const starts = musicPlan({ mood, seed: 1, seconds, sections: scenes }).sections.map(
        (s) => s.start,
      );
      for (const [i, start] of starts.entries())
        expect((starts[i + 1] ?? seconds) - start, `${mood} from ${start}`).toBeLessThanOrEqual(
          sectionBars * bar + 1e-9,
        );
    }
  });

  it("varies its pattern phrase by phrase, not only note by note", () => {
    // Under the small changes, a phrase must not replay the one before: few notes match the note a phrase earlier.
    for (const mood of MUSIC_MOODS) {
      const bar = MOODS[mood].bar;
      const plan = musicPlan({ mood, seed: 6, seconds: 9 * bar, sections: [0, bar] });
      const arpeggio = plan.notes.filter(
        (n) => n.instrument === MOODS[mood].arpeggio.instrument && n.at >= bar,
      );
      const at = new Map(arpeggio.map((n) => [n.at.toFixed(4), n.midi]));
      const later = arpeggio.filter((n) => n.at >= 5 * bar);
      const same = later.filter((n) => at.get((n.at - 4 * bar).toFixed(4)) === n.midi).length;
      expect(same / later.length, mood).toBeLessThan(0.45);
    }
  });

  it("ends on the full music, in the last section heard", () => {
    for (const mood of MUSIC_MOODS) {
      const bar = MOODS[mood].bar;
      const plan = musicPlan({ mood, seed: 3, seconds: 7.5 * bar, sections: [0, 3 * bar] });
      expect(plan.sections.at(-1)?.start, mood).toBeLessThan(7.5 * bar);
      expect(plan.sections.at(-1)?.fullness, mood).toBe("full");
    }
  });

  it("makes sections of its own when it is not given any, so a long piece still develops", () => {
    for (const mood of MUSIC_MOODS)
      expect(musicPlan({ mood, seed: 1, seconds: 180 }).sections.length, mood).toBeGreaterThan(1);
  });

  it("gives a sample the intro and then the full music, so a short sample shows both", () => {
    for (const mood of MUSIC_MOODS)
      expect(
        samplePlan({ mood, seed: 1, seconds: 15 }).sections.map((s) => s.fullness),
        mood,
      ).toEqual(["intro", "full"]);
  });

  it("keeps every note inside the music", () => {
    for (const mood of MUSIC_MOODS)
      for (const note of musicPlan({ mood, seed: 5, seconds: 20 }).notes) {
        expect(note.at).toBeGreaterThanOrEqual(-note.length);
        expect(note.at).toBeLessThan(20);
      }
  });
});

describe("renderMusic", () => {
  it("is exactly as long as asked, at 48 kHz", () => {
    const audio = renderMusic(musicPlan({ mood: "calm", seed: 1, seconds: 7.5 }));
    expect(audio.sampleRate).toBe(AUDIO_RATE);
    expect(audio.samples.length).toBe(7.5 * AUDIO_RATE);
  });

  it("gives the same samples for the same plan", () => {
    const plan = musicPlan({ mood: "technical", seed: 9, seconds: 6 });
    expect(renderMusic(plan).samples).toEqual(renderMusic(plan).samples);
  });

  it("fades in from silence and out to silence", () => {
    for (const mood of MUSIC_MOODS) {
      const { samples } = renderMusic(musicPlan({ mood, seed: 1, seconds: 12 }));
      expect(Math.abs(samples[0] ?? 1)).toBeLessThan(1e-3);
      expect(Math.abs(samples.at(-1) ?? 1)).toBeLessThan(1e-3);
    }
  }, 30_000);

  it("sits at one loudness whatever the mood, with peaks under -1 dBFS", () => {
    for (const mood of MUSIC_MOODS) {
      const { samples } = renderMusic(musicPlan({ mood, seed: 2, seconds: 12 }));
      expect(samples.every(Number.isFinite)).toBe(true);
      // Measured away from the fades.
      const middle = samples.subarray(4 * AUDIO_RATE, 7 * AUDIO_RATE);
      expect(db(rms(middle))).toBeGreaterThan(MUSIC_RMS_DB - 2);
      expect(db(rms(middle))).toBeLessThan(MUSIC_RMS_DB + 2);
      expect(db(peak(samples))).toBeLessThanOrEqual(-1);
    }
  }, 30_000);

  it("ends every note smoothly, with no click where it is cut", () => {
    // One short bell alone, so its tail is easy to see: the last sample before the cut is near silence.
    const note = { at: 1, length: 0.4, midi: 72, instrument: "bell" as const, gain: 0.5, phase: 0 };
    const { samples } = renderMusic({ seconds: 10, notes: [note] }, { master: false });
    const cut = Math.round((note.at + note.length) * AUDIO_RATE) - 1;
    const loudest = peak(samples.subarray(Math.round(note.at * AUDIO_RATE), cut));
    expect(Math.abs(samples[cut] ?? 1)).toBeLessThan(loudest * 0.01);
  });

  it("drops the pulse's pitch as it fades, as a soft kick does", () => {
    const note = {
      at: 0,
      length: 0.35,
      midi: 38,
      instrument: "pulse" as const,
      gain: 0.5,
      phase: 0,
    };
    const { samples } = renderMusic({ seconds: 1, notes: [note] }, { master: false });
    // Zero crossings a second, early and late in the note.
    const crossings = (from: number, to: number) => {
      let count = 0;
      for (let i = Math.round(from * AUDIO_RATE) + 1; i < Math.round(to * AUDIO_RATE); i++)
        if (Math.sign(samples[i] ?? 0) !== Math.sign(samples[i - 1] ?? 0)) count++;
      return count / (to - from) / 2;
    };
    expect(crossings(0.005, 0.06)).toBeGreaterThan(1.4 * crossings(0.2, 0.3));
  });

  it("keeps its loudness on short music too", () => {
    for (const seconds of [4, 8.5, 12]) {
      const { samples } = renderMusic(musicPlan({ mood: "calm", seed: 1, seconds }));
      const middle = samples.subarray(
        Math.round(samples.length * 0.4),
        Math.round(samples.length * 0.6),
      );
      expect(db(rms(middle))).toBeGreaterThan(MUSIC_RMS_DB - 3);
      expect(db(rms(middle))).toBeLessThan(MUSIC_RMS_DB + 3);
    }
  }, 30_000);

  it("plays a pad as its formula says", () => {
    const note = {
      at: 0.5,
      length: 4,
      midi: 60,
      instrument: "pad" as const,
      gain: 0.06,
      phase: 1.1,
    };
    const { samples } = renderMusic({ seconds: 5, notes: [note] }, { master: false });
    const f = 440 * 2 ** ((60 - 69) / 12);
    const expected = (t: number) => {
      let sum = 0;
      for (const [k, detune] of [-0.0012, 0, 0.0012].entries()) {
        const p = note.phase + (k * 2 * Math.PI) / 3;
        sum +=
          Math.sin(2 * Math.PI * f * (1 + detune) * t + p) +
          (0.008 / 0.06) * Math.sin(2 * Math.PI * 2 * f * t + p);
      }
      const release = Math.min(1, (note.length - t) / 0.02);
      return note.gain * release * Math.sin((Math.PI * t) / note.length) ** 2 * sum;
    };
    for (const t of [0.01, 0.7, 1.9, 3.3, 3.99]) {
      const i = Math.round((note.at + t) * AUDIO_RATE);
      expect(samples[i]).toBeCloseTo(expected(i / AUDIO_RATE - note.at), 5);
    }
  });
});
