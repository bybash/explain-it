// @vitest-environment jsdom
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { escaped, newWriter } from "./writing.ts";

const parsed = (markup: string) => new DOMParser().parseFromString(markup, "image/svg+xml");

describe("the picture's texts", () => {
  it("are read back as the same text, whatever they hold", () => {
    fc.assert(
      fc.property(fc.string({ unit: "grapheme" }), (text) => {
        const file = parsed(
          `<svg a="${escaped(text)}"><text>${newWriter().write(text)}</text></svg>`,
        );
        expect(file.querySelector("parsererror")).toBeNull();
        expect(file.querySelectorAll("*")).toHaveLength(2);
        return true;
      }),
    );
    const nasty = `</text><script>alert("1")</script><![CDATA[ & ' ]]>--><style>*{}</style>`;
    const file = parsed(
      `<svg a="${escaped(nasty)}"><text>${newWriter().write(nasty)}</text></svg>`,
    );
    expect(file.querySelector("text")?.textContent).toBe(nasty);
    expect(file.documentElement.getAttribute("a")).toBe(nasty);
    expect(file.querySelectorAll("*")).toHaveLength(2);
  });

  it("lose the characters that would stop the whole file from opening", () => {
    expect(escaped("a\u0000b\u0008c\uffffd\ud800e")).toBe("abcde");
    expect(escaped("a\tb\nc 👍 é")).toBe("a\tb\nc 👍 é");
  });

  it("remember each character once, for the font", () => {
    const writer = newWriter();
    writer.write("Log in");
    writer.write("in < out");
    expect(writer.characters()).toBe(" <Lginotu");
  });
});
