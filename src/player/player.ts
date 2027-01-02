// The player package's script (12.1): it defines `<explain-it-player>` and
// gives a page `ExplainIt.mount(element, source)` for the rest.
import "./strict-pages.ts";
import { ExplainItPlayer, mount } from "./element.ts";
import { PLAYER_TAG } from "./files.ts";

if (!customElements.get(PLAYER_TAG)) customElements.define(PLAYER_TAG, ExplainItPlayer);

export { mount };
