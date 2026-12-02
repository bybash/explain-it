import { installVoiceModel, listVoiceModels } from "../audio/voice-models.ts";
import { formatErrors } from "../schema/errors.ts";
import type { InstalledVoiceModel } from "../schema/voice-model.ts";

export const VOICE_USAGE = `  explain-it voice add  <owner/name>[@revision]   install a voice model from Hugging Face
  explain-it voice list                            the installed voice models`;

const FAMILY_NAMES = { supertonic: "Supertonic", ema: "EMA Lightning" } as const;

/** One installed model, as a line of `voice list`. */
const describe = (m: InstalledVoiceModel): string =>
  [
    `${m.repo}@${m.revision}`,
    FAMILY_NAMES[m.family],
    m.voices.length > 0 ? `voices ${m.voices.join(", ")}` : "one voice",
    m.languages.length > 0 ? `languages ${m.languages.join(", ")}` : "",
    m.license ? `licence ${m.license}` : "licence not stated",
  ]
    .filter(Boolean)
    .join(" · ");

/** What to put in a project's config.json to speak with it. */
const configSnippet = (m: InstalledVoiceModel): string =>
  JSON.stringify(
    {
      voice: {
        model: {
          repo: m.repo,
          revision: m.revision,
          ...(m.voices.length > 1 ? { voice: m.voices[0] } : {}),
          ...(m.languages.length > 1 ? { language: m.languages[0] } : {}),
        },
      },
    },
    null,
    2,
  );

/**
 * `explain-it voice`: installs and lists voice models (decision 062).
 * Returns the exit code: 0, 1 when an install fails, 2 for bad usage.
 */
export const voiceCommand = async (
  argv: readonly string[],
  {
    cacheDir,
    log,
    error,
  }: { cacheDir: string; log: (line: string) => void; error: (line: string) => void },
): Promise<number> => {
  const [sub, spec, ...extra] = argv;
  if (sub === "list" && spec === undefined) {
    const models = await listVoiceModels(cacheDir);
    if (models.length === 0) log("No voice models are installed.");
    for (const m of models) log(describe(m));
    return 0;
  }
  if (sub !== "add" || spec === undefined || extra.length > 0) {
    error(`usage:\n${VOICE_USAGE}`);
    return 2;
  }
  const installed = await installVoiceModel({
    cacheDir,
    spec,
    onPlan: ({ family, files, revision, bytes }) =>
      log(
        `Downloading ${FAMILY_NAMES[family]} model ${spec.split("@")[0]}@${revision}: ${files.length} files, ${(bytes / 1024 ** 2).toFixed(0)} MB`,
      ),
    onFile: (file) => log(`  ${file}`),
  });
  if (!installed.ok) {
    for (const line of formatErrors(installed.errors)) error(line);
    return 1;
  }
  const m = installed.value;
  log(`Installed: ${describe(m)}`);
  log("Check its licence on its model card before you publish what it says.");
  log("To speak with it, add this to a project's config.json (or send it to set_style):");
  log(configSnippet(m));
  return 0;
};
