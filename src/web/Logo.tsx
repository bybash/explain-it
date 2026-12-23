import { drawLogo } from "../engine/brand/logo.ts";

/** The project's logo, drawn as the made-with mark draws it: its letters take the text's colour, so it reads in light and dark. */
export const Logo = () => (
  <span
    className="block w-[128px] [&>svg]:block [&>svg]:h-auto [&>svg]:w-full"
    ref={(at) => at?.replaceChildren(drawLogo())}
  />
);
