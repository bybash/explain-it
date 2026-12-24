import { FONTS } from "../engine/theme/fonts.ts";
import { PALETTES } from "../engine/theme/palettes.ts";
import { ANGLES, type Config, type LogoMode, MADE_WITH, THEME_MODES } from "../schema/config.ts";
import type { ValidationError } from "../schema/errors.ts";
import { FOLLOWS, FORMATS, type Format, follows, RESOLUTIONS } from "../schema/stage.ts";
import type { Storyboard } from "../schema/storyboard.ts";
import { CameraCard } from "./CameraCard.tsx";
import { ANGLE_LABELS, capitalised, FORMAT_LABELS, THEME_MODE_LABELS } from "./labels.ts";
import {
  CardFields,
  INPUT_CLASS,
  LABEL_CLASS,
  LogoFields,
  Section,
  Text,
  withField,
} from "./style-fields.tsx";

/** The cards in a tab: two to a row when the panel is wide enough. */
export const CARDS_CLASS = "grid grid-cols-[1fr] items-start gap-4 @2xl:grid-cols-2";

/**
 * The style gate's Look tab (SPEC, User flow): palette and mode, font, the
 * title and end cards, the logo, the interactive page's address, and the
 * output, with the camera that follows the beats (decision 087).
 */
export const LookTab = ({
  draft,
  change,
  name,
  fileErrors,
  pickLogo,
  removeLogo,
  scenes,
  framing,
}: {
  draft: Config;
  change: (next: Config) => void;
  /** The project's name, which the title card falls back to. */
  name: string;
  fileErrors: readonly ValidationError[];
  pickLogo: (mode: LogoMode, file: File | undefined) => void;
  /** Forgets the logo files picked and not saved yet. */
  removeLogo: () => void;
  /** The script's scenes, each with a camera of its own; none before there is a script. */
  scenes: Storyboard["scenes"];
  /** The scene whose camera is being set, for the preview to show. */
  framing: (scene: string) => void;
}) => (
  <div className={CARDS_CLASS}>
    <Section title="Theme">
      <label className={LABEL_CLASS} htmlFor="style-palette">
        Palette
      </label>
      <select
        id="style-palette"
        className={INPUT_CLASS}
        value={typeof draft.theme.palette === "string" ? draft.theme.palette : "custom"}
        onChange={(e) => change({ ...draft, theme: { ...draft.theme, palette: e.target.value } })}
      >
        {Object.keys(PALETTES).map((name) => (
          <option key={name} value={name}>
            {capitalised(name)}
          </option>
        ))}
        {typeof draft.theme.palette !== "string" && (
          <option value="custom" disabled>
            Custom (set over MCP)
          </option>
        )}
      </select>
      <span className={LABEL_CLASS}>Mode</span>
      <div className="mt-1.5 flex flex-wrap gap-4" role="radiogroup" aria-label="Mode">
        {THEME_MODES.map((mode) => (
          <label key={mode} className="flex items-center gap-2">
            <input
              type="radio"
              name="style-mode"
              checked={draft.theme.mode === mode}
              onChange={() => change({ ...draft, theme: { ...draft.theme, mode } })}
            />
            {THEME_MODE_LABELS[mode]}
          </label>
        ))}
      </div>
      <label className={LABEL_CLASS} htmlFor="style-angle">
        Angle
      </label>
      <select
        id="style-angle"
        className={INPUT_CLASS}
        value={draft.angle}
        onChange={(e) =>
          change({ ...draft, angle: ANGLES.find((a) => a === e.target.value) ?? draft.angle })
        }
      >
        {ANGLES.map((angle) => (
          <option key={angle} value={angle}>
            {ANGLE_LABELS[angle]}
          </option>
        ))}
      </select>
    </Section>

    <Section title="Text">
      <label className={LABEL_CLASS} htmlFor="style-font">
        Font
      </label>
      <select
        id="style-font"
        className={INPUT_CLASS}
        value={draft.font}
        onChange={(e) => change({ ...draft, font: e.target.value })}
      >
        {FONTS.map((font) => (
          <option key={font.id} value={font.id}>
            {font.family}
          </option>
        ))}
      </select>
    </Section>

    <CardFields
      cards={draft.cards ?? {}}
      name={name}
      change={(cards) => {
        const { cards: _cards, ...rest } = draft;
        // A card that is left out is no key at all, so it compares equal to one never set.
        const kept = Object.fromEntries(Object.entries(cards).filter(([, c]) => c));
        change(Object.keys(kept).length === 0 ? rest : { ...rest, cards: kept });
      }}
    />

    <LogoFields
      logo={draft.logo}
      errors={fileErrors}
      pick={pickLogo}
      place={(logo) => change({ ...draft, logo })}
      remove={() => {
        const { logo: _logo, ...rest } = draft;
        removeLogo();
        change(rest);
      }}
    />

    <Section title={`${MADE_WITH.words} explAIn-it`}>
      <label className="mt-3 flex items-center gap-2">
        <input
          type="checkbox"
          checked={draft.mark}
          onChange={(e) => change({ ...draft, mark: e.target.checked })}
        />
        Show the mark
      </label>
      <p className="mt-1 text-sm text-muted">
        The explAIn-it logo, in a small line on the video's closing card and in a link in the corner
        of the interactive page. The animated pictures for GitHub always have it, in a strip under
        the clip.
      </p>
    </Section>

    <Section title="Link from GitHub">
      <Text
        id="style-page-url"
        label="Address of the interactive page"
        value={draft.explainerUrl}
        onChange={(explainerUrl) => change(withField(draft, "explainerUrl", explainerUrl))}
      />
      <p className="mt-1 text-sm text-muted">
        Where you put explainer.html on the web, starting with https://. The animated pictures for
        GitHub then open it when clicked, and get a button that says so. They take the address when
        the video is rendered.
      </p>
    </Section>

    {scenes.length > 0 && (
      <CameraCard
        scenes={scenes}
        cameras={draft.camera ?? {}}
        editing={framing}
        change={(cameras) => {
          const { camera: _camera, ...rest } = draft;
          change(Object.keys(cameras).length === 0 ? rest : { ...rest, camera: cameras });
        }}
      />
    )}

    <Section title="Output">
      <label className={LABEL_CLASS} htmlFor="style-format">
        Format
      </label>
      <select
        id="style-format"
        className={INPUT_CLASS}
        value={draft.output.format}
        onChange={(e) =>
          change({
            ...draft,
            output: {
              ...draft.output,
              format: FORMATS.find((f) => f === e.target.value) ?? draft.output.format,
            },
          })
        }
      >
        {FORMATS.map((format: Format) => (
          <option key={format} value={format}>
            {FORMAT_LABELS[format]}
          </option>
        ))}
      </select>
      <label className="mt-3 flex items-center gap-2">
        <input
          type="checkbox"
          checked={follows(draft.output.format, draft.follow)}
          disabled={FOLLOWS[draft.output.format]}
          // Off is saved as `false`, as the look's question saves it, so it counts as answered.
          onChange={(e) => change({ ...draft, follow: e.target.checked })}
        />
        Zoom in on each step
      </label>
      <p className="mt-1 text-sm text-muted">
        {FOLLOWS[draft.output.format]
          ? "A vertical video always does, so a scene reads on a phone."
          : "The camera moves to what each step is about; off, each scene is shown whole."}
      </p>
      <label className={LABEL_CLASS} htmlFor="style-resolution">
        Resolution
      </label>
      <select
        id="style-resolution"
        className={INPUT_CLASS}
        value={draft.output.resolution}
        onChange={(e) =>
          change({
            ...draft,
            output: {
              ...draft.output,
              resolution: RESOLUTIONS.find((r) => r === e.target.value) ?? draft.output.resolution,
            },
          })
        }
      >
        {RESOLUTIONS.map((resolution) => (
          <option key={resolution} value={resolution}>
            {resolution}
          </option>
        ))}
      </select>
    </Section>
  </div>
);
