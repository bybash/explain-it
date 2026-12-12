import type { ValidationError } from "../schema/errors.ts";
import { at, type Line } from "./syntax.ts";

/** Where each part of the result came from, so a schema error names its line. */
export type Places = Map<string, Line>;

/** A schema error said at the line that wrote the part it is about. */
export const locate = (
  errors: readonly ValidationError[],
  places: Places,
  document: string,
  first: Line | undefined,
): ValidationError[] =>
  errors.map((error) => {
    let best = "";
    for (const key of places.keys())
      if (
        key.length > best.length &&
        (error.path === key || error.path.startsWith(`${key}.`) || error.path.startsWith(`${key}[`))
      )
        best = key;
    const line = places.get(best) ?? first;
    const rest =
      best === "" ? `${document}.${error.path}` : error.path.slice(best.length).replace(/^\./, "");
    return {
      path: at(line?.line ?? 1, line?.column ?? 1),
      message: rest ? `${rest}: ${error.message}` : error.message,
    };
  });

/** Errors in the order of the lines they name. */
export const byLine = (errors: readonly ValidationError[]): ValidationError[] => {
  const line = (e: ValidationError) => Number(/^line (\d+)/.exec(e.path)?.[1] ?? 0);
  return errors.toSorted((a, b) => line(a) - line(b));
};
