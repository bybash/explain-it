import { FONTS } from "../engine/theme/fonts.ts";
import { PALETTES } from "../engine/theme/palettes.ts";
import { ANGLES, type Config, MADE_WITH, THEME_MODES } from "../schema/config.ts";
import { FOLLOWS, FORMATS, type Format, follows, RESOLUTIONS } from "../schema/stage.ts";
import { ANGLE_LABELS, capitalised, FORMAT_LABELS, THEME_MODE_LABELS } from "./labels.ts";
import { SettingsGroup } from "./SettingsGroup.tsx";
import { INPUT_CLASS, LABEL_CLASS, Text, withField } from "./style-fields.tsx";

/** The draft and how to change it. */
type StyleForm = { readonly draft: Config; readonly change: (next: Config) => void };

/** The palette, light or dark, the angle it is seen from (decision 047) and the font. */
export const ThemeSettings = ({ draft, change }: StyleForm) => (
  <SettingsGroup group="theme" title="Theme" open>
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
  </SettingsGroup>
);

/** The video's shape and size, and whether the camera follows the beats (decision 087). */
export const OutputSettings = ({ draft, change }: StyleForm) => (
  <SettingsGroup group="output" title="Output">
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
  </SettingsGroup>
);

/** The "Made with" line. */
export const MarkSettings = ({ draft, change }: StyleForm) => (
  <SettingsGroup group="mark" title={`${MADE_WITH.words} explain-it`}>
    <label className="mt-3 flex items-center gap-2">
      <input
        type="checkbox"
        checked={draft.mark}
        onChange={(e) => change({ ...draft, mark: e.target.checked })}
      />
      Show the mark
    </label>
    <p className="mt-1 text-sm text-muted">
      The explain-it logo, in a small line on the video's closing card and in a link in the corner
      of the interactive page. The animated pictures for GitHub always have it, in a strip under the
      clip.
    </p>
  </SettingsGroup>
);

/** The interactive page's address, for the pictures on GitHub to open. */
export const LinkSettings = ({ draft, change }: StyleForm) => (
  <SettingsGroup group="link" title="Link from GitHub">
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
  </SettingsGroup>
);
