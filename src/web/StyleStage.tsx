import { useEffect, useState } from "react";
import type { OpenedProject } from "../schema/api.ts";
import type { Config, LogoImages } from "../schema/config.ts";
import { PlayerControls } from "./PlayerControls.tsx";
import { Pill } from "./ui.tsx";
import { usePlayback } from "./usePlayback.ts";
import { usePreviewFrame } from "./usePreviewFrame.ts";
import { ShowDark, VideoFrame } from "./VideoFrame.tsx";

/**
 * The video as the unsaved style draws it (SPEC, User flow), with the player
 * the renderer captures: it plays without its sound, and has buttons for the
 * title card, each beat and the end. A video in both modes shows either.
 */
export const StyleStage = ({
  opened,
  config,
  logo,
  showing,
}: {
  opened: OpenedProject;
  config: Config;
  logo: LogoImages | undefined;
  /** A scene being changed elsewhere in the form (its camera): shown, unless it already is. */
  showing?: { readonly scene: string; readonly asked: number } | undefined;
}) => {
  const [darkShown, setDarkShown] = useState(false);
  const mode = config.theme.mode === "both" ? (darkShown ? "dark" : "light") : config.theme.mode;
  const preview = usePreviewFrame({ opened, config, mode, logo });
  const { duration, marks } = preview;
  const playback = usePlayback({ duration, show: preview.seek });
  const { at, seek } = playback;

  // Each time a scene is asked for, the preview moves to its first beat unless one of its beats is on screen.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a new ask moves the preview.
  useEffect(() => {
    if (!showing) return;
    const own = marks.filter((m) => m.scene === showing.scene);
    const first = own[0];
    const last = own.at(-1);
    if (!first || !last) return;
    const inside = at >= first.at - 0.5 && at <= last.at + 0.5;
    if (!inside) seek(first.at);
  }, [showing?.asked]);

  if (!preview.ready)
    return <p className="my-4 text-muted">The preview needs the graph and the script.</p>;

  return (
    <>
      <VideoFrame
        preview={preview}
        format={config.output.format}
        title="The video with this style"
      />
      <PlayerControls playback={playback} duration={duration} />
      <div className="mt-3 flex shrink-0 items-center gap-3">
        {/* biome-ignore lint/a11y/useSemanticElements: a row of buttons, not a form's fieldset. */}
        <div
          className="flex min-w-0 flex-1 gap-2 overflow-x-auto p-1"
          role="group"
          aria-label="Go to"
        >
          {marks.map((mark) => (
            <Pill key={mark.label} className="shrink-0" onClick={() => seek(mark.at)}>
              {mark.label}
            </Pill>
          ))}
        </div>
        {config.theme.mode === "both" && <ShowDark dark={darkShown} show={setDarkShown} />}
      </div>
    </>
  );
};
