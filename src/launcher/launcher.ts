import { existsSync } from "node:fs";
import { mkdir, readdir, rename, rm } from "node:fs/promises";
import { delimiter, join } from "node:path";

/**
 * The app's npm package, which the `explain-it` launcher installs and starts
 * (decision 066). `explain-it` itself has no dependencies, so npx installs it
 * at once and nothing of the app's runs an install script under npx's eyes.
 */
export const APP_PACKAGE = "@bybash/explain-it-app";

/** The app's command, inside its package. */
export const APP_MAIN = "src/cli/main.js";

/** The Node the app needs, as package.json's `engines` says; a `.explain` file's commands need less. */
export const APP_NODE = 24;

/** What to say when this Node cannot run the app, or nothing when it can. */
export const tooOldForApp = (node: string): string | undefined =>
  Number.parseInt(node, 10) >= APP_NODE
    ? undefined
    : `The app needs Node ${APP_NODE} or newer, and this is Node ${node}. With this one you can still check, play and link a .explain file: explain-it --help`;

type Env = Readonly<Record<string, string | undefined>>;

/**
 * What to install: the app of the launcher's own version; or what
 * `EXPLAIN_IT_APP` lists, separated as PATH is, such as packed tarballs, to
 * try a package before it is published.
 */
export const appSpecs = ({
  version,
  env,
}: {
  readonly version: string;
  readonly env: Env;
}): string[] =>
  env.EXPLAIN_IT_APP
    ? env.EXPLAIN_IT_APP.split(delimiter).filter(Boolean)
    : [`${APP_PACKAGE}@${version}`];

/** npm's arguments to install `specs` into `prefix`. */
export const installArgs = ({
  prefix,
  specs,
}: {
  readonly prefix: string;
  readonly specs: readonly string[];
}): string[] => ["install", "--prefix", prefix, "--omit=dev", "--no-audit", "--no-fund", ...specs];

/**
 * The app's dependencies whose install scripts it needs: the voice engine
 * (its own and its prebuilt-binary checks) and the image library. npm 11
 * asks before running a dependency's install script and npm 12 blocks it,
 * unless the project's package.json allows it (decision 081).
 */
const APP_SCRIPTS = ["onnxruntime-node", "sharp", "protobufjs"] as const;

/** The package.json the launcher writes in the folder it installs the app into. */
export const installManifest = () => ({
  private: true,
  allowScripts: Object.fromEntries(APP_SCRIPTS.map((name) => [name, true])),
});

/**
 * The install's environment. The voice engine's installer (onnxruntime-node)
 * fetches a GPU build on Linux x64, which is gone, and fails the install
 * without this; a user who set it keeps their own.
 */
export const installEnv = (env: Env): Record<string, string | undefined> => ({
  ...env,
  ONNXRUNTIME_NODE_INSTALL_CUDA: env.ONNXRUNTIME_NODE_INSTALL_CUDA || "skip",
});

const mainIn = (dir: string) => join(dir, "node_modules", APP_PACKAGE, APP_MAIN);

/** Whether a process is running: signal 0 only asks. */
const isRunning = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM: it runs, as another user.
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
};

/** The process that is installing into a hidden folder, from its name (`.<version>-<pid>-<time>`). */
const installerOf = (entry: string): number => Number(entry.split("-").at(-2));

/**
 * The app's command for `version`, installed into `root/<version>` on the
 * first run. The install goes into a hidden folder that is renamed when it is
 * complete, so a failed or stopped install is never taken for the app. Once
 * a version is in, the folders of the others are removed (about 740 MB each),
 * and so are hidden ones whose install was stopped; one still running is
 * left to finish. A version still running from another terminal loses its
 * files: one version at a time is the common case, and the disk matters more.
 */
export const ensureApp = async ({
  root,
  version,
  install,
  running = isRunning,
}: {
  readonly root: string;
  readonly version: string;
  /** Installs the app into the folder given; rejects when it cannot. */
  readonly install: (prefix: string) => Promise<void>;
  readonly running?: (pid: number) => boolean;
}): Promise<string> => {
  const dir = join(root, version);
  if (existsSync(mainIn(dir))) return mainIn(dir);
  await mkdir(root, { recursive: true });
  const partial = join(root, `.${version}-${process.pid}-${Date.now()}`);
  try {
    await install(partial);
    if (!existsSync(mainIn(partial)))
      throw new Error(`npm did not install ${APP_PACKAGE} into ${partial}`);
    // A folder of this version without the app in it (emptied by hand) would stop the rename.
    if (!existsSync(mainIn(dir))) await rm(dir, { recursive: true, force: true });
    await rename(partial, dir).catch((error: unknown) => {
      // Another run installed it first: take that one.
      if (!existsSync(mainIn(dir))) throw error;
    });
  } finally {
    await rm(partial, { recursive: true, force: true });
  }
  for (const entry of await readdir(root)) {
    const stale = entry.startsWith(".") ? !running(installerOf(entry)) : entry !== version;
    if (stale) await rm(join(root, entry), { recursive: true, force: true });
  }
  return mainIn(dir);
};

/**
 * The npm to install with: the one running npx (npm sets `npm_execpath` to
 * its own script), run by this Node; else `npm` on the PATH.
 */
export const npmCommand = ({
  env,
  node,
}: {
  readonly env: Env;
  readonly node: string;
}): { file: string; args: string[] } =>
  env.npm_execpath?.endsWith(".js")
    ? { file: node, args: [env.npm_execpath] }
    : { file: "npm", args: [] };
