import { dirname, join } from "node:path";
import { LAUNCHER_PACKAGE } from "../schema/address.ts";
import type { Validated } from "../schema/errors.ts";
import { fail, ok } from "../schema/result.ts";

/** What starts explAIn-it at login (6.16, decision 081): the launcher, as `npx` runs it. */
const LABEL = "dev.explain-it";
const UNIT = "explain-it.service";
/**
 * How long a start that failed waits before trying again: offline at login,
 * or the port taken by another app, mends itself without a busy loop.
 */
const RETRY_SECONDS = 60;

/** Where the service runs: this machine's system, the user, and the node and npx to run it with. */
export type ServiceMachine = {
  readonly platform: string;
  readonly home: string;
  readonly uid: number;
  /** The node running this command, by its full path: a login has no shell's PATH. */
  readonly node: string;
  /** npm's npx, by its full path, beside that node. */
  readonly npx: string;
};

/** The file that starts the app at login, and the commands that start and stop it now. */
export type Service = {
  readonly file: string;
  readonly contents: string;
  /** Run before starting, each allowed to fail: the old one out, when there was one. */
  readonly prepare: readonly (readonly string[])[];
  readonly start: readonly (readonly string[])[];
  readonly stop: readonly (readonly string[])[];
};

const xml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** A systemd argument in double quotes, its own quotes and backslashes escaped. */
const quoted = (text: string) => `"${text.replace(/[\\"]/g, "\\$&")}"`;

/**
 * The PATH the service runs with: node's own folder first, so npx and the app
 * find the node they were installed with, then the system's.
 */
const pathFor = (node: string) => `${dirname(node)}:/usr/bin:/bin`;

/**
 * How this machine starts explAIn-it at login: a launchd agent on macOS, a
 * systemd user unit on Linux. Each runs `npx -y openexplain` with the
 * node and npx this command ran with, so a new version is taken at login.
 */
export const serviceFor = (machine: ServiceMachine): Validated<Service> => {
  const { platform, home, uid, node, npx } = machine;
  const args = [node, npx, "-y", LAUNCHER_PACKAGE];
  if (platform === "darwin") {
    const file = join(home, "Library", "LaunchAgents", `${LABEL}.plist`);
    const log = join(home, "Library", "Logs", "explain-it.log");
    const contents = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array>
${args.map((arg) => `    <string>${xml(arg)}</string>`).join("\n")}
  </array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key>
    <string>${xml(pathFor(node))}</string>
  </dict>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <dict>
    <key>SuccessfulExit</key>
    <false/>
  </dict>
  <key>ThrottleInterval</key>
  <integer>${RETRY_SECONDS}</integer>
  <key>StandardOutPath</key>
  <string>${xml(log)}</string>
  <key>StandardErrorPath</key>
  <string>${xml(log)}</string>
</dict>
</plist>
`;
    const target = `gui/${uid}`;
    return ok({
      file,
      contents,
      // Out first, so installing again starts it again; out fails when it was not in.
      prepare: [["launchctl", "bootout", target, file]],
      start: [["launchctl", "bootstrap", target, file]],
      stop: [["launchctl", "bootout", target, file]],
    });
  }
  if (platform === "linux") {
    const file = join(home, ".config", "systemd", "user", UNIT);
    const contents = `[Unit]
Description=explAIn-it, the explainer video app

[Service]
ExecStart=${quoted(node)} ${quoted(npx)} -y ${LAUNCHER_PACKAGE}
Environment=${quoted(`PATH=${pathFor(node)}`)}
Restart=on-failure
RestartSec=${RETRY_SECONDS}

[Install]
WantedBy=default.target
`;
    return ok({
      file,
      contents,
      prepare: [],
      start: [
        ["systemctl", "--user", "daemon-reload"],
        ["systemctl", "--user", "enable", "--now", UNIT],
      ],
      stop: [["systemctl", "--user", "disable", "--now", UNIT]],
    });
  }
  return fail([
    {
      path: "platform",
      message: `explAIn-it starts at login on macOS and Linux, not ${platform}: on Windows, the Docker line in the README keeps it running`,
    },
  ]);
};

/** What `openexplain service` works with: the machine, and the file and process work it does. */
export type ServiceDeps = ServiceMachine & {
  readonly write: (file: string, contents: string) => Promise<void>;
  readonly remove: (file: string) => Promise<void>;
  readonly exists: (file: string) => boolean;
  /** Runs a command; false when it failed. */
  readonly run: (command: readonly string[]) => boolean;
  readonly log: (line: string) => void;
  readonly error: (line: string) => void;
};

export const SERVICE_USAGE = `openexplain service install     start explAIn-it at login, and now
openexplain service uninstall   stop starting it at login, and stop it now`;

/** `openexplain service install|uninstall`; the exit code. */
export const serviceCommand = async (
  args: readonly string[],
  deps: ServiceDeps,
): Promise<number> => {
  const [what] = args;
  if (what !== "install" && what !== "uninstall") {
    deps.error(`unknown service command "${what ?? ""}"`);
    deps.error(SERVICE_USAGE);
    return 2;
  }
  const service = serviceFor(deps);
  if (!service.ok) {
    for (const e of service.errors) deps.error(e.message);
    return 1;
  }
  const { file, contents, prepare, start, stop } = service.value;
  if (what === "uninstall") {
    // Stopping one that is not running fails, and is no reason not to remove it.
    for (const command of stop) deps.run(command);
    await deps.remove(file);
    deps.log(`explAIn-it no longer starts at login (removed ${file}).`);
    return 0;
  }
  if (!deps.exists(deps.npx)) {
    deps.error(
      `npx is not beside this node (${deps.npx}), so a login could not start explAIn-it. Run this with the node npm installed with.`,
    );
    return 1;
  }
  await deps.write(file, contents);
  // Each may fail, as stopping one that is not running does.
  for (const command of prepare) deps.run(command);
  for (const command of start)
    if (!deps.run(command)) {
      deps.error(`could not start it: ${command.join(" ")} failed. The file is at ${file}.`);
      return 1;
    }
  deps.log(`explAIn-it now starts at login, and is starting: ${file}`);
  deps.log("It takes the newest version each time. To stop that: openexplain service uninstall");
  return 0;
};

/** Where Homebrew links npm, whose node runs from its own folder in the Cellar. */
const HOMEBREW_NPM = ["/opt/homebrew/lib", "/usr/local/lib"];

/**
 * npm's npx for the service to run: beside the npm that ran this command
 * (npx sets `npm_execpath`), else beside node as npm installs itself with
 * it, else where Homebrew links it. None when it is in none of those.
 */
export const npxOf = ({
  env,
  node,
  exists,
}: {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly node: string;
  readonly exists: (file: string) => boolean;
}): string | undefined => {
  const npx = (npmBin: string) => join(npmBin, "npx-cli.js");
  const candidates = [
    ...(env.npm_execpath ? [npx(dirname(env.npm_execpath))] : []),
    npx(join(dirname(node), "..", "lib", "node_modules", "npm", "bin")),
    ...HOMEBREW_NPM.map((lib) => npx(join(lib, "node_modules", "npm", "bin"))),
  ];
  return candidates.find(exists);
};
