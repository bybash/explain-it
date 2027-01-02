import MarkdownIt from "markdown-it";
import rehypeStringify from "rehype-stringify";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { markdownToHtml, mdxToJs } from "satteri";
import { unified } from "unified";
import { describe, expect, it } from "vitest";
import { VERSION } from "../version.ts";
import { markdownItExplainIt } from "./markdown-it.ts";
import { remarkExplainIt } from "./remark.ts";
import { satteriExplainIt } from "./satteri.ts";
import { isStory, loaderScript } from "./story.ts";

/** With what each engine could spoil: HTML, quotes and dashes it prettifies, braces, and lines that start with spaces. */
const STORY = `title: Checkout & <b>pay</b>

Web app: service
  about: Takes {{ money }} and {braces}

# Paying
- The shopper pays -- now.
  "What happens when you press 'Pay'...?"
  Shopper -> Web app: Order`;
const fenced = (info: string, indent = "") =>
  [`\`\`\`${info}`, ...STORY.split("\n"), "```"]
    .map((line) => (line ? indent + line : line))
    .join("\n");

const ENGINES: Readonly<Record<string, (markdown: string) => string>> = {
  "remark (Docusaurus)": (markdown) =>
    String(
      unified()
        .use(remarkParse)
        .use(remarkExplainIt)
        .use(remarkRehype)
        .use(rehypeStringify)
        .processSync(markdown),
    ),
  "Sätteri (Astro, Starlight)": (markdown) =>
    String(
      markdownToHtml(markdown, {
        mdastPlugins: [satteriExplainIt],
        // On in Astro: it must leave a story's quotes alone.
        features: { smartPunctuation: true },
      }).html,
    ),
  "markdown-it (VitePress, VS Code)": (markdown) =>
    new MarkdownIt({ typographer: true }).use(markdownItExplainIt).render(markdown),
};

/** What the browser would hand each player: the element's text. */
const storiesIn = (html: string): string[] =>
  [...html.matchAll(/<explain-it-player[^>]*>([\s\S]*?)<\/explain-it-player>/g)].map((m) =>
    (m[1] ?? "")
      .replace(/<[^>]*>/g, "")
      .replace(/&(?:lt|#x3C);/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&(?:amp|#x26);/g, "&")
      .trimEnd(),
  );

describe.each(Object.entries(ENGINES))("an explain-it block in %s (14.1b)", (_, render) => {
  it("becomes a player with the story as it was written", () => {
    expect(storiesIn(render(`# Docs\n\n${fenced("explain-it")}\n\nAfter.`))).toEqual([STORY]);
  });

  it("does so in a list and a quote too, and with more after its name", () => {
    const list = `- A list:\n\n${fenced('explain-it title="Pay"', "  ")}`;
    const quote = fenced("explain-it").replace(/^/gm, "> ");
    expect(storiesIn(render(`${list}\n\n${quote}`))).toEqual([STORY, STORY]);
  });

  it("leaves every other block to the site", () => {
    const html = render("```explain\nEXPLAIN SELECT 1\n```\n\n```js\n1\n```\n\n```\nplain\n```");
    expect(html).not.toContain("explain-it-player");
    expect(html.match(/<pre>/g)).toHaveLength(3);
  });

  it("gives an empty block a player, which says it is empty", () => {
    expect(storiesIn(render("```explain-it\n```"))).toEqual([""]);
  });
});

it("plays in MDX, where a story's braces are words and not code", () => {
  const { code } = mdxToJs(fenced("explain-it"), { mdastPlugins: [satteriExplainIt] });
  expect(code).toContain(JSON.stringify(STORY));
});

it("keeps a markdown-it site's own fences, however it draws them", () => {
  const md = new MarkdownIt();
  md.renderer.rules.fence = () => "<p>the site's</p>";
  md.use(markdownItExplainIt);
  expect(md.render("```js\n1\n```")).toBe("<p>the site's</p>");
});

it("takes only the format's own name", () => {
  for (const name of ["explain-it", " explain-it ", "explain-it title"])
    expect(isStory(name)).toBe(true);
  for (const name of ["explain", "explain-item", "", null, undefined])
    expect(isStory(name)).toBe(false);
});

it("names the loader of its own version", () => {
  expect(loaderScript).toEqual({
    src: `https://cdn.jsdelivr.net/npm/@openexplain/player@${VERSION}/explain-loader.js`,
    defer: true,
  });
});
