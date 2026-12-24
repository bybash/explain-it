import { useEffect, useState } from "react";
import { MAKE_LABELS, SOUND_LABELS } from "../guidance/choices.ts";
import type { ChangeDefaults, DefaultsBody } from "../schema/api.ts";
import { SOUNDS, SPEAKER_NAMES } from "../schema/defaults.ts";
import type { ValidationError } from "../schema/errors.ts";
import { MAKES } from "../schema/render.ts";
import { getDefaults, saveDefaults } from "./api.ts";
import { Errors } from "./Errors.tsx";
import { SETTINGS_LABELS } from "./labels.ts";
import { Card, LABEL } from "./ui.tsx";

/** A select's value as one of its choices, or null for "ask". */
const oneOf = <T extends string>(values: readonly T[], value: string): T | null =>
  values.find((v) => v === value) ?? null;

/**
 * What an agent makes without asking (decision 112), in Settings: the page
 * or the video, its sound and voice, and whether it shows the graph and the
 * script first. The sound and the voice are kept in the default look, so
 * `onLook` tells the section below it that the look changed.
 */
export const AgentDefaults = ({ onLook }: { readonly onLook: () => void }) => {
  const [defaults, setDefaults] = useState<DefaultsBody | undefined>();
  const [errors, setErrors] = useState<readonly ValidationError[]>([]);

  useEffect(() => {
    let open = true;
    void getDefaults().then((result) => {
      if (!open) return;
      if (result.ok) setDefaults(result.value);
      else setErrors(result.errors);
    });
    return () => {
      open = false;
    };
  }, []);

  const change = async (next: ChangeDefaults) => {
    const result = await saveDefaults(next);
    if (!result.ok) return setErrors(result.errors);
    setErrors([]);
    setDefaults(result.value);
    if (next.sound !== undefined || next.voice !== undefined) onLook();
  };
  // A voice beside the four is listed only while it is the one kept.
  const voice = defaults?.voice ?? "ask";
  const other = voice === "ask" || oneOf(SPEAKER_NAMES, voice) ? null : voice;

  return (
    <Card
      title={SETTINGS_LABELS.agent}
      about="What your coding agent makes without asking you first. A change here is kept at once."
    >
      {defaults && (
        <div className="mt-5 grid gap-5">
          <label className="grid gap-1.5">
            <span className={LABEL}>What to make</span>
            <select
              className="field"
              value={defaults.make ?? "ask"}
              onChange={(e) => void change({ make: oneOf(MAKES, e.target.value) })}
            >
              <option value="ask">Ask me each time</option>
              {MAKES.map((make) => (
                <option key={make} value={make}>
                  {MAKE_LABELS[make]}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5">
            <span className={LABEL}>Sound</span>
            <select
              className="field"
              value={defaults.sound ?? "ask"}
              onChange={(e) => void change({ sound: oneOf(SOUNDS, e.target.value) })}
            >
              <option value="ask">Ask me each time</option>
              {SOUNDS.map((sound) => (
                <option key={sound} value={sound}>
                  {SOUND_LABELS[sound]}
                </option>
              ))}
            </select>
          </label>
          {defaults.sound && defaults.sound !== "silent" && (
            <label className="grid gap-1.5">
              <span className={LABEL}>Voice</span>
              <select
                className="field"
                value={voice}
                onChange={(e) => void change({ voice: oneOf(SPEAKER_NAMES, e.target.value) })}
              >
                <option value="ask">Ask me each time</option>
                {other && (
                  <option value={other}>
                    {other === "installed" ? "The voice you installed" : other}
                  </option>
                )}
                {SPEAKER_NAMES.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={defaults.review}
              onChange={(e) => void change({ review: e.target.checked })}
            />
            Show me the graph and the script before making it
          </label>
        </div>
      )}
      <Errors errors={errors} />
    </Card>
  );
};
