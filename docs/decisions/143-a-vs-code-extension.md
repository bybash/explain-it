# 143: A VS Code extension

## Context

`play --watch` shows a story beside any editor, but in a browser window and with a command to run. Mistakes show in the
terminal. And an `explain-it` block in Markdown is only text in VS Code, where most of them are written.

## Decision

- **`vscode/` is the extension**, `openexplain.explain-it`: its manifest and colours there, its code in `src/vscode/`, built into
  one script with the player beside it. It works in VS Code and in editors built on it, such as Cursor.
- **Play to the side, when asked**, as Markdown's preview is: same kind of button, same keys. Opening a file opens no panel by itself.
- **A change is drawn out of sight, on the same step, then swapped in.** While the text has a mistake, the last story stays.
- **The format's own reader finds the mistakes**, as `check` does, so the two never disagree.
- **Blocks play in the built-in Markdown preview**, by the plugin of decision 142. A block's id is made of its text: VS Code
  patches its preview in place, and would keep a player that shows the old story.
- **It sends nothing and counts nothing.** "Make your own from this" opens the online editor in the browser, with the story in the link.
- **The player asks for no `eval`**, which strict pages report as blocked, and takes a `step` to open on. Both are for every page.
- **The app's version**, by the same release. Its owner publishes it: the two marketplaces need an account.

## Alternatives

- **The player as the file's own editor**, in place of its text: the text is what people and agents change.
- **A language server**: more parts, for one format with one reader.
- **The extension runs `openexplain play --watch`**: needs Node and the network the first time.
