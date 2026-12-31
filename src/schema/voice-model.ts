import { z } from "zod";

/** A model id on Hugging Face, `owner/name`; neither part starts with a dot, so neither is `..`. */
const REPO_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,95}\/[A-Za-z0-9][A-Za-z0-9_.-]{0,95}$/;
/** A commit, as the Hub names one: what a model is pinned to. */
const REVISION_PATTERN = /^[0-9a-f]{40}$/;
/** A voice's name in a model, such as F1, the name of its file in `voices/`. */
const VOICE_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/;
/** A language code as model cards give it, such as tr. */
const LANGUAGE_PATTERN = /^[a-z]{2,3}$/;
/** What `openexplain voice add` takes after the `@`: a branch, tag or commit. */
const REVISION_NAME_PATTERN = /^[A-Za-z0-9_.-]{1,100}$/;

/** The most one voice model may download (decision 073). */
export const MAX_VOICE_MODEL_BYTES = 2 * 1024 ** 3;
/** The most of a model card's licence name that is kept. */
export const MAX_LICENSE_LENGTH = 200;
/** A voice of a model with a file per voice, such as `voices/F1.bin`: the name is the match. */
export const VOICE_FILE_PATTERN = /^voices\/([A-Za-z0-9][A-Za-z0-9_-]{0,39})\.bin$/;

export const VoiceModelRepoSchema = z
  .string()
  .regex(REPO_PATTERN, { error: "must be a Hugging Face model id such as owner/name" });
export const VoiceModelRevisionSchema = z
  .string()
  .regex(REVISION_PATTERN, { error: "must be a commit: 40 hexadecimal characters" });
export const VoiceNameSchema = z
  .string()
  .regex(VOICE_NAME_PATTERN, { error: "must be a voice name such as F1" });
/** The revision `openexplain voice add` is given, resolved to a commit by the Hub. */
export const RevisionNameSchema = z
  .string()
  .regex(REVISION_NAME_PATTERN, { error: "must be a branch, tag or commit" });
export const LanguageSchema = z
  .string()
  .regex(LANGUAGE_PATTERN, { error: "must be a language code such as tr" });

/** The model families explAIn-it can speak with (decision 073). */
export const VOICE_MODEL_FAMILIES = ["supertonic"] as const;
export type VoiceModelFamily = (typeof VOICE_MODEL_FAMILIES)[number];

/** A project's voice model: which one, at which commit, and which of its voices and languages. */
export const VoiceModelSchema = z
  .strictObject({
    repo: VoiceModelRepoSchema.describe("The model's id on Hugging Face, such as owner/name."),
    revision: VoiceModelRevisionSchema.describe(
      "The commit it was installed at, as `explain-it voice add` prints it.",
    ),
    voice: VoiceNameSchema.optional().describe("One of its voices, when it has more than one."),
    language: LanguageSchema.optional().describe(
      "The language to speak, when it speaks more than one.",
    ),
  })
  .describe(
    "A voice model from Hugging Face, installed with `explain-it voice add`. It speaks instead of the Kokoro voice in `id`.",
  );
export type VoiceModel = z.output<typeof VoiceModelSchema>;

/** A file of an installed model, relative to its folder: no `..`, no leading slash. */
export const ModelFileSchema = z
  .string()
  .regex(/^(?!.*(?:^|\/)\.\.?(?:\/|$))[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*$/, {
    error: "must be a relative path inside the model",
  });

/**
 * What `openexplain voice add` wrote about an installed model, beside its
 * files in `cache/voices/<owner>/<name>/<revision>/`. Written last, so a
 * model without it is not installed.
 */
export const InstalledVoiceModelSchema = z.strictObject({
  version: z.literal(1),
  repo: VoiceModelRepoSchema,
  revision: VoiceModelRevisionSchema,
  family: z.enum(VOICE_MODEL_FAMILIES),
  /** Its voices, for a model with a file per voice; empty for a model with one voice. */
  voices: z.array(VoiceNameSchema),
  /** The languages its model card lists. */
  languages: z.array(LanguageSchema),
  files: z.array(ModelFileSchema).min(1),
  /** The licence its model card names, if it names one. */
  license: z.string().max(MAX_LICENSE_LENGTH).optional(),
  installedAt: z.string(),
});
export type InstalledVoiceModel = z.output<typeof InstalledVoiceModelSchema>;

/** The Hub's answer about a model at a revision (`/api/models/<id>/revision/<rev>?blobs=true`). */
export const HubModelSchema = z.object({
  sha: VoiceModelRevisionSchema,
  private: z.boolean().optional(),
  gated: z.union([z.boolean(), z.string()]).optional(),
  siblings: z.array(
    z.object({
      rfilename: z.string(),
      size: z.number().int().nonnegative().optional(),
      /** The file's git blob id: the SHA-1 of `blob <size>\0` and its bytes. */
      blobId: z
        .string()
        .regex(/^[0-9a-f]{40}$/)
        .optional(),
      /** For a file kept in Git LFS, the SHA-256 of its bytes. */
      lfs: z
        .object({
          sha256: z.string().regex(/^[0-9a-f]{64}$/),
          size: z.number().int().nonnegative(),
        })
        .optional(),
    }),
  ),
  cardData: z
    .object({
      license: z.string().optional(),
      language: z.union([z.string(), z.array(z.string())]).optional(),
    })
    .optional(),
});
export type HubModel = z.output<typeof HubModelSchema>;

/** A Supertonic model's `config.json`: what explAIn-it reads of it. */
export const SupertonicConfigSchema = z.object({
  model_type: z.literal("supertonic"),
  style_dim: z.number().int().positive(),
  sampling_rate: z.number().int().positive(),
});
