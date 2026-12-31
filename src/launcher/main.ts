#!/usr/bin/env node
// The `explain-it` command as npm installs it (decision 066): installs the
// app (@bybash/explain-it-app) of its own version into the cache on the first
// run, then runs it with the same arguments. In a checkout, run the app's own
// command (src/cli/main.ts) instead. The commands for a `.explain` file run
// here, from a script the launcher carries, and install nothing (decision 135).
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { userDirs } from "../cli/user-dirs.ts";
import { isLight } from "../light/is-light.ts";
import {
  APP_PACKAGE,
  appSpecs,
  ensureApp,
  installArgs,
  installEnv,
  installManifest,
  npmCommand,
  tooOldForApp,
} from "./launcher.ts";

const { version }: { version: string } = JSON.parse(
  readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
);
// The app reads the same folders; set here, the launcher and the app agree on the cache.
const dirs = userDirs({ platform: process.platform, home: homedir(), env: process.env });
for (const [name, dir] of Object.entries(dirs)) process.env[name] ||= dir;
const cacheDir = process.env.CACHE_DIR || dirs.CACHE_DIR;
const root = join(cacheDir, "app");

const argv = process.argv.slice(2);

// npm's errors show; the install takes a minute.
const install = (prefix: string): Promise<void> => {
  const specs = appSpecs({ version, env: process.env });
  console.error(
    `explAIn-it ${version}: installing the app into ${root}, once for this version (about 740 MB)…`,
  );
  const npm = npmCommand({ env: process.env, node: process.execPath });
  // npm reads which install scripts may run from the folder's package.json.
  mkdirSync(prefix, { recursive: true });
  writeFileSync(join(prefix, "package.json"), `${JSON.stringify(installManifest(), null, 2)}\n`);
  return new Promise((done, failed) => {
    spawn(npm.file, [...npm.args, ...installArgs({ prefix, specs })], {
      env: installEnv(process.env),
      stdio: ["ignore", "inherit", "inherit"],
    })
      .on("error", failed)
      .on("exit", (code, signal) =>
        code === 0
          ? done()
          : failed(
              new Error(`npm could not install ${specs.join(" ")} (${signal ?? `exit ${code}`})`),
            ),
      );
  });
};

/** Runs the app with the same arguments, installed first when this version is not here yet. */
const runApp = async (): Promise<void> => {
  const old = tooOldForApp(process.versions.node);
  if (old) {
    console.error(old);
    process.exit(1);
  }
  const main = await ensureApp({ root, version, install }).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    console.error(
      `To try again, run the command again. To install by hand: npm install -g ${APP_PACKAGE}`,
    );
    process.exit(1);
  });

  const app = spawn(process.execPath, [main, ...argv], { stdio: "inherit" });
  // Ctrl-C reaches the app from the terminal itself; the launcher waits for it to stop.
  process.on("SIGINT", () => {});
  for (const signal of ["SIGTERM", "SIGHUP"] as const) process.on(signal, () => app.kill(signal));
  app.on("exit", (code, signal) => {
    if (signal) {
      // End by the same signal, so a shell sees how the app ended; the listeners above would catch it.
      process.removeAllListeners(signal);
      process.kill(process.pid, signal);
    } else process.exit(code ?? 1);
  });
};

if (isLight(argv)) {
  const { runLight } = await import("../light/run.ts");
  const playerScript = fileURLToPath(
    new URL("../../dist/player/explain-player.js", import.meta.url),
  );
  // Not process.exit: it cuts off what a pipe has not taken yet, such as a long link.
  process.exitCode = await runLight(argv, { cacheDir, playerScript });
} else await runApp();
