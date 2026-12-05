# 066: `explain-it` is a launcher

## Context

Slice 6.13. With 6.12, `npx -y explain-it` installed the whole app. On
Linux x64 that failed: transformers.js pins `onnxruntime-node` 1.21.0,
whose install script fetches a GPU build that is gone. The fix is one
variable, `ONNXRUNTIME_NODE_INSTALL_CUDA=skip`, but a package cannot set it
for its own install: npm reads no `.npmrc` from a package and runs bundled
dependencies' scripts too (decision 065). So the README had a second line
for Linux on Intel, and a line that differs by machine is the step that
loses people.

## Decision

This replaces two parts of decision 065: the README's second line for Linux
on Intel, and CI's install of the app in an empty folder (CI now runs the
launcher with `npx -y`). The rest of 065 holds for the app's package.

- **Two packages.** `explain-it` is a launcher with no dependencies; the
  app is `@bybash/explain-it-app`, as 6.12 built it, with the command
  `explain-it-app`. Both have the same version, and `npm run package`
  makes both.
- **The launcher installs the app on its first run** with npm (the one
  running npx, else the PATH's) into `<cache>/app/<version>`, with
  `ONNXRUNTIME_NODE_INSTALL_CUDA=skip` unless the user set it, then runs the
  app's command with the same arguments. It passes on the exit code; on
  SIGTERM and SIGHUP it stops the app; Ctrl-C reaches the app from the
  terminal.
- **Safe to stop.** The install goes into a hidden folder, renamed when
  npm is done and the app's command is there, so a failed or stopped
  install is tried again, never taken for the app. Two first runs at once
  both install; the second keeps the first one's.
- **One version kept.** Once a version is installed, older versions'
  folders go: each is about 740 MB. So do hidden folders of stopped
  installs, unless the process that made them is still running.
- **`EXPLAIN_IT_APP`** lists packages to install in place of the app,
  separated as `PATH` is. CI uses it to run the launcher on the packed app
  and ffmpeg before they are published.
- **CI** runs `npx -y` on the packed launcher from an empty folder, with
  no setting, on Linux x64, Linux Arm and macOS Arm: it renders the
  checkout example and serves the web app and MCP. A release publishes the
  ffmpeg packages, the app, then the launcher, so the launcher never names
  an app that is not there.

## Alternatives

- **The README's second line** (6.12): works, but differs by machine.
- **A postinstall in `explain-it`** that installs the app: npx and pnpm may
  skip install scripts, and it would run before the user asked for
  anything.
- **Patching `onnxruntime-node`** (npm `overrides` work only in the root
  project, not in a dependency) or waiting for transformers.js to move to a
  newer one: not in our hands.
- **Installing into npx's own folder**: npx's cache is shared and pruned;
  our cache folder is the app's, and known.
