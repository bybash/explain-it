// The loader (14.1, decision 141): a docs site puts this small script on every
// page, and it fetches the player beside it only once a story is near the
// reader. Until then, and where the player cannot load, the story reads as text.
import { PLAYER_SCRIPT, PLAYER_TAG } from "./files.ts";

/** How far below or above the window a story may be when the player is fetched for it: about a screen. */
const NEAR = "800px";

const start = (player: string, nonce: string): void => {
  let fetching = false;
  const near = new IntersectionObserver(
    (stories) => {
      if (!fetching && stories.some((story) => story.isIntersecting)) fetchPlayer();
    },
    { rootMargin: NEAR },
  );
  // Observing one twice does nothing, so every story on the page can be named again.
  const findStories = () => {
    for (const story of document.querySelectorAll(PLAYER_TAG)) near.observe(story);
  };
  // A site that changes pages without loading adds its stories later.
  const changes = new MutationObserver(findStories);

  const fetchPlayer = () => {
    fetching = true;
    const script = document.createElement("script");
    script.src = player;
    // For a page whose content policy lets in only scripts that carry its word.
    if (nonce) script.nonce = nonce;
    script.addEventListener("load", () => {
      // The element is defined now, and starts every story itself.
      near.disconnect();
      changes.disconnect();
    });
    script.addEventListener("error", () => {
      // Tried again when a story next comes near.
      script.remove();
      fetching = false;
    });
    document.head.append(script);
  };

  changes.observe(document, { childList: true, subtree: true });
  findStories();
};

const here = document.currentScript;
if (!(here instanceof HTMLScriptElement && here.src))
  console.warn(
    "explAIn-it: load the loader with <script defer src>, not as a module, so it can find the player beside it",
  );
else if (!customElements.get(PLAYER_TAG)) start(new URL(PLAYER_SCRIPT, here.src).href, here.nonce);
