/**
 * Whether a failed `play()` should stop the player. A play cut short by a
 * `pause()` (an `AbortError`) should not: the player pauses only on its way
 * to playing again, as when the beats are timed anew. Anything else, such as
 * the browser refusing to play a sound the user did not start, should.
 */
export const stopsPlaying = (error: unknown): boolean =>
  !(error instanceof Error && error.name === "AbortError");
