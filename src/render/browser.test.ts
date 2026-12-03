import { describe, expect, it } from "vitest";
import { launchChromium } from "./browser.ts";

type How = { readonly executablePath: string } | { readonly channel: "chrome" };

/** A launcher that starts only the browsers named, and remembers what it was asked. */
const launcher = (works: (how: How) => boolean) => {
  const asked: How[] = [];
  const launch = async (how: How) => {
    asked.push(how);
    if (!works(how)) throw new Error("Chromium distribution 'chrome' is not found");
    return { how };
  };
  return { asked, launch };
};

const isChrome = (how: How) => "channel" in how;

describe("which browser renders", () => {
  it("is the one CHROME_PATH names, when set", async () => {
    const { asked, launch } = launcher(() => true);
    const shell = async () => "/never";
    await launchChromium({ chromePath: "/opt/chromium", launch, shell });
    expect(asked).toEqual([{ executablePath: "/opt/chromium" }]);
  });

  it("is the installed Chrome, with nothing downloaded", async () => {
    const { asked, launch } = launcher(isChrome);
    let installed = false;
    const shell = async () => {
      installed = true;
      return "/cache/headless-shell";
    };
    await launchChromium({ launch, shell });
    expect(asked).toEqual([{ channel: "chrome" }]);
    expect(installed).toBe(false);
  });

  it("is Chrome's headless shell, fetched once, where there is no Chrome", async () => {
    const { asked, launch } = launcher((how) => !isChrome(how));
    const shell = async () => "/cache/headless-shell";
    await launchChromium({ launch, shell });
    expect(asked).toEqual([{ channel: "chrome" }, { executablePath: "/cache/headless-shell" }]);
  });

  it("is not passed over when Chrome is there but fails: its own error says why", async () => {
    let installed = false;
    const launch = async (how: How) => {
      if (isChrome(how)) throw new Error("Target page, context or browser has been closed");
      return { how };
    };
    const shell = async () => {
      installed = true;
      return "/cache/headless-shell";
    };
    await expect(launchChromium({ launch, shell })).rejects.toThrow(/has been closed/);
    expect(installed).toBe(false);
  });

  it("says why neither could start", async () => {
    const { launch } = launcher(() => false);
    const shell = async () => {
      throw new Error("no network");
    };
    await expect(launchChromium({ launch, shell })).rejects.toThrow(
      /no Chrome \(.*not found\), and Chrome's headless shell could not be installed: no network/,
    );
  });
});
