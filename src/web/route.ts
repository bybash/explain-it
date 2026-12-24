import { GATES, type Gate } from "../schema/project.ts";
import { MAKE_ROUTE } from "../share/link.ts";

/** The parts of the settings page, in its order; each has an address of its own. */
export const SETTINGS_SECTIONS = ["model", "story", "agent", "look"] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

export type Route =
  | { readonly page: "list" }
  | { readonly page: "settings"; readonly section?: SettingsSection }
  | { readonly page: "connect" }
  /** A project carried in a "make your own" link (12.4), as its payload. */
  | { readonly page: "make"; readonly payload: string }
  | {
      readonly page: "project";
      readonly slug: string;
      readonly gate?: Gate;
      /** A beat to open in the Script gate's editor. */
      readonly beat?: string;
    };

/**
 * The page an address names: `#/projects/<slug>` opens a project at the
 * gate it has reached, `#/projects/<slug>/<gate>` at that gate,
 * `#/projects/<slug>/script/<beat>` at a beat of the script, and
 * `#/settings` the settings, `#/settings/<section>` a part of them, `#/connect` how to connect a coding agent,
 * `#/make?explain=<payload>` a project a link carries;
 * anything else lists the projects.
 */
export const route = (hash: string): Route => {
  if (/^#\/settings(\/|$)/.test(hash)) {
    const section = SETTINGS_SECTIONS.find((s) => hash === settingsHref(s));
    return section ? { page: "settings", section } : { page: "settings" };
  }
  if (hash === "#/connect") return { page: "connect" };
  if (hash.startsWith(MAKE_ROUTE)) return { page: "make", payload: hash.slice(MAKE_ROUTE.length) };
  const match = /^#\/projects\/([^/]+)(?:\/([^/]+)(?:\/([^/]+))?)?$/.exec(hash);
  if (!match?.[1]) return { page: "list" };
  const slug = decodeURIComponent(match[1]);
  const gate = GATES.find((g) => g === match[2]);
  if (!gate) return { page: "project", slug };
  const beat = gate === "script" && match[3] ? decodeURIComponent(match[3]) : undefined;
  return beat ? { page: "project", slug, gate, beat } : { page: "project", slug, gate };
};

export const settingsHref = (section: SettingsSection): string => `#/settings/${section}`;

/** The address of a project, at a gate, or at a beat in the Script gate (see `route`). */
export const projectHref = (slug: string, gate?: Gate, beat?: string): string =>
  [`#/projects/${encodeURIComponent(slug)}`, gate, gate === "script" ? beat : undefined]
    .filter((part) => part !== undefined)
    .map((part, i) => (i === 2 ? encodeURIComponent(part as string) : part))
    .join("/");

export type GateStep = {
  readonly gate: Gate;
  /** Approved, the one reached, or not reached yet. */
  readonly state: "done" | "current" | "next";
  /** Whether the user can open it: any gate up to the one reached (SPEC, User flow). */
  readonly open: boolean;
  /** Whether the panel shows it. */
  readonly viewed: boolean;
};

/**
 * The gate stepper: the project has reached `reached`; the user looks at
 * `requested` when it is open, and otherwise at the gate reached.
 */
export const gateSteps = (reached: Gate, requested?: Gate): GateStep[] => {
  const at = GATES.indexOf(reached);
  const viewed = requested !== undefined && GATES.indexOf(requested) <= at ? requested : reached;
  return GATES.map((gate, i) => ({
    gate,
    state: i < at ? "done" : i === at ? "current" : "next",
    open: i <= at,
    viewed: gate === viewed,
  }));
};

/** A gate being edited, and the one its project has reached. */
export type Editing = { readonly slug: string; readonly gate: Gate; readonly reached: Gate };

/** Whether an address keeps the gate being edited on the page, whatever beat it names. */
export const staysAt = ({ slug, gate, reached }: Editing, to: Route): boolean =>
  to.page === "project" &&
  to.slug === slug &&
  gateSteps(reached, to.gate).some((step) => step.viewed && step.gate === gate);
