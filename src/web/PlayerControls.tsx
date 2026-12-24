import { PauseIcon, PlayIcon } from "./icons.tsx";
import { clockTime } from "./preview-time.ts";
import type { usePlayback } from "./usePlayback.ts";

/** Play or pause, and the time to drag, under a video. */
export const PlayerControls = ({
  playback: { at, playing, setPlaying, seek },
  duration,
}: {
  playback: ReturnType<typeof usePlayback>;
  duration: number;
}) => (
  <div className="mt-3 flex items-center gap-3">
    <button
      type="button"
      className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full bg-ink text-page"
      onClick={() => setPlaying((p) => !p)}
      aria-label={playing ? "Pause" : "Play"}
      data-tip={playing ? "Pause" : "Play"}
      data-tip-side="right"
    >
      {playing ? <PauseIcon /> : <PlayIcon />}
    </button>
    <input
      type="range"
      className="min-w-0 flex-1 accent-ink"
      min={0}
      max={duration}
      step={0.1}
      value={Math.min(at, duration)}
      onChange={(e) => seek(Number(e.target.value))}
      aria-label="Time in the video"
    />
    <span className="text-muted text-sm tabular-nums">
      {clockTime(at)} / {clockTime(duration)}
    </span>
  </div>
);
