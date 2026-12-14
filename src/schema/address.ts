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
/** The local app's address, where "Make your own from this" opens unless a page names another (12.4). */
export const LOCAL_APP_URL = `http://${DEFAULT_HOST}:${DEFAULT_PORT}`;

/** Where the project lives, as a person would type it; the made-with mark writes it out (12.2). */
export const PROJECT_ADDRESS = "github.com/bybash/explain-it";
/** The project's home: its repository, until it has a website of its own. */
export const PROJECT_URL = `https://${PROJECT_ADDRESS}`;
