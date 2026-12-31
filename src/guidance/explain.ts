import { EXPLAIN_ACTIONS } from "../explain/statements.ts";
import { MAX_NODE_LABEL, NODE_KINDS } from "../schema/graph.ts";
import {
  MAX_BADGE_TEXT,
  MAX_BEATS,
  MAX_CAPTION,
  MAX_SAY,
  MAX_SCENE_NODES,
  MAX_SCENES,
  MIN_BEATS,
  MIN_SCENES,
} from "../schema/storyboard.ts";

/** The part of the `explain` format that most stories need, for an agent or a chatbot that has never seen it. */
export const EXPLAIN_GUIDE = `Use one statement per line. Tell one story from the first action to its outcome. Keep to the facts you were given and leave out guesses.

Name the whole on the first line: title: Checkout. Then declare each part once as Name: kind. Kinds: ${NODE_KINDS.join(", ")}.
Use short, distinct names made of words and spaces. Spell them the same way throughout.
Save square brackets and the vertical bar for syntax. Keep them out of names, captions and labels.
Avoid starting a name with ${EXPLAIN_ACTIONS.slice(0, -1).join(", ")} or ${EXPLAIN_ACTIONS.at(-1)}, even with capital letters. These start actions. Use Card Reader instead of Badge Reader so its arrow sends a flow.
Start each scene with # Heading. Write ${MIN_SCENES} to ${MAX_SCENES} scenes, each with ${MIN_BEATS} to ${MAX_BEATS} steps and at most ${MAX_SCENE_NODES} of the parts.
Start each step with - Caption. Under it, indent a spoken sentence in double quotes, then the actions, one per line:
  show A, B        bring parts into view, again in each scene they are in
  A -> B: label    send something from A to B
  highlight A      draw attention to A
  badge A: text    mark a result on A
Replace A and B with the declared names. Leave out the explanations on the right.
Character limits: part names and arrow labels ${MAX_NODE_LABEL}, headings and captions ${MAX_CAPTION}, spoken lines ${MAX_SAY}, badges ${MAX_BADGE_TEXT}.

Example:
\`\`\`explain-it
title: Checkout

Shopper: actor
Web app: service
Payments: external

# Paying
- The shopper places an order.
  "What happens when you press Pay?"
  show Shopper, Web app
  Shopper -> Web app: Order
- The app requests payment.
  "The shop sends the amount to its payment provider."
  show Payments
  Web app -> Payments: Charge
- The shop confirms the order.
  "Once the payment clears, the shop confirms your order."
  Payments -> Web app: Paid
  badge Web app: Confirmed
\`\`\``;

/** The prompt docs/format.md has a reader copy into any chatbot. */
export const EXPLAIN_PROMPT = `Return only one fenced explain-it block for the flow below. Follow the example's syntax.

${EXPLAIN_GUIDE}

Flow: [Replace this line with your description.]`;
