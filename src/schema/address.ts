/**
 * Only this machine can connect by default (SPEC, App and stack). Docker
 * sets HOST to 0.0.0.0 inside the container and publishes the port on
 * 127.0.0.1 outside it.
 */
export const DEFAULT_HOST = "127.0.0.1";
/**
 * 3975, "EXPL" on a phone keypad (6.14, decision 083): 3000 is the default
 * of Next.js, Create React App, Rails and Grafana, so the app often found it
 * taken, or an agent reached another app there.
 */
export const DEFAULT_PORT = 3975;
/** Names of this machine, as a URL's hostname gives them; a request addressed to any other did not come from its user. */
export const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"] as const;
/** Docker's name for the machine it runs on, where Ollama or LM Studio listen. */
const DOCKER_HOST = "host.docker.internal";

/** Whether a hostname is this machine, as Ollama and LM Studio are: their calls never cross the network. */
export const isThisMachine = (hostname: string): boolean =>
  (LOCAL_HOSTS as readonly string[]).includes(hostname) || hostname === DOCKER_HOST;

/** The local app's address, where "Make your own from this" opens unless a page names another (12.4). */
export const LOCAL_APP_URL = `http://${DEFAULT_HOST}:${DEFAULT_PORT}`;

/** The hosted app, which plays a story from its link and never receives it: the text is after the address's `#`. */
export const HOSTED_APP_URL = "https://app.explain-it.dev";

/** The project's home: its repository, until it has a website of its own. */
export const PROJECT_URL = "https://github.com/bybash/explain-it";

/** The page that teaches the `explain` format (20.2). */
export const FORMAT_URL = `${PROJECT_URL}/blob/main/docs/format.md`;

/**
 * The launcher's npm name (decision 074). npm refuses the plain
 * `explain-it` as too like another package's; its command is still `explain-it`.
 */
export const LAUNCHER_PACKAGE = "@bybash/explain-it";
