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
 * The install's environment. The voice engine's installer (onnxruntime-node)
 * fetches a GPU build on Linux x64, which is gone, and fails the install
 * without this; a user who set it keeps their own.
 */
export const installEnv = (env: Env): Record<string, string | undefined> => ({
  ...env,
  ONNXRUNTIME_NODE_INSTALL_CUDA: env.ONNXRUNTIME_NODE_INSTALL_CUDA || "skip",
});

/** The app's command inside an install folder. */
const mainIn = (dir: string) => join(dir, "node_modules", APP_PACKAGE, APP_MAIN);

/**
 * The app's command for `version`, installed into `root/<version>` on the
 * first run. The install goes into a hidden folder that is renamed when it is
 * complete, so a failed or stopped install is never taken for the app; once
 * a version is in, the folders of the others are removed (about 740 MB each).
 */
export const ensureApp = async ({
  root,
  version,
  install,
}: {
  readonly root: string;
  readonly version: string;
  /** Installs the app into the folder given; rejects when it cannot. */
  readonly install: (prefix: string) => Promise<void>;
}): Promise<string> => {
  const dir = join(root, version);
  if (existsSync(mainIn(dir))) return mainIn(dir);
  await mkdir(root, { recursive: true });
  const partial = join(root, `.${version}-${process.pid}-${Date.now()}`);
  try {
    await install(partial);
    if (!existsSync(mainIn(partial)))
      throw new Error(`npm did not install ${APP_PACKAGE} into ${partial}`);
    await rename(partial, dir).catch((error: unknown) => {
      // Another run installed it first: take that one.
      if (!existsSync(mainIn(dir))) throw error;
    });
  } finally {
    await rm(partial, { recursive: true, force: true });
  }
  for (const entry of await readdir(root))
    if (entry !== version && !entry.startsWith("."))
      await rm(join(root, entry), { recursive: true, force: true });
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
