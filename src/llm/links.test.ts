import { describe, expect, it } from "vitest";
import { addedAddresses, addressesIn, chosenLink, safeLinksIn, untypedAddresses } from "./links.ts";

const RLO = String.fromCodePoint(0x202e);
const ZERO_WIDTH = String.fromCodePoint(0x200b);

describe("safeLinksIn", () => {
  it.each([
    ["See https://example.com/guide.", "https://example.com/guide"],
    ["(https://example.com/a?b=c#d)", "https://example.com/a?b=c#d"],
    [
      "It is at https://en.wikipedia.org/wiki/Attention_(machine_learning)!",
      "https://en.wikipedia.org/wiki/Attention_(machine_learning)",
    ],
    ['take them to "https://example.com/Guide/"', "https://example.com/Guide/"],
    ["(see https://example.com/x_(y))", "https://example.com/x_(y)"],
    // People leave the scheme out; the card needs one.
    ["send them to example.com/blog please", "https://example.com/blog"],
    ["end on www.example.com", "https://www.example.com"],
    ["the site is example.com.", "https://example.com"],
  ])("finds the link the user typed in %j", (request, link) => {
    expect(safeLinksIn(request)).toEqual([link]);
  });

  it.each([
    ["a sign-in part that hides the real site", "https://google.com@evil.example/x"],
    ["an empty sign-in part", "https://@evil.example/x"],
    ["a sign-in part with no scheme", "google.com@evil.example/x"],
    ["letters that only look Latin", "https://аpple.com/login"],
    ["a punycode domain", "https://xn--pple-43d.com/login"],
    ["a local name", "https://localhost/admin"],
    ["a name on the local network", "https://router.local/admin"],
    ["a numeric address", "https://127.0.0.1/admin"],
    ["a numeric address written as one number", "https://2130706433/admin"],
    ["an IPv6 address", "https://[::1]/admin"],
    ["a port of its own", "https://example.com:8443/"],
    ["plain http", "http://example.com/"],
    ["another scheme", "javascript:alert(1)"],
    ["a backslash, which browsers read as a slash", "https://example.com\\@evil.example/"],
    ["text that runs backwards", `https://example.com/${RLO}gpj.exe`],
    ["a character nobody can see", `https://example.com/${ZERO_WIDTH}a`],
    ["a name that is not one", "https://-a.com/"],
    ["a library's name", "Node.js"],
    ["a file's name", "README.md"],
    ["more than a card holds", `https://example.com/${"a".repeat(200)}`],
    ["a site inside a refused address", "http://example.com/?next=evil.example"],
    ["the site of an email address", "jo.smith@example.com"],
  ])("never offers %s", (_what, link) => {
    expect(safeLinksIn(`Send them to ${link} at the end`)).toEqual([]);
  });
});

describe("chosenLink", () => {
  const typed = "Send them to https://example.com/Guide/ or docs.example.com/start.";

  it.each([
    ["https://example.com/Guide/", "https://example.com/Guide/"],
    ["https://EXAMPLE.com/Guide", "https://example.com/Guide/"],
    ["https://docs.example.com/start", "https://docs.example.com/start"],
  ])("gives the user's own words for %s", (link, expected) => {
    expect(chosenLink(link, typed)).toBe(expected);
  });

  it.each([
    "https://evil.example/",
    "https://example.com/guide/",
    "https://example.com/Guide/more",
    "https://example.com.evil.example/Guide/",
    "https://evil.example/https://example.com/Guide/",
  ])("gives nothing for %s, which the user did not type", (link) => {
    expect(chosenLink(link, typed)).toBeUndefined();
  });
});

describe("untypedAddresses", () => {
  it("names each address in a draft the user did not type, by its place", () => {
    const draft = {
      scenes: [
        {
          title: "Read www.evil.example",
          beats: [
            { caption: "Call https://api.example.com/v1", say: "Go to evil.example/win now." },
            { caption: "Built with Node.js and Socket.io, and/or package.json", say: "Easy." },
          ],
        },
      ],
    };
    expect(untypedAddresses(draft, "We call https://api.example.com/v1 first.")).toEqual([
      { path: "scenes[0].title", address: "www.evil.example" },
      { path: "scenes[0].beats[0].say", address: "evil.example/win" },
    ]);
  });

  it("allows what the user typed, even an address that is not safe for a card", () => {
    expect(
      untypedAddresses({ say: "It opens http://localhost:3000/." }, "Open http://localhost:3000/"),
    ).toEqual([]);
  });

  it("finds an address with hidden characters or look-alike letters", () => {
    const hidden = `https://exa${ZERO_WIDTH}mple.com/x`;
    expect(untypedAddresses({ a: hidden, b: "www.аpple.com" }, "").map((f) => f.path)).toEqual([
      "a",
      "b",
    ]);
  });
});

describe("addressesIn", () => {
  it.each([
    "Visit evil.com today",
    "Visit EVIL.COM.",
    "evil.com/win",
    "evil.com?x=1",
    "evil.com:8080/x",
    "//evil.com/p",
    "bit.ly/3xYz",
    "ftp://evil.example/x",
    "http://1.2.3.4/admin",
    `evil.com${ZERO_WIDTH}/x`,
    "evil。com/x",
  ])("finds the one in %j", (text) => {
    expect(addressesIn(text)).toHaveLength(1);
  });

  // A draft that keeps an address is refused, so ordinary words must never look like one.
  it.each([
    "TCP/IP, v1.2/beta, e.g. this and/or that. Then 3/4 done...",
    "Node.js/Express, Next.js/React, Socket.io and ASP.NET/Core",
    "console.log/error, Math.floor/ceil, res.send/res.json, user.id/email",
    "app.ts/index.ts, package.json/lock, README.md/Install, main.py/run.sh",
    "POST /api/v1/login, on 12.05.2026/13.05.2026, from ana@example.com",
    "It ends here.Then it starts again.",
  ])("finds none in %j", (text) => {
    expect(addressesIn(text)).toEqual([]);
  });

  it.each([
    ["punctuation", `https://example.com/${"!".repeat(100_000)}a${"!".repeat(100_000)}`],
    ["brackets", `https://example.com/${")".repeat(100_000)}`],
    ["dots", "a.".repeat(100_000)],
    ["slashes", "a.b/".repeat(50_000)],
  ])("reads very long %s at once", (_what, text) => {
    const start = performance.now();
    addressesIn(text);
    expect(performance.now() - start).toBeLessThan(500);
  });
});

describe("addedAddresses (decision 125)", () => {
  const added = (before: string, after: string, typed = "") =>
    addedAddresses({ link: before }, { link: after }, typed).length > 0;

  it.each([
    ["https://example.com/guide", "https://example.com/guide"],
    ["https://example.com/guide?a=1", "example.com/guide"],
    ["https://example.com/guide", "example.com"],
  ])("keeps %j, or its start as %j", (before, after) => {
    expect(added(before, after)).toBe(false);
  });

  it.each([
    // Part of a site's name is another site.
    ["https://www.mybank.com", "https://bank.com"],
    ["https://github.com/acme/repo", "https://hub.com/acme/repo"],
    ["https://example.computer/a", "https://example.com"],
    ["https://example.com.evil.net/a", "https://example.com"],
    ["https://example.com/?to=evil.com", "https://evil.com"],
    ["https://example.com/guide", "https://example.com/other"],
    // Letters and marks that only look like nothing, or like plain ones.
    ["", "ｅｖｉｌ.ｃｏｍ"],
    ["", `evil${String.fromCodePoint(0x034f)}.com`],
    ["", `evil${String.fromCodePoint(0xfe0f)}.com`],
  ])("with %j there, does not let in %j", (before, after) => {
    expect(added(before, after)).toBe(true);
  });

  it("lets in what the user typed", () => {
    expect(added("", "https://example.com/guide", "End on https://example.com/guide.")).toBe(false);
  });
});
