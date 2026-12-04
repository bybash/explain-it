/** How to start a Chromium: by its file, or the installed Chrome. */
export type LaunchHow = { readonly executablePath: string } | { readonly channel: "chrome" };

const reason = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Playwright's word for a Chrome that is not installed, as against one that fails. */
const NOT_INSTALLED = /is not found|ENOENT/;

/**
 * Starts the browser that renders (decision 065): the one `chromePath` names
 * (`CHROME_PATH`, as in Docker); else the installed Chrome; else, when there
 * is none, Chrome's headless shell, which `shell` fetches once into the cache
 * and gives the path of. Most machines have Chrome, so most never download a
 * browser. A Chrome that is there but fails says why, and nothing is fetched.
 */
export const launchChromium = async <Browser>({
  chromePath,
  launch,
  shell,
}: {
  readonly chromePath?: string;
  readonly launch: (how: LaunchHow) => Promise<Browser>;
  readonly shell: () => Promise<string>;
}): Promise<Browser> => {
  if (chromePath) return launch({ executablePath: chromePath });
  try {
    return await launch({ channel: "chrome" });
  } catch (noChrome) {
    if (!NOT_INSTALLED.test(reason(noChrome))) throw noChrome;
    const path = await shell().catch((error: unknown) => {
      throw new Error(
        `no Chrome (${reason(noChrome)}), and Chrome's headless shell could not be installed: ${reason(error)}`,
      );
    });
    return launch({ executablePath: path }).catch((error: unknown) => {
      throw new Error(
        `Chrome's headless shell would not start: ${reason(error)}. On Linux it may need system libraries: sudo npx playwright-core install-deps chromium-headless-shell`,
      );
    });
  }
};
