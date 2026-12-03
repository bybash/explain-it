/** How to start a Chromium: by its file, or the installed Chrome. */
export type LaunchHow = { readonly executablePath: string } | { readonly channel: "chrome" };

const reason = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Starts the browser that renders (decision 065): the one `chromePath` names
 * (`CHROME_PATH`, as in Docker); else the installed Chrome; else Chrome's
 * headless shell, which `shell` fetches once into the cache and gives the
 * path of. Most machines have Chrome, so most never download anything.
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
    const path = await shell().catch((error: unknown) => {
      throw new Error(
        `no Chrome (${reason(noChrome)}), and Chrome's headless shell could not be installed: ${reason(error)}`,
      );
    });
    return launch({ executablePath: path });
  }
};
