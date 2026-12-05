# 067: Voice models from Hugging Face

## Context

Captions can be in any language, but the narration was English only:
Kokoro's voices are English, and kokoro-js's `phonemizer` has English
alone, so a Turkish voice file would not be enough. A Turkish video had to
turn its voice off. SPEC listed other languages as a v1 non-goal and
ROADMAP had "More voices and languages" under Later.

Open voices for other languages differ in how they turn text into sound,
so no one adapter runs every text-to-speech model on Hugging Face. One
family runs on what explAIn-it already installs: **Supertonic**, which
transformers.js 3.8 runs as `SupertonicForConditionalGeneration`.
Supertonic 3 speaks 31 languages in ten voices. It was tried on the DeFi
script of a Turkish test project before this was written: the lines spoke
offline, in a few seconds each on a laptop's CPU.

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
  `explain-it-voice.json` last. Before anything is downloaded, it refuses
  a model of no family, a private or gated one, a file whose name could
  leave the model's folder, a file the Hub lists without a size or a hash,
  and a model of more than `MAX_VOICE_MODEL_BYTES` (2 GB). While a file
  downloads its bytes are counted and hashed: more bytes than listed stop
  it, and its size and hash (the LFS SHA-256, or the git blob id for a
  small file) must match, or nothing is installed. A folder left with a
  broken record is installed again over. `explain-it voice list` names
  what is installed.
- **Nothing downloaded runs as code.** The Supertonic family takes ONNX
  graphs, which onnxruntime runs as data, JSON and voice styles, never a
  script.
- **Speaking never downloads.** Supertonic loads with
  `local_files_only`. A project, the MCP tools or the assistant can name a
  model but not fetch one: a model that is not installed fails its line
  with the command to run, as a voice that fails does today. There is no
  install tool over MCP.
- **Licences are the user's to keep.** A model comes under its own
  licence; Supertonic 3's weights are under OpenRAIL-M, which allows
  commercial use but forbids some uses. `voice add` does not judge a
  licence: it prints the one the model card names, or says it names none,
  before it downloads, and `voice list` shows it again. A model with a
  restrictive licence or none is installed all the same.
- **The voice and language** a project names must be the model's; one it
  does not name is the model's only one, or an error that lists them.
- **A voice model's lines are keyed** by `voice-model-1`, the model (id,
  commit, voice, language), the speed and the text. Bump `voice-model-1`
  when explAIn-it changes how a model speaks. Supertonic draws its own
  noise in transformers.js, so a line made again (after the cache is
  cleared) can sound slightly different; the cached line is what the video
  uses.
- **A family is one table entry** (`VoiceFamily` in `src/audio/tts.ts`,
  listed in `voice-families.ts`): which files to pick, how to check them,
  how to load the model. The rest of the code does not branch on it.
- **The style gate shows the model** a project names, set in config.json
  or over MCP; its sample speaks in it. Installing and choosing models in
  the web app is left for later.

## Alternatives

- **Any model, downloaded when a project names it.** One line of config
  would then make the app download and run model files that an LLM chose.
  Installing is kept a separate, explicit step.
- **EMA Lightning** (Turkish, Apache-2.0), as its ONNX export. It sounded
  the most natural of the open Turkish voices tried, but it brings a
  TypeScript port of its text handling, a WebAssembly number normalizer
  that runs downloaded code, and onnxruntime-node as a direct dependency.
  Proposed as its own slice after this one.
- **Piper and Meta's MMS for Turkish.** Both trained on data licensed for
  non-commercial use only, and Piper needs eSpeak phonemes.
- **A Kokoro fine-tune such as Canora Turkish.** Its text-to-phoneme step
  is Python calling the `espeak-ng` program.
- **VITS (MMS) through transformers.js.** It ignores the speed and its
  lines' lengths change from one take to the next, so the video's timing
  would change when the cache is cleared. Left for a later decision.
- **Bundling a multilingual model.** A larger download for everyone, and
  its licence would become the project's concern.
