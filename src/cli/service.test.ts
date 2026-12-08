import { describe, expect, it } from "vitest";
import { npxOf, serviceCommand, serviceFor } from "./service.ts";

const mac = {
  platform: "darwin",
  home: "/Users/me",
  node: "/opt/node/bin/node",
  uid: 501,
} as const;
const linux = {
  platform: "linux",
  home: "/home/me",
  node: "/usr/local/bin/node",
  uid: 1000,
} as const;
const NPX = "/opt/node/lib/node_modules/npm/bin/npx-cli.js";

describe("serviceFor", () => {
  it("starts explAIn-it at login on macOS, with launchd, logging to the user's Logs", () => {
    const service = serviceFor({ ...mac, npx: NPX });
    if (!service.ok) throw new Error(service.errors[0]?.message);
    const { file, contents, prepare, start, stop } = service.value;
    expect(file).toBe("/Users/me/Library/LaunchAgents/com.bybash.explain-it.plist");
    expect(contents).toContain("<string>/opt/node/bin/node</string>");
    expect(contents).toContain(`<string>${NPX}</string>`);
    expect(contents).toContain("<string>@bybash/explain-it</string>");
    expect(contents).toContain("<key>RunAtLoad</key>");
    expect(contents).toContain("/Users/me/Library/Logs/explain-it.log");
    expect(contents).toContain("<string>/opt/node/bin:/usr/bin:/bin</string>");
    // Out first, so installing again starts it again rather than failing as loaded.
    expect(prepare).toEqual([["launchctl", "bootout", "gui/501", file]]);
    expect(start).toEqual([["launchctl", "bootstrap", "gui/501", file]]);
    // Up again within a minute when a start fails: offline at login, or the port taken.
    expect(contents).toContain("<key>SuccessfulExit</key>");
    expect(contents).toContain("<integer>60</integer>");
    expect(stop).toEqual([["launchctl", "bootout", "gui/501", file]]);
  });

  it("starts it at login on Linux, with a systemd user unit", () => {
    const service = serviceFor({ ...linux, npx: "/usr/local/lib/node_modules/npm/bin/npx-cli.js" });
    if (!service.ok) throw new Error(service.errors[0]?.message);
    const { file, contents, start, stop } = service.value;
    expect(file).toBe("/home/me/.config/systemd/user/explain-it.service");
    expect(contents).toContain(
      'ExecStart="/usr/local/bin/node" "/usr/local/lib/node_modules/npm/bin/npx-cli.js" -y @bybash/explain-it',
    );
    expect(contents).toContain("WantedBy=default.target");
    expect(contents).toContain("RestartSec=60");
    expect(start).toEqual([
      ["systemctl", "--user", "daemon-reload"],
      ["systemctl", "--user", "enable", "--now", "explain-it.service"],
    ]);
    expect(stop).toEqual([["systemctl", "--user", "disable", "--now", "explain-it.service"]]);
  });

  it("escapes what a path could break the file with", () => {
    const service = serviceFor({ ...mac, home: "/Users/a&b", npx: NPX });
    expect(service.ok && service.value.contents).toContain("/Users/a&amp;b/Library/Logs");
  });

  it("says where there is no service to install: Windows runs Docker", () => {
    const service = serviceFor({ ...mac, platform: "win32", npx: NPX });
    expect(service.ok).toBe(false);
  });
});

describe("serviceCommand", () => {
  const fakes = () => {
    const done: string[] = [];
    return {
      done,
      deps: {
        ...mac,
        npx: NPX,
        write: async (file: string) => void done.push(`write ${file}`),
        remove: async (file: string) => void done.push(`remove ${file}`),
        exists: (file: string) => file === NPX,
        run: (command: readonly string[]) => {
          done.push(command.join(" "));
          return true;
        },
        log: (line: string) => void done.push(line),
        error: (line: string) => void done.push(`error: ${line}`),
      },
    };
  };

  it("installs: writes the file, starts it, and says how to undo it", async () => {
    const { done, deps } = fakes();
    expect(await serviceCommand(["install"], deps)).toBe(0);
    expect(done[0]).toMatch(/^write .*com\.bybash\.explain-it\.plist$/);
    expect(done).toContain(
      `launchctl bootstrap gui/501 ${mac.home}/Library/LaunchAgents/com.bybash.explain-it.plist`,
    );
    expect(done.at(-1)).toContain("explain-it service uninstall");
  });

  it("uninstalls: stops it and removes the file", async () => {
    const { done, deps } = fakes();
    expect(await serviceCommand(["uninstall"], deps)).toBe(0);
    expect(done[0]).toMatch(/^launchctl bootout /);
    expect(done[1]).toMatch(/^remove /);
  });

  it("names a command it does not know", async () => {
    const { done, deps } = fakes();
    expect(await serviceCommand(["restart"], deps)).toBe(2);
    expect(done[0]).toMatch(/^error: /);
  });

  it("writes nothing where npx is not beside node, as a login could not start it", async () => {
    const { done, deps } = fakes();
    expect(await serviceCommand(["install"], { ...deps, npx: "/nowhere/npx-cli.js" })).toBe(1);
    expect(done).toEqual([expect.stringMatching(/^error: npx is not beside this node/)]);
  });

  it("goes on when stopping the old one first fails, as there was none", async () => {
    const { done, deps } = fakes();
    const run = (command: readonly string[]) => {
      done.push(command.join(" "));
      return command[1] !== "bootout";
    };
    expect(await serviceCommand(["install"], { ...deps, run })).toBe(0);
  });
});

describe("npxOf", () => {
  it("takes npx beside the npm that ran this, else beside node, else where Homebrew keeps it", () => {
    const exists = (file: string) => file.startsWith("/found/");
    expect(
      npxOf({
        env: { npm_execpath: "/found/npm/bin/npm-cli.js" },
        node: "/opt/node/bin/node",
        exists,
      }),
    ).toBe("/found/npm/bin/npx-cli.js");
    expect(npxOf({ env: {}, node: "/nowhere/bin/node", exists })).toBeUndefined();
    expect(
      npxOf({
        env: {},
        node: "/opt/homebrew/Cellar/node/24.1.0/bin/node",
        exists: (f) => f === "/opt/homebrew/lib/node_modules/npm/bin/npx-cli.js",
      }),
    ).toBe("/opt/homebrew/lib/node_modules/npm/bin/npx-cli.js");
  });
});
