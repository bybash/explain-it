import type { Logo } from "../../schema/config.ts";
import type { CardPlan } from "../beats/build.ts";

/** Where a logo can be drawn: on a card, or on its own layer over every frame. */
export type LogoPlace = "title" | "end" | "frames";

const PLACES: Readonly<Record<Logo["show"], readonly LogoPlace[]>> = {
  start: ["title"],
  end: ["end"],
  both: ["title", "end"],
  all: ["frames"],
};

/** Where a card's logo goes: the title card closing the video stands in for the end card. */
export const logoPlaceOf = (card: "title" | "title-again" | "end"): LogoPlace =>
  card === "title" ? "title" : "end";

/** Whether `show` puts the logo in `place` (SPEC, Logo). A logo on every frame is not drawn again on a card. */
export const logoShowsOn = (show: Logo["show"], place: LogoPlace): boolean =>
  PLACES[show].includes(place);

/**
 * The card that closes the video, where the made-with mark goes (12.2): the
 * end card, the title card shown again, or the logo alone; none when the
 * video ends on its last scene. Only the title card opens the video.
 */
export const closingCardOf = (cards: readonly CardPlan[]): CardPlan | undefined =>
  cards.find((card) => card.id !== "title");

/**
 * Whether a logo stands in the bottom-right corner while `card` shows, where
 * the made-with mark along the bottom would meet it in a narrow frame (12.2):
 * on the card itself, or on every frame. The logo-alone card has it in the
 * middle instead.
 */
export const logoBottomRightOn = (
  logo: Pick<Logo, "corner" | "show">,
  card: CardPlan["id"],
): boolean =>
  logo.corner === "bottom-right" &&
  (logoShowsOn(logo.show, "frames") ||
    (card !== "logo" && logoShowsOn(logo.show, logoPlaceOf(card))));
