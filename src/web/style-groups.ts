import type { Config } from "../schema/config.ts";
import { asObject, mergePatchBetween } from "../schema/merge-patch.ts";
import { capitalised, counted, LOGO_SHOW_LABELS } from "./labels.ts";
import { voiceGroups } from "./voices.ts";

/** The settings each group of the style form holds. */
const SETTINGS = {
  theme: (c: Config) => ({ theme: c.theme, angle: c.angle, font: c.font }),
  output: (c: Config) => ({ output: c.output, follow: c.follow }),
  camera: (c: Config) => ({ camera: c.camera }),
  title: (c: Config) => ({ title: c.cards?.title }),
  end: (c: Config) => ({ end: c.cards?.end }),
  logo: (c: Config) => ({ logo: c.logo }),
  voice: (c: Config) => ({ voice: c.voice }),
  pacing: (c: Config) => ({ pacing: c.pacing }),
  captions: (c: Config) => ({ captions: c.captions }),
  music: (c: Config) => ({ music: c.music }),
  mark: (c: Config) => ({ mark: c.mark }),
  link: (c: Config) => ({ link: c.explainerUrl }),
} as const;

export type StyleGroup = keyof typeof SETTINGS;
const GROUPS = Object.keys(SETTINGS) as StyleGroup[];

/** Whether a patch changes nothing: the same settings in another order leave empty objects in it. */
const isEmpty = (patch: unknown): boolean => {
  const object = asObject(patch);
  return object !== undefined && Object.values(object).every(isEmpty);
};

/** The groups whose settings differ from those saved, to mark them. */
export const changedGroups = (saved: Config, draft: Config): ReadonlySet<StyleGroup> =>
  new Set(
    GROUPS.filter(
      (group) => !isEmpty(mergePatchBetween(SETTINGS[group](saved), SETTINGS[group](draft))),
    ),
  );

const voiceValue = ({ voice }: Config): string => {
  if (!voice.enabled) return "Off";
  const name = voice.model
    ? voice.model.repo
    : voiceGroups()
        .flatMap((group) => group.voices)
        .find((v) => v.id === voice.id)?.name;
  return `${name ?? voice.id}, ${voice.speed.toFixed(2)}×`;
};

const captionsValue = ({ captions }: Config): string => {
  const shown = [captions.narration && "narration", captions.step && "steps"].filter(Boolean);
  return shown.length === 0 ? "Off" : capitalised(shown.join(" and "));
};

/** What each group is set to, in a few words: read beside its name while it is closed. */
export const groupValues = (
  config: Config,
  /** The script's scenes: a camera for one it has no more is not counted. */
  scenes: readonly { readonly id: string }[],
): Readonly<Record<StyleGroup, string>> => {
  const { theme, output, cards, logo, music, camera } = config;
  const cameras = scenes.filter(({ id }) => camera?.[id]).length;
  return {
    theme: `${typeof theme.palette === "string" ? capitalised(theme.palette) : "Custom"}, ${
      theme.mode === "both" ? "light and dark" : theme.mode
    }`,
    output: `${capitalised(output.format)}, ${output.resolution}`,
    camera: cameras === 0 ? "Fitted" : `${counted(cameras, "scene")} set`,
    title: cards?.title ? cards.title.title || "No title" : "Off",
    end: cards?.end ? cards.end.headline || "No headline" : "Off",
    logo: logo ? LOGO_SHOW_LABELS[logo.show] : "None",
    voice: voiceValue(config),
    pacing: capitalised(config.pacing),
    captions: captionsValue(config),
    music: music.enabled ? capitalised(music.mood) : "Off",
    mark: config.mark ? "Shown" : "Hidden",
    link: config.explainerUrl ?? "None",
  };
};
