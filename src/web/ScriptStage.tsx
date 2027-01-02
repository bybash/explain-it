import { useEffect, useRef } from "react";
import type { OpenedProject } from "../schema/api.ts";
import { DEFAULT_CONFIG } from "../schema/config.ts";
import type { Storyboard } from "../schema/storyboard.ts";
import { PlayerControls } from "./PlayerControls.tsx";
import { PreviewBeats } from "./PreviewBeats.tsx";
import { beatAt } from "./preview-time.ts";
import { usePlayback } from "./usePlayback.ts";
import { usePreviewFrame } from "./usePreviewFrame.ts";
import { useSavedLogo } from "./useSavedLogo.ts";
import { VideoFrame } from "./VideoFrame.tsx";

const NO_WARNINGS: ReadonlyMap<string, number> = new Map();

/**
 * The script as a video, without its sound, over a strip of its beats: a
 * beat picked there, or named by the address, is shown.
 */
export const ScriptStage = ({
  opened,
  storyboard,
  beat,
  stale,
}: {
  opened: OpenedProject;
  storyboard: Storyboard;
  /** The beat the address names, by id. */
  beat: string | undefined;
  /** The beats a change to the graph has outdated. */
  stale: ReadonlySet<string>;
}) => {
  const config = opened.config ?? DEFAULT_CONFIG;
  const logo = useSavedLogo(opened.slug, JSON.stringify(opened.config));
  const mode = config.theme.mode === "dark" ? "dark" : "light";
  const preview = usePreviewFrame({ opened, config, mode, logo });
  const { duration, beats } = preview;
  const playback = usePlayback({ duration, show: preview.seek });

  /** Goes to a beat: its middle, where what it shows is on screen, or its start to play on from. */
  const show = (id: string | undefined) => {
    const span = beats.find((b) => b.id === id);
    if (span) playback.seek(playback.playing ? span.start : (span.start + span.end) / 2);
  };
  /** The beat the address named that was shown, so a video drawn anew does not go back to it. */
  const shown = useRef<string>(undefined);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a new address, or the first times, ask.
  useEffect(() => {
    if (beat === undefined || beat === shown.current || beats.length === 0) return;
    shown.current = beat;
    show(beat);
  }, [beat, beats]);

  return (
    <>
      <VideoFrame preview={preview} format={config.output.format} title="The video" />
      <PlayerControls playback={playback} duration={duration} />
      <PreviewBeats
        storyboard={storyboard}
        beats={beats}
        current={beatAt(beats, playback.at)?.id}
        warnings={NO_WARNINGS}
        warningsOutOfDate={false}
        stale={stale}
        seek={show}
      />
    </>
  );
};
