import { MADE_WITH } from "../../schema/config.ts";
import { drawLogo } from "./logo.ts";

/** The made-with mark (decisions 090 and 111): the words, then the logo in place of the name. */
export const madeWith = (): readonly (string | Element)[] => [`${MADE_WITH.words} `, drawLogo()];
