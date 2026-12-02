# 062: Voice models from Hugging Face

## Context

Captions can be in any language, but the narration was English only:
Kokoro's voices are English, and kokoro-js's `phonemizer` has English
alone, so a Turkish voice file would not be enough. A Turkish video had to
turn its voice off. SPEC listed other languages as a v1 non-goal and
ROADMAP had "More voices and languages" under Later.

Open voices for other languages differ in how they turn text into sound,
so no one adapter runs every text-to-speech model on Hugging Face. Two
families run on what explAIn-it already installs:

- **Supertonic** (31 languages in Supertonic 3, ten voices), which
  transformers.js 3.8 runs as `SupertonicForConditionalGeneration`.
- **EMA Lightning** (Turkish, 8.6M parameters, Apache-2.0), as an ONNX
  export: three graphs that onnxruntime-node runs, with the bookkeeping
  between them in TypeScript, and normalizer-tr as WebAssembly to read
  numbers aloud. With Turkish narration it sounded the most natural of the
  open voices tried, and it speaks faster than they do at speed 1.

Both were tried on the DeFi script of a test project before this was
written: the lines spoke offline, in a few seconds each on a laptop's CPU.

## Decision

- **A project may name a voice model**: `config.voice.model` is
  `{ repo, revision, voice?, language? }`, a model id on Hugging Face pinned
  to a commit. It speaks instead of the Kokoro voice in `id`, and the
  `speed` applies to it. Without it nothing changes: Kokoro stays the
  default, and Kokoro lines keep their cache keys.
- **Installing is its own step**, done by the user: `explain-it voice add
  <owner/name>[@revision]` resolves the revision to its commit, downloads
  only the files its family needs (no code, no PyTorch weights) into
  `cache/voices/<owner>/<name>/<commit>/`, checks them, and writes
  `explain-it-voice.json` last. A model of another family is refused before
  anything is downloaded; private and gated models are refused. One model
  may take at most 2 GB. `explain-it voice list` names what is installed.
- **Speaking never downloads.** Supertonic loads with
  `local_files_only`, EMA from its folder. A project, the MCP tools or the
  assistant can name a model but not fetch one: a model that is not
  installed fails its line with the command to run, as a voice that fails
  does today. There is no install tool over MCP.
- **The voice and language** a project names must be the model's; one it
  does not name is the model's only one, or an error that lists them.
- **A voice model's lines are keyed** by `voice-model-1`, the model (id,
  commit, voice, language), the speed and the text. Bump `voice-model-1`
  when explAIn-it changes how a model speaks.
- **EMA speaks with one fixed seed,** so a line is the same each time it
  is made. Supertonic draws its own noise in transformers.js, so a line
  made again (after the cache is cleared) can sound slightly different;
  the cached line is what the video uses.
- **normalizer.wasm runs with no imports.** A module that asks for any is
  refused, so it can reach nothing outside its own memory.
- **onnxruntime-node is listed as a direct dependency**, at the version
  transformers.js already installs (1.21.0): EMA calls it, and nothing new
  is installed.
- **The style gate shows the model** a project names, set in config.json;
  its sample speaks in it. Installing and choosing models in the web app
  is left for later.

## Alternatives

- **Any model, downloaded when a project names it.** One line of config
  would then make the app download and run native model files that an
  LLM chose. Installing is kept a separate, explicit step.
- **The Python ema-lightning package.** It needs PyTorch and Python, which
  the project leaves out; its text normalizer has no wheel for Linux on Arm.
- **Piper and Meta's MMS for Turkish.** Both trained on data licensed for
  non-commercial use only, and Piper needs eSpeak phonemes.
- **A Kokoro fine-tune such as Canora Turkish.** Its text-to-phoneme step
  is Python calling the `espeak-ng` program.
- **VITS (MMS) through transformers.js.** It ignores the speed and its
  lines' lengths change from one take to the next, so the video's timing
  would change when the cache is cleared. Left for a later decision.
- **Bundling a multilingual model.** A larger download for everyone, and
  its licence would become the project's concern.
