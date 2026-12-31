#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { voiceProvider } from "../audio/voice-provider.ts";
import { LIGHT_USAGE } from "../light/commands.ts";
import { isLight } from "../light/is-light.ts";
import { runLight } from "../light/run.ts";
import { cacheDir } from "../render/cache-dir.ts";
import { checkProjectFolder, skippedChecks } from "../render/check.ts";
import { CHECK_REPORT } from "../render/check-files.ts";
import { missingRenderTools } from "../render/environment.ts";
import { loadProject } from "../render/load.ts";
import { renderProjectFolder, withNarration } from "../render/run.ts";
import { renderSettings } from "../render/settings.ts";
import { STORY_CHECKS } from "../schema/checks.ts";
import { formatErrors } from "../schema/errors.ts";
// The openexplain command line. Usage:
//   openexplain [start]            the app: the web app and MCP on http://127.0.0.1:3975 (see src/server/main.ts)
//   openexplain --help             this usage
//   openexplain render <project> [--make page|video] [--theme light|dark|both] [--resolution 1080p|720p]
//   openexplain check  <project>   every check into <project>/checks.json; exits 1 on problems, 2 when it cannot check
//   openexplain check | play | link <file.explain>   without the app's parts (src/light, decision 135)
//   openexplain import <file> | export <project>   a project from or as an explain block (SPEC, The `explain` format)
//   openexplain voice add <owner/name>[@revision] | voice list   voice models from Hugging Face (decision 073)
//   CACHE_DIR   the cache folder, for the voice models and Chrome's headless shell; ./cache by
//               default in a checkout, the system's cache folder once installed (user-dirs.ts)
import { reachRender } from "../server/gates.ts";
import { syncFolder } from "../server/projects-sync.ts";
import { parseRenderArgs } from "./args.ts";
import { parseCheckArgs } from "./check-args.ts";
import { checkLines } from "./check-output.ts";
import { EXPLAIN_USAGE, exportCommand, importCommand } from "./explain.ts";
import { npxOf, SERVICE_USAGE, serviceCommand } from "./service.ts";
import { userDirs } from "./user-dirs.ts";
import { VOICE_USAGE, voiceCommand } from "./voice.ts";

const USAGE = `usage:
  openexplain [start]
  openexplain --help
  openexplain render <project> [--make page|video] [--theme light|dark|both] [--resolution 1080p|720p]
  openexplain check  <project>
${LIGHT_USAGE}
${EXPLAIN_USAGE}
${VOICE_USAGE}
${SERVICE_USAGE.replace(/^/gm, "  ")}`;

/**
 * Installed (npm runs this file as JavaScript), the app keeps its projects,
 * cache and settings in the user's folders, wherever it is run from; in a
 * checkout, run from source, it keeps the repository's own (decision 065).
 * What the environment sets wins either way.
 */
const installed = !import.meta.url.endsWith(".ts");
if (installed)
  for (const [name, dir] of Object.entries(
    userDirs({ platform: process.platform, home: homedir(), env: process.env }),
  ))
    process.env[name] ||= dir;

/** Starts the app, as `npm start` does; it runs until stopped. */
const start = async (): Promise<void> => {
  if (process.env.ENV_FILE) await mkdir(dirname(process.env.ENV_FILE), { recursive: true });
  await import("../server/main.ts");
};

/** Thrown by `fail` and caught where the CLI starts: the exit code is already set. */
class CliExit extends Error {}

/**
 * Says what went wrong and ends the command with `code`. Not process.exit:
 * exiting at once, with the voice's ONNX threads still about, can abort the
 * process (exit code 134) as it shuts down; Node exits by itself instead.
 */
const fail = (lines: readonly string[], code: number): never => {
  for (const line of lines) console.error(line);
  process.exitCode = code;
  throw new CliExit();
};

const render = async (argv: readonly string[]): Promise<void> => {
  const args = parseRenderArgs(argv);
  if (!args.ok) fail([...formatErrors(args.errors), USAGE], 2);
  else {
    const dir = resolve(args.value.project);
    const synced = await syncFolder(dir);
    const project = synced.ok ? await loadProject(dir) : synced;
    if (!project.ok) fail([`${dir} is not a valid project:`, ...formatErrors(project.errors)], 1);
    else {
      const settings = renderSettings(args.value, project.value.config);
      const tts = voiceProvider({ cacheDir: cacheDir() });
      const voiced = await withNarration(dir, project.value, tts).catch(async (error: unknown) => {
        await tts.close?.();
        return fail([error instanceof Error ? error.message : String(error)], 1);
      });
      // The voice is done with: let its model go, so the render has its memory.
      await tts.close?.();
      const made = voiced.lines.filter((line) => !line.cached).length;
      if (voiced.lines.length > 0)
        console.log(
          `voice: ${voiced.lines.length} lines (${made} generated, ${voiced.lines.length - made} cached)`,
        );
      const shown = new Map<string, number>();
      const rendered = await renderProjectFolder({
        dir,
        project: voiced.project,
        lines: voiced.lines,
        settings,
        make: args.value.make,
        now: new Date(),
        onProgress: ({ theme, done, total }) => {
          // Progress comes every hundredth; a terminal needs only every tenth.
          const tenth = Math.floor((done / total) * 10);
          if (tenth > (shown.get(theme) ?? 0)) {
            shown.set(theme, tenth);
            console.log(`${theme}: ${tenth * 10}% (${done}/${total} frames)`);
          }
        },
      });
      for (const r of rendered)
        console.log(
          ("video" in r
            ? [
                `${r.theme}: ${r.video}`,
                r.clean,
                r.captions,
                r.poster,
                r.contactSheet,
                r.gif,
                r.card,
                r.diagramSvg,
                r.diagramPng,
                r.diagramMermaid,
                r.explainer,
                ...(r.audio ? [r.audio] : []),
              ]
            : [`${r.theme}: ${r.explainer}`]
          ).join("\n       "),
        );
      const [first] = rendered;
      if (first && "github" in first) console.log(`for GitHub: ${first.github}`);
      // Its files have arrived: a project folder moves to the Render gate, as one rendered in the app does (decision 078).
      if (await reachRender(dirname(dir), basename(dir), new Date()))
        console.log("The project is now at its Render gate.");
    }
  }
};

/**
 * Runs every check on a project, as the MCP check tool does, timed by its
 * voice (or by the estimate when the voice cannot be made), skipping those
 * a missing program or voice stops. Exits 1 when it finds problems, 2 when
 * it cannot check at all.
 */
const check = async (argv: readonly string[]): Promise<void> => {
  const args = parseCheckArgs(argv);
  if (!args.ok) return fail([...formatErrors(args.errors), USAGE], 2);
  const dir = resolve(args.value.project);
  const synced = await syncFolder(dir);
  const project = synced.ok ? await loadProject(dir) : synced;
  if (!project.ok)
    return fail([`${dir} is not a valid project:`, ...formatErrors(project.errors)], 2);
  const tts = voiceProvider({ cacheDir: cacheDir() });
  const voiced = await withNarration(dir, project.value, tts).then(
    (done) => ({ ...done, failed: false }),
    (error: unknown) => {
      const reason = error instanceof Error ? error.message : String(error);
      console.error(`${reason}; checking at the estimated timing`);
      return { project: project.value, lines: [], failed: true };
    },
  );
  // The voice is done with: let its model go.
  await tts.close?.();
  const skip = skippedChecks(await missingRenderTools(), { voiceFailed: voiced.failed });
  const report = await checkProjectFolder({
    dir,
    project: voiced.project,
    lines: voiced.lines,
    skip,
    now: new Date(),
  }).catch((error: unknown) => {
    const reason = error instanceof Error ? error.message : String(error);
    return fail([`the checks could not run: ${reason}`], 2);
  });
  for (const line of checkLines(report, join(dir, CHECK_REPORT))) console.log(line);
  // The story checks are advice: they are reported, but only the others fail the check.
  const failing = report.warnings.filter(
    (w) => !(STORY_CHECKS as readonly string[]).includes(w.check),
  );
  // Not process.exit, for the reason `fail` gives.
  if (failing.length > 0) process.exitCode = 1;
};

const [command, ...rest] = process.argv.slice(2);
try {
  if (command === "help" || command === "--help" || command === "-h") console.log(USAGE);
  else if (command === undefined || command === "start") await start();
  else if (isLight([command, ...rest]))
    process.exitCode = await runLight([command, ...rest], {
      cacheDir: cacheDir(),
      playerScript: fileURLToPath(new URL("../../dist/player/explain-player.js", import.meta.url)),
    });
  else if (command === "render") await render(rest);
  else if (command === "check") await check(rest);
  else if (command === "import" || command === "export") {
    const io = {
      projectsDir: resolve(process.env.PROJECTS_DIR ?? "projects"),
      now: () => new Date(),
      log: (line: string) => console.log(line),
      error: (line: string) => console.error(line),
    };
    process.exitCode = await (command === "import" ? importCommand : exportCommand)(rest, io);
  } else if (command === "voice")
    process.exitCode = await voiceCommand(rest, {
      cacheDir: cacheDir(),
      fetch,
      now: () => new Date(),
      log: (line) => console.log(line),
      error: (line) => console.error(line),
    });
  else if (command === "service")
    process.exitCode = await serviceCommand(rest, {
      platform: process.platform,
      home: homedir(),
      uid: process.getuid?.() ?? 0,
      node: process.execPath,
      npx:
        npxOf({ env: process.env, node: process.execPath, exists: existsSync }) ??
        join(dirname(process.execPath), "npx-cli.js"),
      write: async (file, contents) => {
        await mkdir(dirname(file), { recursive: true });
        await writeFile(file, contents);
      },
      remove: (file) => rm(file, { force: true }),
      exists: existsSync,
      run: ([file, ...args]) => spawnSync(file ?? "", args, { stdio: "inherit" }).status === 0,
      log: (line) => console.log(line),
      error: (line) => console.error(line),
    });
  else fail([`unknown command "${command}"`, USAGE], 2);
} catch (error) {
  if (!(error instanceof CliExit)) throw error;
}
