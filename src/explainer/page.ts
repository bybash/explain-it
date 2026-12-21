// The interactive page (decision 060): the player in a page of its own. The
// project is in the page, as JSON, or comes from the chat that shows it
// (decision 062); `mount.ts` draws it and keeps the clock.

import { orThrow, parseWith } from "../schema/errors.ts";
import { EXPLAINER_DATA_ID, type ExplainerData, ExplainerDataSchema } from "../schema/explainer.ts";
import { inHost, projectFromHost } from "./host.ts";
import { mountExplainer, pagePlace, showFailure } from "./mount.ts";

/** The project written into the page, or, without one, from the chat that shows it (decision 062). */
const readData = async (): Promise<ExplainerData> => {
  const text = document.getElementById(EXPLAINER_DATA_ID)?.textContent?.trim();
  if (!text && !inHost()) throw new Error("no project in this page");
  if (!text) document.body.classList.add("in-chat");
  const data = text ? JSON.parse(text) : await projectFromHost();
  return orThrow(parseWith(ExplainerDataSchema, data), "the page's data");
};

const place = pagePlace();
readData()
  .then((data) => mountExplainer(place, data))
  .catch((error: unknown) => showFailure(place, error));
