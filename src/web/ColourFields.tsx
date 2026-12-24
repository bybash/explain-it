import { KIND_STYLES } from "../engine/theme/kinds.ts";
import {
  CATEGORIES,
  type Category,
  type CategoryColour,
  type ColourTable,
  DEFAULT_CATEGORY,
} from "../schema/colours.ts";
import type { THEME_MODES } from "../schema/config.ts";
import type { Graph } from "../schema/graph.ts";
import { type ColourDraft, type ColouredPart, shownColour } from "./colours-form.ts";
import { capitalised, counted } from "./labels.ts";
import { Section } from "./SettingsGroup.tsx";

type ThemeMode = (typeof THEME_MODES)[number];

/** A swatch as the video shows it: light, dark, or half of each when it renders both. */
const swatchBackground = (colour: CategoryColour, mode: ThemeMode) =>
  mode === "both"
    ? `linear-gradient(135deg, ${colour.light} 50%, ${colour.dark} 50%)`
    : colour[mode];

/** One row: a name, the palette's swatches, and what its default colour is. */
const ColourRow = ({
  group,
  name,
  detail,
  chosen,
  fallback,
  colours,
  mode,
  pick,
  extra,
}: {
  /** The radio group's name, unique in the page. */
  group: string;
  name: string;
  detail?: string | undefined;
  /** The category picked or saved, or null for the default. */
  chosen: Category | null;
  /** The category the default draws in. */
  fallback: Category;
  colours: ColourTable;
  mode: ThemeMode;
  pick: (category: Category | null) => void;
  extra?: React.ReactNode;
}) => (
  <li className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2">
    <span className="min-w-36 flex-1">
      <span className="font-semibold">{name}</span>
      {detail && <span className="ml-2 text-muted text-sm">{detail}</span>}
    </span>
    <span
      className="flex flex-wrap items-center gap-1.5"
      role="radiogroup"
      aria-label={`Colour of ${name}`}
    >
      {CATEGORIES.map((category) => {
        const colour = colours[category];
        const isDefault = category === fallback;
        return (
          <label
            key={category}
            title={colour ? `${category}: ${colour.light} light, ${colour.dark} dark` : category}
          >
            <input
              type="radio"
              className="peer sr-only"
              name={group}
              checked={(chosen ?? fallback) === category}
              aria-label={isDefault ? `${category} (default)` : category}
              onChange={() => pick(isDefault ? null : category)}
            />
            <span
              className="grid size-6 cursor-pointer place-items-center rounded-full border-2 border-surface outline-1 outline-line peer-checked:outline-2 peer-checked:outline-ink peer-focus-visible:outline-ink"
              style={{ background: colour && swatchBackground(colour, mode) }}
            >
              {/* The default's mark: what picking it goes back to. */}
              {isDefault && <span className="size-1.5 rounded-full bg-surface" />}
            </span>
          </label>
        );
      })}
    </span>
    {extra}
  </li>
);

/**
 * The style form's colours (decision 043): a palette colour for each
 * node, edge and area, picked from the palette's swatches. A node's default
 * is its kind's colour, an edge's and an area's the accent. What is picked
 * is drawn in the preview straight away and saved with the style.
 */
export const ColourFields = ({
  graph,
  colours,
  mode,
  draft,
  pick,
}: {
  graph: Graph;
  colours: ColourTable;
  mode: ThemeMode;
  draft: ColourDraft;
  pick: (part: ColouredPart, ids: readonly string[], to: Category | null) => void;
}) => {
  const labelOf = new Map(graph.nodes.map((n) => [n.id, n.label]));
  const row = (part: ColouredPart, item: { id: string; category?: string | undefined }) => ({
    key: item.id,
    group: `colour-${part}-${item.id}`,
    chosen: shownColour(draft, part, item),
    colours,
    mode,
    pick: (to: Category | null) => pick(part, [item.id], to),
  });

  const said = (part: ColouredPart, one: string) => ({
    value: counted(graph[part].length, one),
    changed: graph[part].some((item) => shownColour(draft, part, item) !== (item.category ?? null)),
  });

  return (
    <>
      <p className="mb-3 text-muted text-sm">
        Each colour comes from the palette, so it works in light and dark alike. The swatch with a
        dot is the default; pick it to go back to it.
      </p>
      <Section title="Nodes" {...said("nodes", "node")}>
        <ul className="divide-y divide-line">
          {graph.nodes.map((node) => {
            const sameKind = graph.nodes.filter((n) => n.kind === node.kind).map((n) => n.id);
            const { key, ...props } = row("nodes", node);
            return (
              <ColourRow
                key={key}
                {...props}
                name={node.label}
                detail={capitalised(node.kind)}
                fallback={KIND_STYLES[node.kind].category}
                extra={
                  sameKind.length > 1 && (
                    <button
                      type="button"
                      className="text-muted text-sm underline hover:text-ink"
                      onClick={() => pick("nodes", sameKind, props.chosen)}
                    >
                      Use for every {node.kind}
                    </button>
                  )
                }
              />
            );
          })}
        </ul>
      </Section>
      {graph.edges.length > 0 && (
        <Section title="Edges" {...said("edges", "edge")}>
          <ul className="divide-y divide-line">
            {graph.edges.map((edge) => {
              const { key, ...props } = row("edges", edge);
              return (
                <ColourRow
                  key={key}
                  {...props}
                  name={edge.label ?? edge.id}
                  detail={`${labelOf.get(edge.from) ?? edge.from} → ${labelOf.get(edge.to) ?? edge.to}`}
                  fallback={DEFAULT_CATEGORY}
                />
              );
            })}
          </ul>
        </Section>
      )}
      {graph.zones.length > 0 && (
        <Section title="Areas" {...said("zones", "area")}>
          <ul className="divide-y divide-line">
            {graph.zones.map((zone) => {
              const { key, ...props } = row("zones", zone);
              return (
                <ColourRow key={key} {...props} name={zone.label} fallback={DEFAULT_CATEGORY} />
              );
            })}
          </ul>
        </Section>
      )}
    </>
  );
};
