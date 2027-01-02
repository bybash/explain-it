import { MCP_APPS } from "../schema/mcp-apps.ts";
import { STORY_APP, STORY_TITLE } from "../schema/story-mcp.ts";
import { escapeHtml, inJson, inScript } from "../share/html.ts";

/**
 * The player as a chat draws it (20.8, decision 139), with no story in it
 * yet. It greets the host, then plays the story from whichever comes first:
 * the tool's arguments, its result's `_meta`, or, where a host passes on
 * neither (as Cursor may), the server's resource, by the id in the result's
 * text. It fetches nothing else, and tells the host its height.
 */
export const chatPage = ({
  player,
  app,
}: {
  readonly player: string;
  readonly app: string;
}): string => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(STORY_TITLE)}</title>
<style>
body { margin: 0; color-scheme: light dark; font: 14px system-ui, sans-serif; }
explain-it-player { display: block; }
p { margin: 0; padding: 12px; }
</style>
</head>
<body>
<explain-it-player></explain-it-player>
<p hidden></p>
<script>${inScript(player)}</script>
<script>
(() => {
  const PROTOCOL = ${inJson(MCP_APPS)};
  const STORY = ${inJson(STORY_APP)};
  const words = document.querySelector("p");
  const waiting = new Map();
  let lastId = 0;
  let playing = false;
  const post = (message) => parent.postMessage({ jsonrpc: "2.0", ...message }, "*");
  const ask = (method, params) =>
    new Promise((done) => {
      const id = ++lastId;
      waiting.set(id, done);
      setTimeout(() => waiting.delete(id) && done({}), 30000);
      post({ id, method, params });
    });
  const play = (story) => {
    if (playing || typeof story !== "string") return playing;
    playing = true;
    words.hidden = true;
    // A story that does not read says where it is wrong, in the player.
    ExplainIt.mount(document.querySelector("explain-it-player"), story, ${inJson(app)}).catch(() => {});
    return true;
  };
  const say = (text) => {
    if (playing) return;
    words.textContent = text;
    words.hidden = false;
  };
  const idIn = (result) => {
    try {
      return JSON.parse(result.content[0].text).id;
    } catch {
      return undefined;
    }
  };
  const fromResult = async (result) => {
    if (playing || play(result?._meta?.[STORY.metaKey])) return;
    const id = idIn(result);
    const answer = id ? await ask("resources/read", { uri: STORY.storyUri + id }) : {};
    if (!play(answer.result?.contents?.[0]?.text))
      say(result?.isError ? "The story does not read yet." : "This chat did not pass the story on. Save it as a .explain file and play that.");
  };
  addEventListener("message", ({ source, data }) => {
    if (source !== parent || data?.jsonrpc !== "2.0") return;
    if (data.method === undefined) {
      const done = waiting.get(data.id);
      waiting.delete(data.id);
      done?.(data);
    } else if (data.method === PROTOCOL.toolInput) play(data.params?.arguments?.story);
    else if (data.method === PROTOCOL.toolResult) fromResult(data.params);
    else if (data.method === PROTOCOL.toolCancelled) say("This was cancelled.");
    // A ping, or the notice before the host takes the page away.
    else if (data.id !== undefined) post({ id: data.id, result: {} });
  });
  ask(PROTOCOL.initialize, {
    appInfo: { name: "openexplain", version: "1" },
    appCapabilities: { availableDisplayModes: ["inline"] },
    protocolVersion: PROTOCOL.protocolVersion,
  }).then(({ result }) => {
    if (!result) return say("This chat did not answer the player.");
    post({ method: PROTOCOL.initialized, params: {} });
    let last = "";
    const report = () => {
      const { width, height } = document.documentElement.getBoundingClientRect();
      const size = { width: Math.ceil(width), height: Math.ceil(height) };
      const now = size.width + "x" + size.height;
      if (now !== last) post({ method: PROTOCOL.sizeChanged, params: size });
      last = now;
    };
    new ResizeObserver(report).observe(document.documentElement);
    report();
  });
})();
</script>
</body>
</html>
`;
