# 138: A file is edited online, and comes back as a file

## Context

The commands of decision 135 check, play and link a file, and nothing in them
changes one. The visual editors are in the app, a large install, and online, where
a link shows a "shared with you" page first and forgets the file's name.

## Decision

- **`openexplain edit story.explain`** opens a copy in the online editor at once:
  `#/edit?explain=<packed text>&file=story.explain`. What is after the `#` is not
  sent to a server, as with `link`.
- **The file on disk is never written.** The editor keeps its copy in the browser, and Save as
  .explain gives it back under the same name. The command says so each time.
- **The same file again offers the copy that is there**, which is the editor's to do: it
  knows its copies, and the command does not.
- **A file with a mistake opens too**, with its line named here: the editor is where it is put right.
- **A page of our own goes on to the address.** The programs that open a
  browser can cut a long address, and show it to everyone on the machine in the list of running
  programs. So the command writes a small page in the cache and opens that.
- `link` stays the way to share.

## Alternatives

- **A server on this machine that the editor saves through**: saves in place, but lets a website
  write to a disk, and ends with the command.
- **An editor in the launcher**: a second one to keep, in a package meant to be small.
