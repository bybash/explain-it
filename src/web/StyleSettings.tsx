import type { ComponentProps } from "react";
import type { Config, LogoMode } from "../schema/config.ts";
import type { ValidationError } from "../schema/errors.ts";
import type { Storyboard } from "../schema/storyboard.ts";
import { CameraSettings } from "./CameraSettings.tsx";
import { ColourFields } from "./ColourFields.tsx";
import { LinkSettings, MarkSettings, OutputSettings, ThemeSettings } from "./look-fields.tsx";
import { StyleGroups } from "./SettingsGroup.tsx";
import { CaptionsSettings, MusicSettings, PacingSettings, VoiceSettings } from "./sound-fields.tsx";
import { CardFields, LogoFields, withField } from "./style-fields.tsx";
import type { StyleGroup } from "./style-groups.ts";
import type { SamplePlayer } from "./useSamplePlayer.ts";

/**
 * The style's settings in groups, the ones changed most first. Only the
 * theme is open to start with: a closed group says what it is set to, so the
 * whole style is read at a glance.
 */
export const StyleSettings = ({
  slug,
  name,
  scenes,
  draft,
  change,
  values,
  changed,
  logo,
  framing,
  colours,
  player,
}: {
  slug: string;
  /** The project's name, which the title card starts from. */
  name: string;
  /** The script's scenes, each with a camera of its own; none before there is a script. */
  scenes: Storyboard["scenes"];
  draft: Config;
  change: (next: Config) => void;
  values: Readonly<Record<StyleGroup, string>>;
  changed: ReadonlySet<StyleGroup>;
  logo: {
    readonly errors: readonly ValidationError[];
    readonly pick: (mode: LogoMode, file: File | undefined) => void;
    /** Forgets the logo files picked and not saved yet. */
    readonly forget: () => void;
  };
  /** The scene whose camera is being set, for the video to show. */
  framing: (scene: string) => void;
  colours: ComponentProps<typeof ColourFields> | undefined;
  player: SamplePlayer;
}) => {
  const form = { draft, change };
  return (
    <StyleGroups value={{ values, changed }}>
      <GroupTitle>The look</GroupTitle>
      <ThemeSettings {...form} />
      <OutputSettings {...form} />
      {scenes.length > 0 && (
        <CameraSettings
          scenes={scenes}
          cameras={draft.camera ?? {}}
          editing={framing}
          change={(cameras) =>
            change(
              withField(draft, "camera", Object.keys(cameras).length === 0 ? undefined : cameras),
            )
          }
        />
      )}
      <GroupTitle>Cards and logo</GroupTitle>
      <CardFields
        cards={draft.cards ?? {}}
        name={name}
        change={(cards) => {
          // A card that is left out is no key at all, so it compares equal to one never set.
          const kept = Object.fromEntries(Object.entries(cards).filter(([, c]) => c));
          change(withField(draft, "cards", Object.keys(kept).length === 0 ? undefined : kept));
        }}
      />
      <LogoFields
        logo={draft.logo}
        errors={logo.errors}
        pick={logo.pick}
        place={(placed) => change({ ...draft, logo: placed })}
        remove={() => {
          logo.forget();
          change(withField(draft, "logo", undefined));
        }}
      />
      <GroupTitle>Sound</GroupTitle>
      <VoiceSettings slug={slug} player={player} {...form} />
      <MusicSettings player={player} {...form} />
      <CaptionsSettings {...form} />
      <PacingSettings {...form} />
      {colours && (
        <>
          <GroupTitle>Colours in the diagram</GroupTitle>
          <ColourFields {...colours} />
        </>
      )}
      <GroupTitle>Where it is shown</GroupTitle>
      <MarkSettings {...form} />
      <LinkSettings {...form} />
    </StyleGroups>
  );
};

/** Over the groups that belong together. */
const GroupTitle = ({ children }: { children: string }) => (
  <h3 className="mt-6 mb-2 font-semibold text-lg first:mt-0">{children}</h3>
);
