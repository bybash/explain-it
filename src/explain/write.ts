import { byId } from "../schema/common.ts";
import { type Config, FITTED_CAMERA, PALETTE_ROLES } from "../schema/config.ts";
import { edgeIdBase, type Graph, type GraphEdge } from "../schema/graph.ts";
import { DEFAULT_FOLLOW } from "../schema/stage.ts";
import type { Action, Beat } from "../schema/storyboard.ts";
import type { Look } from "./look.ts";
import type { Explained } from "./parse.ts";
import { ACTION, DEFAULT_TONE, isDeclaration } from "./statements.ts";
import { defaultId, edgesBetween, type HeaderKey, splitOptions } from "./syntax.ts";

type Named = { readonly id: string; readonly label: string };

/**
 * A graph and its storyboard as an `explain` block (SPEC, The `explain`
 * format): every node, zone and edge declared first, in the graph's order,
 * then the scenes and their steps. Ids, scene nodes and edge names are
 * written only where the reader would not arrive at them by itself, so
 * `parseExplain` reads the text back to the same graph and storyboard.
 */
export const writeExplain = (explained: Explained): string => {
  const { notes, placed } = explained;
  const graph = onOneLine(explained.graph);
  const storyboard = onOneLine(explained.storyboard);
  const look = onOneLine(explained.look);
  const out: string[] = [`title: ${graph.title}`, ...(look ? writeHeader(look) : []), ""];
  const ids = idWriter();
  const nodeName = (id: string) => nameOf(graph.nodes, id);
  const zoneName = (id: string) => nameOf(graph.zones, id);

  for (const node of graph.nodes)
    out.push(
      `${node.label}: ${node.kind}${options([
        ids.option(node, unique(graph.nodes, node)),
        node.icon && `icon ${node.icon}`,
        node.zone && `in ${zoneName(node.zone)}`,
        node.category && `colour ${node.category}`,
        placed?.[node.id] && `at ${placed[node.id]?.x} ${placed[node.id]?.y}`,
      ])}`,
      ...described(byId(notes?.nodes, node.id), byId(notes?.links?.nodes, node.id)),
      ...codeAndStatus(notes, node.id),
    );
  for (const zone of graph.zones)
    out.push(
      `${zone.label}: zone${options([ids.option(zone, unique(graph.zones, zone)), zone.category && `colour ${zone.category}`])}`,
    );
  if (graph.edges.length > 0) out.push("");
  for (const edge of graph.edges)
    out.push(
      `${arrow(edge, nodeName)}${edge.label ? `: ${edge.label}` : ""}${options([
        ids.option({ id: edge.id, label: edge.label ?? edgeIdBase(edge.from, edge.to) }),
        edge.category && `colour ${edge.category}`,
      ])}`,
      ...described(byId(notes?.edges, edge.id), byId(notes?.links?.edges, edge.id)),
      ...codeAndStatus(notes, edge.id),
    );

  const steps = idWriter();
  for (const scene of storyboard?.scenes ?? []) {
    out.push(
      "",
      `# ${scene.title}${options([steps.option({ id: scene.id, label: scene.title }), ...cameraOptions(look?.camera?.[scene.id])])}`,
    );
    const used = [
      ...new Set(scene.beats.flatMap((beat) => beat.actions.flatMap((a) => nodesOf(a, graph)))),
    ];
    if (used.join() !== scene.nodes.join())
      out.push(`nodes: ${scene.nodes.map(nodeName).join(", ")}`);
    for (const beat of scene.beats) out.push(...writeBeat(beat, graph, nodeName, steps));
  }
  return `${out.join("\n")}\n`;
};

/**
 * A value with each text on one line. The format is read line by line, so a
 * line break in a title or a caption would start a line of its own: a card, a
 * link, or one that cannot be read (decision 125). A beat's notes keep
 * theirs, as each of their lines is written as a note.
 */
const onOneLine = <T>(value: T): T => {
  if (typeof value === "string") return value.replace(/\s*[\r\n\u2028\u2029]\s*/g, " ") as T;
  if (Array.isArray(value)) return value.map(onOneLine) as T;
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, v]) => [key, key === "notes" ? v : onOneLine(v)]),
  ) as T;
};

/** A part's `about:` and `link:` lines, under it (decision 095); a note's line breaks become spaces. */
const described = (about: string | undefined, link: string | undefined): string[] => [
  ...(about !== undefined ? [`  about: ${onOneLine(about)}`] : []),
  ...(link !== undefined ? [`  link: ${link}`] : []),
];

/** The functions a node or an edge is in the code, and its status, under it (decisions 122 and 132). */
const codeAndStatus = (notes: Explained["notes"], id: string): string[] => {
  const status = byId(notes?.status, id);
  return [
    ...(byId(notes?.code, id) ?? []).map(
      ({ class: name, signature }) => `  code${name ? ` ${name}` : ""}: ${signature}`,
    ),
    ...(status ? [`  status: ${status}`] : []),
  ];
};

const writeBeat = (
  beat: Beat,
  graph: Graph,
  nodeName: (id: string) => string,
  steps: ReturnType<typeof idWriter>,
): string[] => [
  `- ${beat.caption}${options([steps.option({ id: beat.id, label: beat.caption })])}`,
  ...(beat.say !== undefined ? [`  "${beat.say}"`] : []),
  ...(beat.notes?.split("\n").map((line) => `  notes: ${line}`) ?? []),
  ...beat.actions.map((action) => `  ${writeAction(action, graph, nodeName)}`),
];

/** A callout's or a badge's words, which the reader would take for the mark if they ended as it does (decision 127). */
const unmarked = (text: string): string => text.replace(/\[\s*together\s*\]$/i, "(together)");

const writeAction = (action: Action, graph: Graph, nodeName: (id: string) => string): string => {
  const mark = action.together && "together";
  switch (action.type) {
    case "appear":
      return `show ${nodeName(action.node)}${options([mark])}`;
    case "highlight":
      return `highlight ${nodeName(action.node)}${options([mark])}`;
    case "callout":
      return `callout ${nodeName(action.node)}: ${action.title !== undefined ? `${action.title} | ` : ""}${unmarked(action.text)}${options([mark])}`;
    case "badge":
      return `badge ${nodeName(action.node)}: ${unmarked(action.text)}${options([action.tone !== DEFAULT_TONE && `tone ${action.tone}`, mark])}`;
    case "dim":
      return `dim all but ${action.except.map(nodeName).join(", ")}${options([mark])}`;
    case "flow":
      return writeFlow(action, graph, nodeName);
  }
};

/**
 * An arrow in a step: its ends and label, its id only when they do not find
 * it alone, and whether it starts with the line above it.
 */
const writeFlow = (
  flow: Extract<Action, { type: "flow" }>,
  graph: Graph,
  nodeName: (id: string) => string,
): string => {
  const edge = graph.edges.find((e) => e.id === flow.edge);
  if (!edge) return `// no edge "${flow.edge}"`;
  const found = edgesBetween(graph.edges, edge.from, edge.to, edge.label);
  const id = found.length > 1 ? `id ${edge.id}` : undefined;
  const flowLabel = flow.label !== undefined ? ` | ${flow.label}` : "";
  const named =
    edge.label !== undefined || flowLabel !== "" ? `: ${edge.label ?? ""}${flowLabel}` : "";
  return `${arrow(edge, nodeName)}${named}${options([id, flow.together && "together"])}`;
};

const arrow = (edge: GraphEdge, nodeName: (id: string) => string) =>
  `${nodeName(edge.from)} -> ${nodeName(edge.to)}`;

/** The nodes an action names, in the order the reader collects a scene's nodes. */
const nodesOf = (action: Action, graph: Graph): string[] => {
  switch (action.type) {
    case "dim":
      return [...action.except];
    case "flow": {
      const edge = graph.edges.find((e) => e.id === action.edge);
      return edge ? [edge.from, edge.to] : [];
    }
    default:
      return [action.node];
  }
};

/** Whether a node's or zone's label finds it alone: no other has it, in any case, or has it as an id. */
const unique = (things: readonly Named[], thing: Named): boolean =>
  things.filter((t) => t.label.toLowerCase() === thing.label.toLowerCase()).length === 1 &&
  !things.some((t) => t !== thing && t.id === thing.label);

/** How a node or zone is named: its label when that alone finds it and reads back, else its id, which always does. */
const nameOf = (things: readonly Named[], id: string): string => {
  const thing = things.find((t) => t.id === id);
  if (!thing) return id;
  return unique(things, thing) && canName(thing.label) ? thing.label : id;
};

/** A label that reads back as itself where a line names a thing: in a list, after a keyword, around an arrow. */
const canName = (label: string): boolean =>
  !/[,:|[\]]|->/.test(label) && label === label.trim() && !ACTION.test(`${label} ->`);

/**
 * Writes `id x` only where the reader would give the thing another id: the
 * default from its name, among the ids before it, is what the reader gives
 * it too, since the reader also keeps clear of every id the text names.
 */
const idWriter = () => {
  const earlier = new Set<string>();
  return {
    option: (thing: Named, labelIsUnique = true): string | undefined => {
      const given =
        labelIsUnique && defaultId(thing.label, earlier) === thing.id
          ? undefined
          : `id ${thing.id}`;
      earlier.add(thing.id);
      return given;
    },
  };
};

/** A line's trailing `[key value, …]`, or nothing when no part says anything. */
export const options = (parts: readonly (string | false | undefined)[]): string => {
  const kept = parts.filter((part): part is string => typeof part === "string" && part !== "");
  return kept.length > 0 ? ` [${kept.join(", ")}]` : "";
};

/**
 * A config as a look that says every part of it, also what it does not
 * have (`logo: none`), so it reads the same over any default look. Only the
 * page's address goes unsaid when there is none, as no default look has one.
 */
export const wholeLook = ({ $schema: _, ...config }: Config): Look => ({
  ...config,
  voice: { ...config.voice, model: config.voice.model ?? null },
  follow: config.follow ?? DEFAULT_FOLLOW,
  logo: config.logo ?? null,
  cards: { title: config.cards?.title ?? null, end: config.cards?.end ?? null },
});

/** A look as a block's header: a line for each part it says, in the order of HEADER_KEYS. */
const writeHeader = (look: Look): string[] => {
  const { theme, voice, captions, music, output, cards } = look;
  const custom = theme?.palette && typeof theme.palette !== "string" ? theme.palette : undefined;
  const state = (on: boolean | null | undefined) => on === false && "off";
  const title = cards?.title;
  const end = cards?.end;
  return [
    line("palette", [typeof theme?.palette === "string" && theme.palette, theme?.mode]),
    line("colours", colours(custom)),
    line("dark colours", colours(custom?.dark)),
    line("font", [look.font]),
    line("view", [look.angle]),
    line("camera", [look.follow != null && (look.follow ? "follow" : "still")]),
    line("format", [output?.format, output?.resolution], " "),
    line("pace", [look.pacing]),
    line("voice", [state(voice?.enabled), words(voice?.id, voice?.speed)]),
    line(
      "voice model",
      voice?.model
        ? [
            `${voice.model.repo}@${voice.model.revision}`,
            named("voice", voice.model.voice),
            named("language", voice.model.language),
          ]
        : [],
    ),
    line("captions", [
      captions?.narration === false && !captions.step && !captions.list && "none",
      captions?.narration && "narration",
      captions?.step && "steps",
      captions?.list && "list",
      named("size", captions?.size),
      captions?.place,
    ]),
    line("music", [
      state(music?.enabled),
      music?.mood,
      named("take", music?.seed),
      music?.volumeDb != null && `${music.volumeDb} dB`,
    ]),
    ...logoLine(look.logo),
    line("mark", [look.mark != null && (look.mark ? "on" : "off")]),
    line("page link", [look.explainerUrl]),
    ...(title === null ? ["start card: none"] : [card("start card", title?.title)]),
    card("start text", title?.description),
    line("start time", [title?.seconds != null && `${title.seconds} s`]),
    ...(end === null ? ["end card: none"] : [card("end card", end?.headline)]),
    card("end link", end?.link),
    card("end where", end?.where),
    card("end credit", end?.credit),
  ].filter((text) => text !== undefined);
};

/** A header's lines by the word each starts with. */
export const headerLines = (look: Look): ReadonlyMap<HeaderKey, string> =>
  new Map(writeHeader(look).map((text) => [text.slice(0, text.indexOf(":")) as HeaderKey, text]));

type Part = string | false | null | undefined;

/** `key: part, part`, or nothing when no part says anything. */
const line = (key: HeaderKey, parts: readonly Part[], between = ", "): string | undefined => {
  const said = parts.filter((part) => typeof part === "string" && part !== "");
  return said.length > 0 ? `${key}: ${said.join(between)}` : undefined;
};
const words = (...parts: readonly (string | number | null | undefined)[]): string =>
  parts.filter((part) => part != null).join(" ");
const named = (name: string, value: string | number | null | undefined): Part =>
  value != null && `${name} ${value}`;

type Colours = Extract<NonNullable<NonNullable<Look["theme"]>["palette"]>, object>;
const colours = (palette: Colours | Colours["dark"]): Part[] =>
  palette
    ? [
        ...PALETTE_ROLES.map((role) => named(role, palette[role])),
        palette.categories?.length ? `categories ${palette.categories.join(" ")}` : undefined,
      ]
    : [];

const logoLine = (logo: Look["logo"]): (string | undefined)[] =>
  logo === null
    ? ["logo: none"]
    : [
        line("logo", [
          logo?.light,
          logo?.light ? logo.dark : named("dark", logo?.dark),
          logo?.corner,
          named("show", logo?.show),
          named("align", logo?.align),
        ]),
      ];

/** A card's line: its text as it is, on one line, or in quotes where the reader would take it for something else. */
const card = (key: HeaderKey, text: string | null | undefined): string | undefined => {
  if (text == null) return undefined;
  const value = text.replace(/\s*\n\s*/g, " ");
  const bare = `${key}: ${value}`;
  const misread =
    value !== value.trim() ||
    value.toLowerCase() === "none" ||
    /^".*"$/.test(value) ||
    isDeclaration(splitOptions({ line: 1, column: 1, text: bare }).body);
  return misread ? `${key}: "${value}"` : bare;
};

/** A scene's camera as its title line's options; the one that changes nothing is left out. */
export const cameraOptions = (camera: NonNullable<Look["camera"]>[string]) => {
  const { zoom, x, y } = { ...FITTED_CAMERA, ...camera };
  return [zoom !== FITTED_CAMERA.zoom && `zoom ${zoom}`, (x || y) && `move ${x} ${y}`].filter(
    (text) => typeof text === "string",
  );
};
