import type { NodeShape } from "../iso/scene.ts";

type CaptionNode = Pick<NodeShape, "label" | "category">;

export type CaptionWriter = (parent: HTMLElement, text: string) => void;

const normalizedName = (s: string) => s.normalize().toLowerCase().replaceAll("i\u0307", "i");

/** Match whole words in the original caption. Keep punctuation in names such as C++
 * and prefer the longest phrase, even when its colour is ambiguous. */
export const captionWriter = (nodes: readonly CaptionNode[]): CaptionWriter => {
  const colours = new Map<string, string | undefined>();
  for (const node of nodes) {
    const name = normalizedName(node.label);
    colours.set(name, colours.has(name) ? undefined : node.category);
  }
  const longest = Math.max(0, ...[...colours.keys()].map((s) => s.length));
  return (parent: HTMLElement, text: string) => {
    parent.replaceChildren();
    const words = text.match(/[\p{L}\p{N}\p{M}_]+|[^\p{L}\p{N}\p{M}_]/gu) ?? [];
    let plain = "";
    for (let i = 0; i < words.length; ) {
      let end = i + 1,
        phrase = "",
        category: string | undefined;
      for (let j = i; j < words.length; j++) {
        phrase += words[j];
        const name = normalizedName(phrase);
        if (name.length > longest) break;
        if (colours.has(name)) {
          end = j + 1;
          category = colours.get(name);
        }
      }
      const original = words.slice(i, end).join("");
      if (category) {
        if (plain) parent.append(plain);
        plain = "";
        const span = document.createElement("span");
        span.style.color = `var(--mention-${category})`;
        span.textContent = original;
        parent.append(span);
      } else plain += original;
      i = end;
    }
    if (plain) parent.append(plain);
  };
};
