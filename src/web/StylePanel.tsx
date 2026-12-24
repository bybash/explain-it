import { useEffect, useRef, useState } from "react";
import { coloursOf } from "../engine/theme/categories.ts";
import type { OpenedProject } from "../schema/api.ts";
import {
  type Config,
  DEFAULT_CONFIG,
  LOGO_MAX_BYTES,
  LOGO_MAX_MB,
  type LogoImages,
  type LogoMode,
  parseConfig,
} from "../schema/config.ts";
import type { ValidationError } from "../schema/errors.ts";
import { getLogo, saveColours, saveDefaultLook, saveStyle } from "./api.ts";
import { EditBody, InEditTab } from "./EditPlace.tsx";
import { Errors } from "./Errors.tsx";
import { StyleSettings } from "./StyleSettings.tsx";
import { StyleStage } from "./StyleStage.tsx";
import { type PendingLogos, previewLogo, styleEdit, withLogoFile } from "./style-form.ts";
import { changedGroups, groupValues } from "./style-groups.ts";
import { Saved } from "./ui.tsx";
import { useUnsaved } from "./unsaved.ts";
import { useColours } from "./useColours.ts";
import { useSamplePlayer } from "./useSamplePlayer.ts";

/** Whether opening the project found config.json broken, so the defaults stand in for it. */
const configBroken = (opened: OpenedProject) =>
  opened.problems.some((p) => p.path === "config.json" || p.path.startsWith("config.json:"));

/**
 * The style gate (SPEC, User flow): the video drawn with the style as it is
 * changed, and in the Edit tab the settings in groups, each closed one
 * saying what it is set to: the look, the colour of each node, edge and area
 * (decision 043), the cards and the logo, and the sound, with samples of the
 * voice and the music. `blocked` says why the gate cannot be approved yet:
 * there are unsaved changes, or config.json is broken and Save writes it again.
 */
export const StylePanel = ({
  opened,
  blocked,
}: {
  opened: OpenedProject;
  blocked: (reason: string | undefined) => void;
}) => {
  const { slug } = opened;
  const [saved, setSaved] = useState(opened.config ?? DEFAULT_CONFIG);
  const [draft, setDraft] = useState(saved);
  const [pending, setPending] = useState<PendingLogos>({});
  const [savedLogo, setSavedLogo] = useState<LogoImages | null>(null);
  const [fileErrors, setFileErrors] = useState<readonly ValidationError[]>([]);
  const [saveErrors, setSaveErrors] = useState<readonly ValidationError[]>([]);
  const [warnings, setWarnings] = useState<readonly string[]>([]);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [keeping, setKeeping] = useState(false);
  const [keptAsDefault, setKeptAsDefault] = useState(false);
  /** The style was saved elsewhere (MCP, another tab) while this form had changes. */
  const [elsewhere, setElsewhere] = useState(false);

  const player = useSamplePlayer();
  const colours = useColours(opened.graph);
  /** The scene whose camera was last set, for the preview to show. */
  const [showing, setShowing] = useState<{ scene: string; asked: number }>();
  const broken = configBroken(opened);
  const edit = styleEdit(saved, draft, pending);
  const styleChanged = Object.keys(edit.config ?? {}).length > 0 || edit.logo !== undefined;
  const changed = styleChanged || colours.changed;
  const unsaved = changed || broken;
  const checked = parseConfig(draft);
  const formErrors = checked.ok ? [] : checked.errors;
  const shown = checked.ok ? checked.value : saved;
  const palette = coloursOf(shown);

  useEffect(() => {
    void getLogo(slug).then((result) => {
      if (result.ok) setSavedLogo(result.value.logo);
    });
  }, [slug]);

  // A style saved elsewhere replaces the form when the form has no changes; while it has some,
  // the user is told, and the new style is taken once those changes are gone.
  const onDisk = JSON.stringify(opened.config);
  const seen = useRef(onDisk);
  useEffect(() => {
    if (onDisk === seen.current) return;
    if (styleChanged) return setElsewhere(true);
    seen.current = onDisk;
    const next = opened.config ?? DEFAULT_CONFIG;
    setSaved(next);
    setDraft(next);
    setElsewhere(false);
  }, [onDisk, styleChanged, opened.config]);

  useEffect(() => {
    blocked(
      broken
        ? "config.json is broken: save the style to write it again."
        : changed
          ? "Save the style before approving it."
          : undefined,
    );
  }, [blocked, broken, changed]);
  useUnsaved(changed, opened, "style");

  // The form as it is once a picked file has been read: it can change meanwhile.
  const latest = useRef(draft);
  latest.current = draft;

  const change = (next: Config) => {
    setDraft(next);
    setJustSaved(false);
  };

  const pickLogo = (mode: LogoMode, file: File | undefined) => {
    if (!file) return;
    if (file.size > LOGO_MAX_BYTES)
      return setFileErrors([
        { path: `logo.${mode}`, message: `${file.name} is larger than ${LOGO_MAX_MB} MB` },
      ]);
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const next = withLogoFile(latest.current, mode, dataUrl);
      if (!next.ok) return setFileErrors(next.errors);
      setFileErrors([]);
      setPending((p) => ({ ...p, [mode]: dataUrl }));
      change(next.value);
    };
    reader.readAsDataURL(file);
  };

  /** Keeps the saved look as the one new projects start from (4.7). */
  const keepAsDefault = async () => {
    setKeeping(true);
    const kept = await saveDefaultLook(slug);
    setKeeping(false);
    if (!kept.ok) return setSaveErrors(kept.errors);
    setSaveErrors([]);
    setKeptAsDefault(true);
  };

  const save = async () => {
    setSaving(true);
    // The style first, as only it has checks of its own to fail: a style refused saves nothing.
    // The colours are picked from the palette, for what the graph has.
    const styled = styleChanged || broken ? await saveStyle(slug, edit) : undefined;
    if (styled && !styled.ok) {
      setSaving(false);
      return setSaveErrors(styled.errors);
    }
    const coloured = colours.changed ? await saveColours(slug, colours.change) : undefined;
    setSaving(false);
    if (coloured && !coloured.ok)
      return setSaveErrors([
        ...(styled ? [{ path: "style", message: "saved; the colours were not" }] : []),
        ...coloured.errors,
      ]);
    if (coloured) colours.saved(coloured.value.graph);
    setSaveErrors([]);
    setJustSaved(true);
    if (!styled) return;
    const result = styled;
    setWarnings(result.value.warnings);
    seen.current = JSON.stringify(result.value.config);
    setSaved(result.value.config);
    setDraft(result.value.config);
    setPending({});
    setElsewhere(false);
    setJustSaved(true);
    const logo = await getLogo(slug);
    if (logo.ok) setSavedLogo(logo.value.logo);
  };

  const scenes = opened.storyboard?.scenes ?? [];
  const groupsChanged = new Set(changedGroups(saved, draft));
  // Another file for the logo keeps its name, so the settings alone do not tell.
  if (edit.logo !== undefined) groupsChanged.add("logo");

  return (
    <>
      <StyleStage
        opened={colours.preview ? { ...opened, graph: colours.preview } : opened}
        config={shown}
        logo={previewLogo(draft, savedLogo, pending)}
        showing={showing}
      />
      <InEditTab>
        <form
          aria-label="Style"
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <EditBody
            footer={
              <>
                <Errors className="w-full" errors={[...formErrors, ...saveErrors]} />
                {warnings.length > 0 && (
                  <ul className="w-full list-disc pl-5 text-muted text-sm">
                    {warnings.map((warning) => (
                      <li key={warning}>{warning}</li>
                    ))}
                  </ul>
                )}
                {colours.lost.length > 0 && (
                  <p className="w-full text-muted text-sm">
                    Some colours were changed elsewhere, so your picks for them were dropped.
                  </p>
                )}
                {elsewhere && changed && (
                  <p className="w-full text-muted text-sm">
                    The style was changed elsewhere; saving replaces it.
                  </p>
                )}
                {keptAsDefault && !unsaved && (
                  <p className="w-full text-muted text-sm" role="status">
                    New projects start from this look.
                  </p>
                )}
                <button
                  className="btn"
                  type="submit"
                  disabled={!unsaved || formErrors.length > 0 || saving}
                >
                  Save the style
                </button>
                {justSaved && !unsaved && <Saved />}
                <button
                  className="ml-auto text-muted text-sm underline hover:text-ink disabled:no-underline disabled:opacity-50"
                  type="button"
                  disabled={unsaved || keeping}
                  title={unsaved ? "Save the style first." : undefined}
                  onClick={() => void keepAsDefault()}
                >
                  Use this look for new projects
                </button>
              </>
            }
          >
            {broken && (
              <p className="mb-4 text-error">
                config.json is broken, so the form shows the defaults. Saving writes it again.
              </p>
            )}
            <StyleSettings
              slug={slug}
              player={player}
              name={opened.project.name}
              scenes={scenes}
              draft={draft}
              change={change}
              values={groupValues(draft, scenes)}
              changed={groupsChanged}
              logo={{ errors: fileErrors, pick: pickLogo, forget: () => setPending({}) }}
              framing={(scene) => setShowing((s) => ({ scene, asked: (s?.asked ?? 0) + 1 }))}
              colours={
                colours.graph && palette
                  ? {
                      graph: colours.graph,
                      colours: palette,
                      mode: shown.theme.mode,
                      draft: colours.draft,
                      pick: (part, ids, to) => {
                        colours.pick(part, ids, to);
                        setJustSaved(false);
                      },
                    }
                  : undefined
              }
            />
          </EditBody>
        </form>
      </InEditTab>
    </>
  );
};
