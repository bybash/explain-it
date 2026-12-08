import { existsSync } from "node:fs";
import { join, sep } from "node:path";
import { z } from "zod";
import { formatErrors, type Validated } from "../schema/errors.ts";
import { isSlug } from "../server/projects.ts";
import type { ToolContext } from "./tools.ts";

/**
 * What a tool advertises: its argument names and descriptions, each open to
 * any value. The SDK would otherwise reject bad arguments with messages of
 * its own; the tool checks them with the schemas instead, so every error
 * names its place the same way (`graph.nodes[2].kind: …`). Unknown keys get
 * through too, so the tool can name them.
 */
export const advertised = (schema: z.ZodObject) =>
  z.looseObject(
    Object.fromEntries(
      Object.entries(schema.shape).map(([key, field]) => [
        key,
        z
          .unknown()
          .optional()
          .describe((field as z.ZodType).description ?? key),
      ]),
    ),
  );

/**
 * A tool's result as MCP content: its JSON, or its errors one per line. An
 * error about a project ends with its preview link too, so the agent can
 * always point its user at the project (SPEC, MCP: every tool result).
 */
export const asContent = (result: Validated<unknown>, preview: string | undefined) => {
  if (result.ok)
    return { content: [{ type: "text" as const, text: JSON.stringify(result.value, null, 2) }] };
  const lines = [...formatErrors(result.errors), ...(preview ? [`preview: ${preview}`] : [])];
  return { isError: true, content: [{ type: "text" as const, text: lines.join("\n") }] };
};

/**
 * `value` with every path in the projects folder named as the user's machine
 * names it, so an agent outside the container can open the files a result
 * names (decision 063). Only a string that is such a path changes: text that
 * mentions one, or a folder beside it, stays as it is. Unchanged when the
 * app runs on the machine itself.
 */
export const onHost = <T>(
  context: Pick<ToolContext, "projectsDir" | "hostProjectsDir">,
  value: T,
): T => {
  const { projectsDir, hostProjectsDir } = context;
  if (!hostProjectsDir) return value;
  const host = hostProjectsDir.replace(/[\\/]+$/, "");
  const swap = (item: unknown): unknown => {
    if (typeof item === "string")
      return item === projectsDir || item.startsWith(`${projectsDir}${sep}`)
        ? `${host}${item.slice(projectsDir.length)}`
        : item;
    if (Array.isArray(item)) return item.map(swap);
    if (typeof item === "object" && item !== null)
      return Object.fromEntries(Object.entries(item).map(([key, inner]) => [key, swap(inner)]));
    return item;
  };
  // The same shape, with only strings changed.
  return swap(value) as T;
};

/** The preview link for the project an argument names, when it names one that exists. */
export const previewOf = (context: ToolContext, args: Readonly<Record<string, unknown>>) => {
  const { slug } = args;
  return typeof slug === "string" &&
    isSlug(slug) &&
    existsSync(join(context.projectsDir, slug, "project.json"))
    ? context.previewUrl(slug)
    : undefined;
};
