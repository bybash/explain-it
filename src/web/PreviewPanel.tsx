import { useCallback, useEffect, useState } from "react";
import type { OpenedProject, PreviewSound } from "../schema/api.ts";
import { DEFAULT_CONFIG } from "../schema/config.ts";
import { formatErrors } from "../schema/errors.ts";
import { getPreviewSound, onServerEvents, previewSoundUrl, startPreviewSound } from "./api.ts";
import { ChecksTab } from "./ChecksTab.tsx";
import { ContactSheet } from "./ContactSheet.tsx";
import { checkRows, type WarningPlace } from "./check-rows.ts";
import { PlayerControls } from "./PlayerControls.tsx";
import { PreviewBeats } from "./PreviewBeats.tsx";
import { beatAt } from "./preview-time.ts";
import { projectHref } from "./route.ts";
import { Pill, Tabs } from "./ui.tsx";
import { usePlayback } from "./usePlayback.ts";
import { usePreviewChecks } from "./usePreviewChecks.ts";
import { usePreviewFrame } from "./usePreviewFrame.ts";
import { useSavedLogo } from "./useSavedLogo.ts";

/** The tabs under the player. */
type PanelTab = "beats" | "checks" | "sheet";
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
 * The preview gate's panel (SPEC, User flow): the video with its sound, as
 * the render will make it. Opening it starts the voice for every line not
 * spoken yet, then the soundtrack's mix; until both are done the video plays
 * silently with estimated timing. Below, every beat by scene: the one
 * playing is marked, and a click goes to it.
 */
export const PreviewPanel = ({ opened }: { opened: OpenedProject }) => {
  const { slug, storyboard } = opened;
  const config = opened.config ?? DEFAULT_CONFIG;
  const [sound, setSound] = useState<PreviewSound>({ state: "idle" });
  const [soundErrors, setSoundErrors] = useState<string | undefined>();
  const [darkShown, setDarkShown] = useState(false);
  const [tab, setTab] = useState<PanelTab>("beats");
  const [revealed, setRevealed] = useState<WarningPlace | undefined>();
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

  if (!preview.ready || !storyboard)
    return (
      <p className="my-4 text-muted">The preview needs the graph, the script and the layout.</p>
    );

  const current = beatAt(beats, at);
  const report = checks.checks?.report;
  const rows = report ? checkRows(report, storyboard) : undefined;
  const warningCount = report?.warnings.length ?? 0;
  const upToDate = checks.checks?.upToDate ?? false;
  /** Goes to where a warning shows, in the beat list, with that beat in sight. */
  const jump = (place: WarningPlace) => {
    seek(place.at);
    setTab("beats");
    setRevealed({ ...place });
  };
  const busy = sound.state === "speaking" || sound.state === "mixing" || sound.state === "idle";

  return (
    <div className="mt-3 mb-2 flex flex-col gap-6">
      <section
        className="rounded-box border border-line bg-surface p-4"
        aria-labelledby="preview-player-heading"
      >
        <h3 id="preview-player-heading" className="mb-3 font-bold text-base">
          Player
        </h3>
        <iframe
          {...preview.frameProps}
          title="The video"
          className="aspect-video w-full rounded-box border border-line bg-surface"
        />
        {preview.problem && <p className="mt-2 text-error text-sm">{preview.problem}</p>}
        {sound.state === "ready" && (
          // biome-ignore lint/a11y/useMediaCaption: the narration is drawn as captions in the video itself.
          <audio ref={audio} src={previewSoundUrl(slug, sound.key)} preload="auto" />
        )}
        <PlayerControls playback={playback} duration={duration} />
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm" role="status">
          <span className={sound.state === "failed" ? "text-error" : "text-muted"}>
            {soundErrors ?? soundLine(sound, config.voice.enabled)}
          </span>
          {sound.state === "speaking" && sound.total > 0 && (
            <progress
              className="h-1.5 w-40 accent-accent"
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
          {config.theme.mode === "both" && (
            <label className="ml-auto flex items-center gap-2 text-muted">
              <input
                type="checkbox"
                checked={darkShown}
                onChange={(e) => setDarkShown(e.target.checked)}
              />
              Show the dark video
            </label>
          )}
        </div>
      </section>

      <section
        className="rounded-box border border-line bg-surface p-4"
        aria-label="Beats and checks"
      >
        <Tabs
          label="Beats and checks"
          selected={tab}
          select={setTab}
          tabs={[
            {
              id: "beats",
              label: "Beats",
              content: (
                <PreviewBeats
                  storyboard={storyboard}
                  beats={beats}
                  current={current?.id}
                  warnings={rows?.countByBeat ?? NO_WARNINGS}
                  warningsOutOfDate={!upToDate}
                  revealed={revealed}
                  seek={seek}
                  edit={(beat) => projectHref(slug, "script", beat)}
                />
              ),
            },
            {
              id: "checks",
              label:
                warningCount === 0
                  ? "Checks"
                  : upToDate
                    ? `Checks (${warningCount})`
                    : "Checks (out of date)",
              content: (
                <ChecksTab
                  checks={checks.checks}
                  rows={rows}
                  problem={checks.problem}
                  run={checks.run}
                  jump={jump}
                />
              ),
            },
            {
              id: "sheet",
              label: "Contact sheet",
              content: <ContactSheet slug={slug} checks={checks.checks} />,
            },
          ]}
        />
      </section>
    </div>
  );
};
