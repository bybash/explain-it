import { useEffect, useRef, useState } from "react";
import { stopsPlaying } from "./playback.ts";

/**
 * Plays a video drawn by `show(t)`: its time, play and pause, and going to a
 * moment. The picture follows the soundtrack's clock once there is `sound`,
 * in the audio element given `audio`, and a clock of its own until then.
 */
export const usePlayback = ({
  duration,
  sound = false,
  show,
}: {
  duration: number;
  sound?: boolean;
  show: (t: number) => void;
}) => {
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);
  /** When the silent clock read 0 s, so a seek while playing moves it. */
  const clockZero = useRef(0);

  const seek = (t: number) => {
    const to = Math.max(0, Math.min(t, duration));
    setAt(to);
    show(to);
    if (audio.current) audio.current.currentTime = to;
    clockZero.current = performance.now() - to * 1000;
  };

  // The video's length, read by the play loop: a new length, as when the measured voice times the
  // beats anew just after the sound is ready, must not restart the loop, which pauses the sound.
  const length = useRef(duration);
  length.current = duration;

  // biome-ignore lint/correctness/useExhaustiveDependencies: `show` only posts to the iframe; `at` is where play starts, not a reason to restart.
  useEffect(() => {
    if (!playing) return;
    const sounding = audio.current && sound ? audio.current : undefined;
    // Play at the end starts again from the beginning.
    const from = at >= length.current - 0.05 ? 0 : at;
    clockZero.current = performance.now() - from * 1000;
    if (sounding) {
      sounding.currentTime = from;
      void sounding.play().catch((error: unknown) => {
        if (stopsPlaying(error)) setPlaying(false);
      });
    }
    let frame = requestAnimationFrame(function tick() {
      const t = sounding ? sounding.currentTime : (performance.now() - clockZero.current) / 1000;
      if (t >= length.current || sounding?.ended) {
        setPlaying(false);
        return;
      }
      setAt(t);
      show(t);
      frame = requestAnimationFrame(tick);
    });
    return () => {
      cancelAnimationFrame(frame);
      sounding?.pause();
    };
  }, [playing, sound]);

  return { at, playing, setPlaying, seek, audio };
};
