import { escapeHtml, inJson, inScript } from "../share/html.ts";

export type StoryPage = {
  readonly title: string;
  readonly text: string;
  /** The player package's script. */
  readonly player: string;
  /** Where "Make your own from this" opens. */
  readonly app: string;
  /** Whether the page loads itself again when its file changes (`play --watch`). */
  readonly live?: boolean;
};

/** Says that a page is ours, so `play --out` may write over it. */
export const PAGE_MARK = '<meta name="generator" content="openexplain play">';

const RELOAD = 'new EventSource("changes").onmessage = () => location.reload();';

/**
 * A story as one HTML file that holds the player: it opens from a file,
 * offline, and fetches nothing. The text goes in as a string, not as HTML,
 * so whatever it says stays text; one that does not read says why in the player.
 */
export const storyPage = ({ title, text, player, app, live }: StoryPage): string => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${PAGE_MARK}
<title>${escapeHtml(title)}</title>
<style>
body { margin: 0; color-scheme: light dark; background: Canvas; }
explain-it-player { display: block; max-width: 1280px; margin: 0 auto; padding: 16px; box-sizing: border-box; }
</style>
</head>
<body>
<explain-it-player></explain-it-player>
<script>${inScript(player)}</script>
<script>
ExplainIt.mount(document.querySelector("explain-it-player"), ${inJson(text)}, ${inJson(app)}).catch(() => {});
${live ? RELOAD : ""}
</script>
</body>
</html>
`;
