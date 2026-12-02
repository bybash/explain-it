import type { InstalledVoiceModel, VoiceModel } from "../schema/voice-model.ts";
import { loadEma } from "./ema.ts";
import { kokoroProvider } from "./kokoro.ts";
import { loadSupertonic } from "./supertonic.ts";
import type { LoadedVoiceModel, TtsProvider } from "./tts.ts";
import { chooseVoice, readVoiceModel, voiceModelDir, voicesDir } from "./voice-models.ts";

/**
 * The app's voice: Kokoro, or the installed voice model a project names
 * (decision 062). Models load with their first line and stay loaded until
 * `close`; one that is not installed fails its line with what to run.
 */
export const voiceProvider = ({ cacheDir }: { readonly cacheDir: string }): TtsProvider => {
  const kokoro = kokoroProvider({ cacheDir });
  const loaded = new Map<
    string,
    Promise<{ readonly installed: InstalledVoiceModel; readonly model: LoadedVoiceModel }>
  >();

  const load = (model: VoiceModel) => {
    const key = `${model.repo}@${model.revision}`;
    const known = loaded.get(key);
    if (known) return known;
    const loading = (async () => {
      const installed = await readVoiceModel(cacheDir, model);
      if (!installed)
        throw new Error(
          `the voice model ${key} is not installed in ${voicesDir(cacheDir)}; run \`explain-it voice add ${key}\``,
        );
      const dir = voiceModelDir(cacheDir, installed);
      const ready =
        installed.family === "ema"
          ? await loadEma(dir)
          : await loadSupertonic(voicesDir(cacheDir), dir, installed);
      return { installed, model: ready };
    })();
    // A load that fails is tried again on the next line.
    loading.catch(() => loaded.delete(key));
    loaded.set(key, loading);
    return loading;
  };

  return {
    id: kokoro.id,
    generate: async (text, options) => {
      if (!options.model) return kokoro.generate(text, options);
      const { installed, model } = await load(options.model);
      const chosen = chooseVoice(installed, options.model);
      if (!chosen.ok)
        throw new Error(chosen.errors.map((e) => `voice.${e.path}: ${e.message}`).join("; "));
      return model.speak(text, { speed: options.speed, ...chosen.value });
    },
    close: async () => {
      const models = [...loaded.values()];
      loaded.clear();
      await kokoro.close?.();
      for (const model of models) await (await model.catch(() => undefined))?.model.dispose();
    },
  };
};
