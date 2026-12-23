// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { pictureMarkdown } from "./picture-markdown.ts";

const drawn = (
  title: string,
  format: "landscape" | "vertical" = "landscape",
  explainerUrl?: string,
) => {
  const text = pictureMarkdown({ title, format, explainerUrl });
  const root = document.createElement("div");
  root.innerHTML = text;
  return { text, root };
};

describe("pictureMarkdown", () => {
  it("shows the picture of the reader's theme, and a still to one who turned motion off", () => {
    const { root } = drawn("Checkout");
    const sources = [...root.querySelectorAll("picture > source")].map((source) => [
      source.getAttribute("media"),
      source.getAttribute("srcset"),
    ]);
    // A browser takes the first that fits.
    expect(sources).toEqual([
      ["(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)", "scene-dark-still.svg"],
      ["(prefers-reduced-motion: reduce)", "scene-light-still.svg"],
      ["(prefers-color-scheme: dark)", "scene-dark.svg"],
    ]);
    const image = root.querySelector("picture > img");
    expect(image?.getAttribute("src")).toBe("scene-light.svg");
    expect(image?.getAttribute("alt")).toBe("Checkout, an animated explainer");
    expect(image?.hasAttribute("width")).toBe(false);
  });

  it("keeps a vertical picture from filling the page", () => {
    expect(drawn("Checkout", "vertical").root.querySelector("img")?.getAttribute("width")).toBe(
      "400",
    );
  });

  it("links the picture to the interactive page, when it has an address", () => {
    const explainerUrl = `https://example.com/a?b=1&copy=2"onclick="x`;
    const { text, root } = drawn("Checkout", "landscape", explainerUrl);
    const link = root.querySelector("a");
    expect(link?.getAttribute("href")).toBe(explainerUrl);
    expect(link?.hasAttribute("onclick")).toBe(false);
    expect(link?.querySelector("picture > img")).not.toBeNull();
    expect(text.trimEnd()).not.toMatch(/\n\s*\n/);
    expect(drawn("Checkout").root.querySelector("a")).toBeNull();
  });

  it("keeps a title with markup and blank lines as words, in one block of Markdown", () => {
    const { text, root } = drawn('"><script>x</script>\n\n# <b>Pay</b>');
    expect(root.querySelectorAll("script, b")).toHaveLength(0);
    expect(root.querySelector("img")?.getAttribute("alt")).toBe(
      '"><script>x</script> # <b>Pay</b>, an animated explainer',
    );
    expect(text.trimEnd()).not.toMatch(/\n\s*\n/);
  });
});
