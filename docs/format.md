# The `.explain` format

**Version 1**

One plain-text file holds a diagram and the story told over it. Write it by
hand or have a coding agent write it. A player draws the parts, sends the
arrows and lets a reader play, pause and step through.

```explain-it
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
  badge Web app: Confirmed [tone ok]
```

## Where it goes

| Place | How |
|---|---|
| A file | A name ending in `.explain`, in UTF-8 |
| Markdown | A fenced block named `explain-it`; [a plugin](../src/markdown/README.md) plays it in Docusaurus, Astro Starlight and VitePress |
| A web page | `<script type="text/vnd.explain-it">` inside `<explain-it-player>` |

A page that plays a story needs one script:

```html
<!doctype html>
<meta charset="utf-8">
<title>Checkout</title>
<script defer src="https://cdn.jsdelivr.net/npm/@openexplain/player@0/explain-player.js"></script>
<explain-it-player>
  <script type="text/vnd.explain-it">
    title: Checkout
    ...
  </script>
</explain-it-player>
```

## The lines

One statement a line. Blank lines, lines that start with `//`, and a code
fence around the text are skipped. Indent what belongs to the line above it: it
helps a person read, and keeps a line such as `about: document` from
declaring a part.

**1. The top**, all optional:

| Line | Says |
|---|---|
| `title: Checkout` | The title. Without it, the first scene's |
| `palette: sunset, dark`, `font: manrope`, `format: vertical`, … | How it looks and sounds. The whole list is in the [SPEC](../SPEC.md#the-look-and-sound) |

**2. The parts and the arrows between them**, also optional: a part an arrow names
and nothing declares is a `service`.

| Line | Says |
|---|---|
| `Web app: service` | A part and its kind: `actor`, `service`, `database`, `queue`, `document`, `decision` or `external` |
| `Our shop: zone` | An area that holds parts |
| `Web app: service [in Our shop, icon store, colour c2, at 6 2]` | Its area, icon, colour and a place by hand: across, then down |
| `Web app -> Payments: Charge` | An arrow and its label |

Indented under a part or an arrow, these describe it, and a reader sees them
on a click:

| Line | Says |
|---|---|
| `about: Takes the order.` | What it is |
| `link: https://example.com` | Where to read more; `http` or `https` only |
| `code Checkout: placeOrder(basket: Basket): Order` | The function it is in the code, up to three |
| `status: new` | Whether the code is `new`, `changed`, `removed` or `proposed` |

**3. The story**: scenes, and the steps in them. A file may stop before this:
it is then a diagram, with nothing to play.

| Line | Says |
|---|---|
| `# Paying` | A scene starts |
| `nodes: Shopper, Web app` | Right under it, optional: the parts in the scene, when they are not simply the ones its steps name |
| `- The app requests payment.` | A step starts, with its caption |
| `"The shop sends the amount."` | What the narrator says in the step |
| `show Payments, Stock` | Parts appear |
| `Web app -> Payments: Charge` | Something moves along the arrow, which is added if it is new |
| `Web app -> Payments: Charge \| 20 euros` | The same, with other words for this step |
| `highlight Payments` | A part draws the eye |
| `callout Stock: Held first \| Stock is held before payment.` | A note beside a part; its title is optional |
| `badge Payments: Paid [tone ok]` | A tag on a part: `info`, `ok`, `warn` or `error` |
| `dim all but Payments, Stock` | The rest fades |
| `notes: Pause here.` | For the presenter only |

What happens in a step plays in order. End a line with `[together]` to start
it with the line above it.

**Options** go in square brackets at the end of a line, with commas between:

| On | Options |
|---|---|
| A part | `id`, `icon`, `in`, `colour`, `at` |
| A zone | `id`, `colour` |
| An arrow | `id`, `colour`, and in a step `together` |
| A scene | `id`, `zoom 1.2`, `move 0.1 0`: how close the camera is, and how far it moves right, then down |
| A step | `id` |
| A badge | `tone`, `together` |
| `show`, `highlight`, `callout`, `dim all but` | `together` |

## Names

- A part is called by its name, in any case. Two parts with one name each need
  an id: `Shop: service [id shop_eu]`.
- An id is lower case, starts with a letter and uses letters, digits and `_`.
- In a step, a line that starts with `show`, `highlight`, `callout`, `badge` or
  `dim all but` is that action. Name a part `Card Reader`, not `Badge Reader`.
- Keep commas, colons, `|`, `->` and square brackets out of names.

## Limits

| What | Limit |
|---|---|
| Scenes, in a file with a story | 1 to 3 |
| Steps in a scene | 3 to 10 |
| Parts in a scene | 12 |
| Parts in all | 36 |
| A part's name or an arrow's label | 24 characters |
| The title | 80 characters |
| A caption or a scene's title | 60 characters |
| A step's narration | 300 characters |
| A callout's title | 40 characters |
| A callout's text | 140 characters |
| A badge | 16 characters |
| What a part is (`about:`) | 280 characters |
| A function's signature, and its class | 300 and 80 characters |
| An id | 40 characters |

## When something is wrong

A reader names the line and the column, then what would be right:

```text
line 1, column 7: "server" is not a kind: use one of actor, service, database, …
```

It never guesses at a line it does not know, and never plays half a file.

## Safety

An `.explain` file is text from someone else until you know better.

- It holds no code to run. Show every word as text, never as HTML.
- Take `http` and `https` links only, and open one only when the reader
  clicks it.
- Keep to the limits above, and cap the size of what you read. Ours stops at
  256 KB when it opens a link.
- A logo is a file name beside the page, never a path or an address.
- A share link carries the whole file after the `#`, comments too. Anyone with the
  link can read it.
- A valid file can still tell the wrong story. Check each arrow against the
  code or the source it explains.

## Write one with any chatbot

Copy this into your chatbot and replace the last line. Share only what you
would share with that service. Save the answer as `story.explain`.

<!-- explain-prompt -->
````text
Return only one fenced explain-it block for the flow below. Follow the example's syntax.

Use one statement per line. Tell one story from the first action to its outcome. Keep to the facts you were given and leave out guesses.

Name the whole on the first line: title: Checkout. Then declare each part once as Name: kind. Kinds: actor, service, database, queue, document, decision, external.
Use short, distinct names made of words and spaces. Spell them the same way throughout.
Save square brackets and the vertical bar for syntax. Keep them out of names, captions and labels.
Avoid starting a name with show, highlight, callout, badge or dim all but, even with capital letters. These start actions. Use Card Reader instead of Badge Reader so its arrow sends a flow.
Start each scene with # Heading. Write 1 to 3 scenes, each with 3 to 10 steps and at most 12 of the parts.
Start each step with - Caption. Under it, indent a spoken sentence in double quotes, then the actions, one per line:
  show A, B        bring parts into view, again in each scene they are in
  A -> B: label    send something from A to B
  highlight A      draw attention to A
  badge A: text    mark a result on A
Replace A and B with the declared names. Leave out the explanations on the right.
Character limits: part names and arrow labels 24, headings and captions 60, spoken lines 300, badges 16.

Example:
```explain-it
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
```

Flow: [Replace this line with your description.]
````

## Build your own reader

Anyone may read, write or play this format, in any product. A tool that
passes the tests below may say it supports explain-it blocks. The name and the
logo have their own rule in [`NOTICE.md`](../NOTICE.md).

- [`format/valid/`](format/valid): each `.explain` file must read as the `.json`
  beside it says: its `graph`, and its `storyboard`, `look`, `notes` and `placed`
  when it has them.
- [`format/invalid/`](format/invalid): each must be refused, at the line
  `lines.json` gives.

The rules a file rarely meets, and a reader must know:

- Steps before any `#` make a scene of their own, named after the title.
  With no title and no scene, the title is `Untitled`.
- Without a `nodes:` line, a scene's parts are those its steps name, in the order
  they name them. A listed part that no step shows is there from the start.
- An id nobody gave is made from the name: lower case, joined by `_`, with a number
  when it is taken. An arrow's comes from its label, else `from_to_to`; a step's from its caption.
- Two arrows may join the same parts. A step then says which by its label or
  its `[id …]`, and is refused when it says neither.
- Several quoted lines in a step are one narration, joined by a space. Several `notes:`
  lines keep their line breaks.
- `code` and `status` are read in lower case only; other words of the
  format in any case. `color` is read as `colour`.
- A badge with no tone is `info`.
- Mermaid's own words, such as `end`, are not ids.

The shapes of a graph and a storyboard are in [`schemas/`](../schemas). The
format is young, so version 1 may still change. Once we call it settled, a
change that breaks a file raises the version.
