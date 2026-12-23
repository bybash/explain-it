/** A length or a place as the file writes it: to a tenth of a pixel. */
export const round = (n: number): string => String(Math.round(n * 10) / 10 || 0);

/** What a picture's elements share: gradients, masks and clips, each found by an id of its own. */
export type Defs = {
  /** Adds what `make` draws for the id it is given, and returns that id. */
  readonly add: (make: (id: string) => string) => string;
  readonly markup: () => string;
};

export const newDefs = (): Defs => {
  const made: string[] = [];
  let ids = 0;
  return {
    add: (make) => {
      const id = `d${(ids++).toString(36)}`;
      made.push(make(id));
      return id;
    },
    markup: () => made.join(""),
  };
};

/** A `class` attribute, or nothing. */
export const classed = (...names: readonly string[]): string => {
  const used = names.filter(Boolean).join(" ");
  return used && ` class="${used}"`;
};
