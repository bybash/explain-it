// The player package's script (12.1): it defines `<explain-it-player>` and
// gives a page `ExplainIt.mount(element, source)` for the rest.
import { ExplainItPlayer, mount } from "./element.ts";

if (!customElements.get("explain-it-player"))
  customElements.define("explain-it-player", ExplainItPlayer);

export { mount };
