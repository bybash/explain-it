import { type ReactNode, useEffect, useRef } from "react";
import type { OpenedProject } from "../schema/api.ts";
import { DEFAULT_CONFIG } from "../schema/config.ts";
import { stageOf } from "../schema/stage.ts";
import { PlayerControls } from "./PlayerControls.tsx";
import { beatAt } from "./preview-time.ts";
import { usePlayback } from "./usePlayback.ts";
import { usePreviewFrame } from "./usePreviewFrame.ts";
import { useSavedLogo } from "./useSavedLogo.ts";

/**
 * The saved script as a video, without its sound, at the beat being edited;
 * under it the strip of beats, told which one is on screen.
 */
export const ScriptStage = ({
  opened,
  beat,
  picks,
  unsaved,
  strip,
}: {
  opened: OpenedProject;
  /** The beat being edited, by id: shown, once it is in the saved script. */
  beat: string | undefined;
  /** How often one was picked, so picking the same one goes back to it. */
  picks: number;
  unsaved: boolean;
  strip: (playing: string | undefined) => ReactNode;
}) => {
  const config = opened.config ?? DEFAULT_CONFIG;
  const { width, height } = stageOf(config.output.format);
  const logo = useSavedLogo(opened.slug, JSON.stringify(opened.config));
  const mode = config.theme.mode === "dark" ? "dark" : "light";
  const preview = usePreviewFrame({ opened, config, mode, logo });
  const { duration, beats } = preview;
  const playback = usePlayback({ duration, show: preview.seek });

  /** Goes to the beat being edited: its middle, where what it shows is on screen, or its start to play on from. */
  const show = () => {
    const span = beats.find((b) => b.id === beat);
    if (span) playback.seek(playback.playing ? span.start : (span.start + span.end) / 2);
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a beat picked moves the picture.
  useEffect(show, [beat, picks]);
  // The video drawn anew, as after a save, may time the beats differently: the beat is followed, unless
  // the picture was somewhere else.
  const before = useRef(beats);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only new times ask.
  useEffect(() => {
    const was = before.current;
    before.current = beats;
    const elsewhere = was.some((b) => b.id === beat) && beatAt(was, playback.at)?.id !== beat;
    if (!elsewhere && !playback.playing) show();
  }, [beats]);

  return (
    <>
      {/* As tall as the frame at the full width, or as the window leaves it: the frame then narrows. */}
      <div
        className="grid min-h-44 w-full place-items-center [container-type:size] max-[861px]:max-h-[70dvh] max-[861px]:shrink-0"
        style={{ aspectRatio: `${width} / ${height}` }}
      >
        <div
          className="max-w-full overflow-hidden rounded-box border border-line bg-surface"
          style={{
            aspectRatio: `${width} / ${height}`,
            width: `min(100cqw, calc(100cqh * ${width / height}))`,
          }}
        >
          {/* Unseen until it has drawn, as an empty page is white in the dark look too. */}
          <iframe
            {...preview.frameProps}
            title="The video"
            className="block size-full data-[drawn=false]:opacity-0"
            data-drawn={duration > 0}
          />
        </div>
      </div>
      {preview.problem && <p className="mt-2 text-error text-sm">{preview.problem}</p>}
      <PlayerControls playback={playback} duration={duration} />
      <p className="mt-1 min-h-5 text-muted text-xs">
        {unsaved && "The picture shows the script as last saved."}
      </p>
      {strip(beatAt(beats, playback.at)?.id)}
    </>
  );
};
