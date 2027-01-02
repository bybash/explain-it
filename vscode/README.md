# Explain It for VS Code

See a `.explain` story play beside its text.

`.explain` is an open format for animated walkthroughs: a few lines of text that
readers can play, pause and step through. [The format on one page](https://github.com/openexplain/explain-it/blob/main/docs/format.md)
has all of it.

- **Play to the side.** Open a `.explain` file and press the preview button at the top right, or
  `Ctrl+K V` (`Cmd+K V` on a Mac). Each change shows as you type, on the step you were on.
- **Mistakes underlined**, with what to write instead. The last story that read keeps playing meanwhile.
- **Colours** for `.explain` files, and for `explain-it` blocks in Markdown.
- **Stories in Markdown.** A fenced block named `explain-it` plays in VS Code's own Markdown preview.

Everything runs on your machine, and nothing is sent anywhere. The pencil in the player opens a copy of the story in
the online editor, in your browser, when you press it: the story is in the link's `#` part, which browsers don't send.

Have your coding agent write one for you: `npx -y openexplain init` tells every agent in a repository about the format.

MIT licence.
