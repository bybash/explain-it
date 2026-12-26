import { CARD_LIMITS } from "../schema/config.ts";
import type { ValidationError } from "../schema/errors.ts";

/**
 * The web addresses a draft may carry (5.9). A QR code sends people where it
 * says, and a description or a context file may hold text someone else wrote,
 * so the model never writes an address of its own: it picks one the user
 * typed, and the code puts in the user's own words. These rules are code, not
 * a prompt, as a prompt can be talked out of them.
 *
 * They read an address, they never open it: a site that redirects, or turns
 * bad later, is for the user to judge, who is shown the address in full.
 */

/**
 * Endings a site has and little else does: a name with one is an address even
 * in a sentence ("visit evil.com").
 */
const SITE_ENDINGS =
  "com|net|org|info|biz|xyz|online|site|website|shop|store|top|club|click|link|live|win|example";
/** More endings, read as a site's only before a path, a port or a query: Socket.io is a library. */
const PATH_ENDINGS = `${SITE_ENDINGS}|app|page|cloud|tech|blog|news|edu|gov|[a-z]{2}`;
/** Two-letter endings that name a file or a field in a draft about software: main.py, user.id. */
const CODE_ENDINGS = "js|ts|py|rs|sh|md|rb|go|cs|kt|vb|hs|ml|mm|cc|pl|ps|db|id|ip|io(?=/)";
/** Names with a site's ending that are not sites. */
const NOT_SITES = /^(?:asp|ado|vb|ml)\.net(?![\p{L}\p{N}.-])/iu;

/** What an address goes on with, up to a space or a quote. */
const REST = String.raw`[^\s"<>\x60“”«»]`;
/** A site's name up to its ending, from the start of a word. */
const NAMES = String.raw`(?<![\p{L}\p{N}@._-])(?:[\p{L}\p{N}-]+\.)+`;
/** An address: with a scheme or `www.`, a site with a path, or a name only a site has. */
const ADDRESS = new RegExp(
  [
    String.raw`(?:(?:https?|ftp|wss?):\/\/|(?<![\p{L}\p{N}.])www\.)${REST}+`,
    String.raw`${NAMES}(?!(?:${CODE_ENDINGS})[/:?#])(?:${PATH_ENDINGS})(?:[/?#]|:\d)${REST}*`,
    String.raw`${NAMES}(?:${SITE_ENDINGS})(?![\p{L}\p{N}@_-]|\.[\p{L}\p{N}])`,
  ].join("|"),
  "giu",
);
/** A site by its name alone, with any ending but a file's: only read in what the user typed. */
const BARE_SITE =
  /(?<![\p{L}\p{N}\p{Cf}@/.:_-])(?:[a-z0-9-]+\.)+(?!(?:jsx?|tsx?|py|rs|sh|md|rb|json|html?|css|ya?ml|txt|pdf)(?![\p{L}\p{N}]))[a-z]{2,}(?![\p{L}\p{N}@/:\\-])/giu;
/** The punctuation a sentence puts after an address. */
const TRAILING = new Set(".,;:!?'*…’。，、！？」』】》]}");

const count = (text: string, char: string) => text.split(char).length - 1;

/** An address without the sentence around it; a closing bracket stays when the address opened it. */
const trimmed = (found: string): string => {
  let end = found.length;
  let unopened = count(found, ")") - count(found, "(");
  for (; end > 0; end--) {
    const last = found[end - 1] as string;
    if (last === ")" && unopened > 0) unopened--;
    else if (!TRAILING.has(last)) break;
  }
  return found.slice(0, end);
};

const matches = (text: string, pattern: RegExp) =>
  [...text.matchAll(pattern)].map((m) => trimmed(m[0]));

/** The text as a browser would read an address in it: no hidden characters, wide letters as plain ones, and every dot a dot. */
const unhidden = (text: string) =>
  text
    .replace(/[\p{Cf}\p{Default_Ignorable_Code_Point}]/gu, "")
    .normalize("NFKC")
    .replace(/[。．｡](?=[a-z])/giu, ".");

/** The web addresses in a text, hidden characters aside. */
export const addressesIn = (text: string): string[] =>
  matches(unhidden(text), ADDRESS).filter((address) => !NOT_SITES.test(address));

/** Every address the user typed, as typed; a site named alone among them, but none from inside another address. */
const typedAddresses = (typed: string): string[] => [
  ...matches(typed, ADDRESS),
  ...matches(typed.replace(ADDRESS, " "), BARE_SITE),
];

/** Names that lead nowhere, or somewhere else, on another network. */
const LOCAL = new Set([
  "localhost",
  "local",
  "internal",
  "intranet",
  "lan",
  "home",
  "corp",
  "arpa",
]);

/** An address fit for a card and its QR code, with its scheme; undefined when it could mislead. */
const safeLink = (typed: string): string | undefined => {
  const link = /^[a-z][a-z0-9+.-]*:/i.test(typed) ? typed : `https://${typed}`;
  // Its site as written, before a browser tidies it up.
  const site = /^https:\/\/([^/?#]+)(?:[/?#]|$)/i.exec(link)?.[1];
  if (!site || link.length > CARD_LIMITS.link || /[\p{C}\p{Z}\\]/u.test(link)) return undefined;
  const names = site.toLowerCase().split(".");
  const last = names.at(-1) ?? "";
  // Plain Latin names only: so no sign-in part, no port, no number and no look-alike letter.
  if (names.length < 2 || !names.every((n) => /^(?!xn--|-)[a-z0-9-]+(?<!-)$/.test(n)))
    return undefined;
  if (!/^[a-z]{2,}$/.test(last) || LOCAL.has(last)) return undefined;
  return URL.canParse(link) ? link : undefined;
};

/** The links the user typed that a card may carry, in order, in the user's own words. */
export const safeLinksIn = (typed: string): string[] => [
  ...new Set(typedAddresses(typed).flatMap((a) => safeLink(a) ?? [])),
];

/** An address to compare: the site in any case, its scheme and a last slash left out. */
const comparable = (address: string): string => {
  const [, site = "", rest = ""] = /^(?:https?:\/\/)?([^/?#]*)(.*)$/isu.exec(address) ?? [];
  return `${site.toLowerCase()}${rest.replace(/\/$/, "")}`;
};

/** The link the user typed that the model chose, in the user's own words; undefined when it chose another. */
export const chosenLink = (link: string, typed: string): string | undefined =>
  safeLinksIn(typed).find((l) => comparable(l) === comparable(link));

/** Every text in a value, with its place, such as `scenes[0].beats[1].say`. */
const textsIn = (value: unknown, path = ""): { path: string; text: string }[] => {
  if (typeof value === "string") return [{ path, text: value }];
  if (Array.isArray(value)) return value.flatMap((v, i) => textsIn(v, `${path}[${i}]`));
  if (value === null || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, v]) => textsIn(v, path ? `${path}.${key}` : key));
};

/** Every web address in a draft, with the place of the text that holds it. */
export const addressesWithin = (draft: unknown): { path: string; address: string }[] =>
  textsIn(draft).flatMap(({ path, text }) =>
    addressesIn(text).map((address) => ({ path, address })),
  );

/** The addresses in a draft that the user did not type. */
export const untypedAddresses = (draft: unknown, typed: string) => {
  const known = new Set(typedAddresses(typed).map((a) => comparable(unhidden(a))));
  return addressesWithin(draft).filter(({ address }) => !known.has(comparable(address)));
};

/** What counts as typed by the user: their own words, and their house rules; never a context file. */
export const typedText = (words: string, houseRules: string | null | undefined): string =>
  [words, houseRules ?? ""].join("\n");

/** Whether an address is another, or its start: the same site, up to a `/`, a `?` or a `#`. */
const startOf = (address: string, whole: string) =>
  whole === address || (whole.startsWith(address) && /[/?#]/.test(whole.charAt(address.length)));

/**
 * A problem for each web address `after` holds that the user did not type and
 * `before` did not hold, whole or as the start of a longer one: a change may
 * keep or shorten an address that is there, never bring one in (decision 125).
 */
export const addedAddresses = (
  before: unknown,
  after: unknown,
  typed: string,
): ValidationError[] => {
  const held = addressesWithin(before).map(({ address }) => comparable(address));
  return untypedAddresses(after, typed)
    .filter(({ address }) => !held.some((h) => startOf(comparable(address), h)))
    .map(({ path, address }) => ({
      path,
      message: `holds the web address ${address}, which the user did not give; take it out`,
    }));
};

/** Whether two addresses are the same one. */
export const sameAddress = (a: string, b: string): boolean => comparable(a) === comparable(b);
