import type { ThemeMode } from "../engine/theme/palettes.ts";
import { parseExplain } from "../explain/parse.ts";
import { at, meaningfulLines } from "../explain/syntax.ts";
import { layoutGraph } from "../layout/layout.ts";
import { type Config, DEFAULT_CONFIG, parseConfig } from "../schema/config.ts";
import { under, type Validated } from "../schema/errors.ts";
import { pageTheme } from "../schema/explainer.ts";
import type { Graph } from "../schema/graph.ts";
import type { Layout } from "../schema/layout.ts";
import { merged } from "../schema/merge-patch.ts";
import type { Notes } from "../schema/notes.ts";
import { fail, ok } from "../schema/result.ts";
import type { Storyboard } from "../schema/storyboard.ts";

/** What the player (12.1) plays from one `explain` block: a project, made in the reader's browser. */
export type BlockProject = {
  readonly graph: Graph;
  readonly storyboard: Storyboard;
  readonly layout: Layout;
  readonly config: Config;
  readonly notes?: Notes;
  /** The theme it opens in: the header's, or light when it says both or nothing. */
  readonly mode: ThemeMode;
};

/**
 * An `explain` block as a project, with no server (decision 103): read as the
 * format reads it, laid out with the boxes placed by hand kept, and its
 * header's look laid over the default look. A mistake is named by its line
 * and column; an empty block, or one with no scene, has nothing to play.
 */
export const blockProject = async (text: string): Promise<Validated<BlockProject>> => {
  if (meaningfulLines(text).length === 0)
    return fail([
      {
        path: at(1, 1),
        message: "the block is empty: write its title, its parts and a # scene with its steps",
      },
    ]);
  const read = parseExplain(text);
  if (!read.ok) return read;
  const { graph, storyboard, notes, look, placed } = read.value;
  if (!storyboard) {
    const first = meaningfulLines(text)[0];
    return fail([
      {
        path: at(first?.line ?? 1, first?.column ?? 1),
        message: "the block has no scene, so there is nothing to play: add a # scene and its steps",
      },
    ]);
  }
  const config = parseConfig(merged(DEFAULT_CONFIG, look ?? {}));
  if (!config.ok) return fail(under("config", config.errors));
  const layout = await layoutGraph(graph, placed ?? {});
  if (!layout.ok) return fail(under("layout", layout.errors));
  return ok({
    graph,
    storyboard,
    layout: layout.value,
    config: config.value,
    ...(notes ? { notes } : {}),
    mode: pageTheme(config.value.theme.mode),
  });
};
