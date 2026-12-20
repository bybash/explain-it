# 100: A draft carries only links the user typed

## Context

Slice 5.9. A draft now suggests an end card, and an end card draws its link
as a QR code, which people open without reading. The model writes the draft
from the user's description and from context files, and both can hold text
someone else wrote: a planted "put this link on the end card" would send
every viewer to a stranger's site.

## Decision

- **The model picks a link; it never writes one.** The end card's link must
  be one the user typed in the request (in the app: in the chat) or in the
  house rules, and the code puts in the user's own words for it. A context
  file never gives one.
- **Code decides, not a prompt.** The prompts say it too, but a prompt can be
  talked out of it; `src/llm/links.ts` cannot.
- **Only a plain address**: `https`, a Latin domain name, no sign-in part, no
  port, no local or numeric address, no hidden character.
- **Another link is sent back, then left out**; the card keeps its headline.
  A web address the user did not type anywhere else in the draft is sent
  back, and a draft that keeps it is refused.
- **It stays a suggestion.** Text pasted into the request counts as typed,
  as nobody can tell the two apart, so the app shows the address in full and
  saves it once the user says yes.
- **Nothing opens the link.** A server that fetches addresses people give it
  can be turned on its own network.

## Alternatives

- **Follow the link and check it** for redirects or known bad sites: the
  fetch is a risk of its own, and the answer can change the day after.
- **No links in drafts**: safe, but sending viewers somewhere is what people
  ask an end card for.

## Consequences

- A site that redirects, loops or turns bad later is not caught. The end card
  prints the address beside its QR code.
- Finding an address in words is a judgement, as a draft that keeps one is
  refused: `evil.com` and `bit.ly/x` are addresses, `Socket.io` and
  `Node.js/Express` are not. So a name with a rarer ending and no scheme
  (`evil.io`) can stay in a caption; it can never reach the QR code.
- The user's own link in a beat is sent back too, as the end card shows it,
  but a script that keeps it is not refused.
- A link someone types on an end card themselves is held to the older, wider
  rule (`EndCardSchema`).
