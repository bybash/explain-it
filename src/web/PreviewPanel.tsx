import { useCallback, useEffect, useState } from "react";
import type { OpenedProject, PreviewSound } from "../schema/api.ts";
import { DEFAULT_CONFIG } from "../schema/config.ts";
import { formatErrors } from "../schema/errors.ts";
import { getPreviewSound, onServerEvents, previewSoundUrl, startPreviewSound } from "./api.ts";
import { ChecksTab } from "./ChecksTab.tsx";
import { checkRows, type WarningPlace } from "./check-rows.ts";
import { InEditTab } from "./EditPlace.tsx";
import { PlayerControls } from "./PlayerControls.tsx";
import { PreviewBeats } from "./PreviewBeats.tsx";
import { beatAt } from "./preview-time.ts";
import { projectHref } from "./route.ts";
import { Pill } from "./ui.tsx";
import { usePlayback } from "./usePlayback.ts";
import { usePreviewChecks } from "./usePreviewChecks.ts";
import { usePreviewFrame } from "./usePreviewFrame.ts";
import { useSavedLogo } from "./useSavedLogo.ts";
import { ShowDark, VideoFrame } from "./VideoFrame.tsx";

const NO_WARNINGS: ReadonlyMap<string, number> = new Map();

/** How long the first line may take before the panel says the model may be downloading. */
const SLOW_START_MS = 3000;

/** What the voice and the mix are doing, in a line. */
const soundLine = (sound: PreviewSound, voiced: boolean): string => {
  switch (sound.state) {
    case "idle":
      return "Getting the sound ready…";
    case "speaking":
      return sound.total === 0
        ? "Getting the voice ready…"
        : // The line being spoken is the one after those done.
          `Speaking line ${Math.min(sound.spoken + 1, sound.total)} of ${sound.total}…`;
    case "mixing":
      return "Mixing the soundtrack…";
    case "ready":
      return voiced ? "The voice and the music are ready." : "The music is ready.";
    case "silent":
      return "This video has no voice and no music.";
    case "failed":
      return `The sound could not be made: ${sound.message}`;
  }
};

/**
 * The preview gate (SPEC, User flow): the video with its sound, as the
 * render will make it. Opening it starts the voice for every line not
 * spoken yet, then the soundtrack's mix; until both are done the video plays
 * silently with estimated timing. Under it every beat by scene, and in the
 * tab beside it the checks, whose count `nameTab` puts on the tab.
 */
export const PreviewPanel = ({
  opened,
  nameTab,
}: {
  opened: OpenedProject;
  /** Names the tab the checks are in. */
  nameTab: (label: string) => void;
}) => {
  const { slug, storyboard } = opened;
  const config = opened.config ?? DEFAULT_CONFIG;
  const [sound, setSound] = useState<PreviewSound>({ state: "idle" });
  const [soundErrors, setSoundErrors] = useState<string | undefined>();
  const [darkShown, setDarkShown] = useState(false);
  /** No line has come for a while: the first time, the voice model is downloading. */
  const [slowStart, setSlowStart] = useState(false);
  const mode = config.theme.mode === "both" ? (darkShown ? "dark" : "light") : config.theme.mode;
  const narration = sound.state === "ready" ? sound.narration : undefined;
  // Opening the gate, and any change to the project's files, asks for the sound: the server
  // answers at once when nothing changed, and speaks only the lines that did.
  const projectFiles = JSON.stringify([
    opened.graph,
    opened.storyboard,
    opened.layout,
    opened.config,
  ]);
  const logo = useSavedLogo(slug, projectFiles);
  const preview = usePreviewFrame({ opened, config, mode, logo, narration });
  const { duration, beats } = preview;
  const playback = usePlayback({ duration, sound: sound.state === "ready", show: preview.seek });
  const { at, seek, audio } = playback;

  const start = useCallback(async () => {
    const started = await startPreviewSound(slug);
    if (started.ok) {
      setSound(started.value);
      setSoundErrors(undefined);
    } else setSoundErrors(formatErrors(started.errors).join("; "));
  }, [slug]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `projectFiles` stands for the files.
  useEffect(() => {
    void start();
  }, [start, projectFiles]);
  const checks = usePreviewChecks(slug, projectFiles);
  const waitingForFirstLine = sound.state === "speaking" && sound.spoken === 0;
  useEffect(() => {
    setSlowStart(false);
    if (!waitingForFirstLine) return;
    const timer = setTimeout(() => setSlowStart(true), SLOW_START_MS);
    return () => clearTimeout(timer);
  }, [waitingForFirstLine]);

  useEffect(
    () =>
      onServerEvents({
        connected: () => void start(),
        event: (event) => {
          if (event.type !== "preview-sound" || event.slug !== slug) return;
          void getPreviewSound(slug).then((now) => now.ok && setSound(now.value));
        },
      }),
    [slug, start],
  );

  const report = checks.checks?.report;
  const warningCount = report?.warnings.length ?? 0;
  const upToDate = checks.checks?.upToDate ?? false;
  useEffect(
    () =>
      nameTab(
        warningCount === 0
          ? "Checks"
          : upToDate
            ? `Checks (${warningCount})`
            : "Checks (out of date)",
      ),
    [nameTab, warningCount, upToDate],
  );

  if (!preview.ready || !storyboard)
    return (
      <>
        <p className="my-4 text-muted">The preview needs the graph, the script and the layout.</p>
        <InEditTab>
          <p className="p-4 text-muted">The checks need them too: there is nothing to check yet.</p>
        </InEditTab>
      </>
    );

  const current = beatAt(beats, at);
  const rows = report ? checkRows(report, storyboard) : undefined;
  /** Goes to where a warning shows. On a narrow screen the video is above the checks. */
  const jump = (place: WarningPlace) => {
    seek(place.at);
    preview.frameProps.ref.current?.scrollIntoView({ block: "nearest" });
  };
  const busy = sound.state === "speaking" || sound.state === "mixing" || sound.state === "idle";

  return (
    <>
      <VideoFrame preview={preview} format={config.output.format} title="The video" />
      {sound.state === "ready" && (
        // biome-ignore lint/a11y/useMediaCaption: the narration is drawn as captions in the video itself.
        <audio ref={audio} src={previewSoundUrl(slug, sound.key)} preload="auto" />
      )}
      <PlayerControls playback={playback} duration={duration} />
      <div className="mt-2 mb-2 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1" role="status">
          <span className={sound.state === "failed" || soundErrors ? "text-error" : "text-muted"}>
            {soundErrors ?? soundLine(sound, config.voice.enabled)}
          </span>
          {sound.state === "speaking" && sound.total > 0 && (
            <progress
              className="h-1.5 w-40"
              value={sound.spoken}
              max={sound.total}
              aria-label="Lines spoken"
            />
          )}
          {sound.state === "failed" && <Pill onClick={() => void start()}>Try again</Pill>}
          {busy && (
            <span className="text-muted">
              Until then the video plays silently, with its timing estimated
              {slowStart
                ? "; the first time, the voice model downloads, which takes a minute or two"
                : ""}
              .
            </span>
          )}
        </div>
        <div className="ml-auto flex items-center gap-4">
          {config.theme.mode === "both" && <ShowDark dark={darkShown} show={setDarkShown} />}
          {current && (
            <a
              className="text-muted underline hover:text-ink"
              href={projectHref(slug, "script", current.id)}
            >
              Change this beat
            </a>
          )}
        </div>
      </div>
      <PreviewBeats
        storyboard={storyboard}
        beats={beats}
        current={current?.id}
        warnings={rows?.countByBeat ?? NO_WARNINGS}
        warningsOutOfDate={!upToDate}
        seek={(id) => {
          const start = beats.find((b) => b.id === id)?.start;
          if (start !== undefined) seek(start);
        }}
      />
      <InEditTab>
        <ChecksTab
          slug={slug}
          checks={checks.checks}
          rows={rows}
          problem={checks.problem}
          run={checks.run}
          jump={jump}
        />
      </InEditTab>
    </>
  );
};
