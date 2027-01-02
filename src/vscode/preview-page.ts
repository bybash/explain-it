import { PLAYER_TAG } from "../player/files.ts";
import { escapeHtml, inJson } from "../share/html.ts";

/** What the page is sent: a story that reads, or what stands in its way, which leaves the last one playing. */
export type ToPage = { readonly story: string } | { readonly mistake: string };
/** What the page sends: that it listens, or an address the reader chose to open. */
export type FromPage = { readonly ready: true } | { readonly open: string };

/**
 * The preview beside a `.explain` file (14.6). Each change is drawn out of
 * sight first, on the step the last one stood on, then takes its place, so
 * the picture does not blink while its author writes.
 */
export const previewPage = ({
  title,
  player,
  source,
  nonce,
  app,
}: {
  readonly title: string;
  /** The player's script, and where its files are served from, as this webview may ask for them. */
  readonly player: string;
  readonly source: string;
  readonly nonce: string;
  /** Where "Make your own from this" opens. */
  readonly app: string;
}): string => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${source} data: blob:; style-src 'unsafe-inline'; font-src ${source} data:; script-src 'nonce-${nonce}'">
<title>${escapeHtml(title)}</title>
<style>
body { margin: 0; padding: 12px; }
${PLAYER_TAG} { display: block; }
.next { position: absolute; inset: 12px 12px auto; visibility: hidden; }
p { margin: 0 0 12px; padding: 8px 12px; border-left: 3px solid var(--vscode-editorError-foreground); }
</style>
</head>
<body>
<p role="status" hidden></p>
<script nonce="${nonce}" src="${escapeHtml(player)}"></script>
<script nonce="${nonce}">
(() => {
  const vscode = acquireVsCodeApi();
  const words = document.querySelector("p");
  const say = (text) => { words.textContent = text; words.hidden = text === ""; };
  // A webview opens no window of its own.
  window.open = (address) => { vscode.postMessage({ open: String(address) }); return null; };
  let shown;
  let latest = 0;
  const play = async (story) => {
    const turn = ++latest;
    const next = document.createElement("${PLAYER_TAG}");
    next.className = "next";
    if (shown?.dataset.step) next.setAttribute("step", shown.dataset.step);
    document.body.append(next);
    let failed;
    try {
      await ExplainIt.mount(next, story, ${inJson(app)});
    } catch (error) {
      failed = error instanceof Error ? error.message : String(error);
    }
    // Another change came while this one was drawn.
    if (turn !== latest) return next.remove();
    // It reads, so nothing is underlined, but cannot play: one with no step yet. The last one stays.
    if (failed !== undefined) { next.remove(); return say(failed); }
    shown?.remove();
    next.className = "";
    shown = next;
    say("");
  };
  addEventListener("message", ({ data }) => {
    if (typeof data?.story === "string") play(data.story);
    else if (typeof data?.mistake === "string") { latest += 1; say(data.mistake); }
  });
  vscode.postMessage({ ready: true });
})();
</script>
</body>
</html>
`;
