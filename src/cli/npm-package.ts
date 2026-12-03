/** What the app's npm package needs from the repository's package.json. */
export type AppPackage = {
  readonly name: string;
  readonly version: string;
  readonly description: string;
  readonly license: string;
  readonly engines: Readonly<Record<string, string>>;
  readonly dependencies: Readonly<Record<string, string>>;
};

/** The package a bare import names: `@scope/name` or `name`, without its path. */
const packageOf = (specifier: string) =>
  specifier
    .split("/")
    .slice(0, specifier.startsWith("@") ? 2 : 1)
    .join("/");

/**
 * The `package.json` of the app as npm installs it (`npx -y explain-it`,
 * decision 065): the command, the dependencies its server and command line
 * import (the web app's are built into `dist/web` already), and ffmpeg for
 * each machine as an optional dependency of the same version, so npm
 * installs the one that fits. An import the app does not depend on is a
 * mistake, so it throws.
 */
export const appManifest = ({
  app,
  imported,
  ffmpegPackages,
}: {
  readonly app: AppPackage;
  readonly imported: readonly string[];
  readonly ffmpegPackages: readonly string[];
}) => {
  const needed = [...new Set(imported.filter((s) => !s.startsWith("node:")).map(packageOf))].sort();
  const missing = needed.filter((name) => !(name in app.dependencies));
  if (missing.length > 0)
    throw new Error(`imported but not in dependencies: ${missing.join(", ")}`);
  return {
    name: app.name,
    version: app.version,
    description: app.description,
    license: app.license,
    repository: { type: "git", url: "git+https://github.com/bybash/explain-it.git" },
    homepage: "https://github.com/bybash/explain-it#readme",
    type: "module",
    bin: { "explain-it": "src/cli/main.js" },
    engines: app.engines,
    dependencies: Object.fromEntries(needed.map((name) => [name, app.dependencies[name]])),
    optionalDependencies: Object.fromEntries(ffmpegPackages.map((name) => [name, app.version])),
  };
};
