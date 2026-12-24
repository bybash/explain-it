import { drawLogo } from "../engine/brand/logo.ts";

/** The project's logo, drawn as the made-with mark draws it: its letters take the text's colour, so it reads in light and dark. */
export const Logo = () => (
  <span
    className="block w-[128px] [&>svg]:block [&>svg]:h-auto [&>svg]:w-full"
    ref={(at) => at?.replaceChildren(drawLogo())}
  />
);

/** Dash, the logo's face, alone, where the name has no room; the link around it says the name. */
export const LogoFace = () => (
  <img
    src={new URL("./favicon.svg", import.meta.url).href}
    width="36"
    height="36"
    alt=""
    className="max-w-none"
  />
);
