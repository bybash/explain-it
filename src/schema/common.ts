import { z } from "zod";
import type { ValidationError } from "./errors.ts";
import { formatPath } from "./errors.ts";

export const MAX_ID_LENGTH = 40;

/** Ids are stable across edits and safe in file names, URLs and Mermaid. */
export const IdSchema = z
  .string()
  .max(MAX_ID_LENGTH)
  .regex(/^[a-z][a-z0-9_]*$/, {
    error: "must start with a lowercase letter and use only a-z, 0-9 and _",
  });

/**
 * What a file says by id, or undefined. A plain `record[id]` would find
 * what every object has for a node named Constructor.
 */
export const byId = <T>(
  record: Readonly<Record<string, T>> | undefined,
  id: string,
): T | undefined => (record && Object.hasOwn(record, id) ? record[id] : undefined);

/**
 * Collects reference errors in order. Used after the shape is valid, so
 * callers can index freely.
 */
export const referenceErrors = () => {
  const errors: ValidationError[] = [];
  return {
    errors,
    add: (path: readonly PropertyKey[], message: string) => {
      errors.push({ path: formatPath(path), message });
    },
  };
};

/**
 * `$schema` points editors at the JSON Schema for completion and checking.
 * explAIn-it ignores it; every other unknown key is still an error.
 */
export const SchemaKeySchema = z
  .string()
  .optional()
  .describe("The JSON Schema for this file, for editors. Ignored by explAIn-it.");

/** The longest slug, so folder names stay readable. */
export const MAX_SLUG = 60;

/** A project's folder name, as the server makes it from the project's name. */
export const SlugSchema = z
  .string()
  .max(MAX_SLUG)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, { error: "must be lower-case words joined by hyphens" });
