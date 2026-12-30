import type { NodeKind } from "../schema/graph.ts";

/**
 * Names that say what a node is, whole and in lower case. Only names that
 * mean one thing: part of a name says little ("Save to MongoDB" and "User
 * service" are services).
 */
const NAMES: Readonly<Partial<Record<NodeKind, readonly string[]>>> = {
  database: [
    "database",
    "databases",
    "db",
    "cassandra",
    "dynamodb",
    "elasticsearch",
    "mariadb",
    "mongo",
    "mongodb",
    "mysql",
    "postgres",
    "postgresql",
    "redis",
    "sqlite",
  ],
  actor: ["user", "users", "end user", "customer", "customers", "visitor", "visitors", "admin"],
};

const KIND_OF_NAME: ReadonlyMap<string, NodeKind> = new Map(
  (Object.entries(NAMES) as [NodeKind, readonly string[]][]).flatMap(([kind, names]) =>
    names.map((name) => [name, kind] as const),
  ),
);

/** An emoji, or several, before a name. */
const EMOJI = /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\u200d|\ufe0f|\s)+/u;
/** What a database's name can end with: an image's tag or a port (`:7-alpine`, `:5432`), or "DB". */
const AFTER_DATABASE = /(:(latest|alpine|\d[\w.-]*)| (db|database))$/;

/**
 * The kind a plain box's name says it is, if it does. An emoji before the
 * name does not count, nor does a number after it (`Redis 2`).
 */
export const kindOfName = (label: string): NodeKind | undefined => {
  const name = label
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(EMOJI, "")
    .trim()
    .replace(/ \d+$/, "");
  const kind = KIND_OF_NAME.get(name);
  if (kind !== undefined) return kind;
  return KIND_OF_NAME.get(name.replace(AFTER_DATABASE, "")) === "database" ? "database" : undefined;
};
