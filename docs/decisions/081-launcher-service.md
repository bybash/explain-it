# 081: Install scripts allowed, and starting at login

## Context

Slice 6.16, from the first run of 0.5.0 (ROADMAP, Feedback 2026-12-07).

- **npm's warnings.** The launcher's install of the app printed npm's
  warnings: a deprecated package (`boolean`), and "3 packages have install
  scripts not yet covered by allowScripts" (`onnxruntime-node`, `sharp`,
  `protobufjs`). npm 11 asks before running a dependency's install script.
  npm 12 blocks it unless the project's `package.json` allows it in
  `allowScripts`. An npx or global install has no such file; there, npm
  takes `--allow-scripts`, which older npm does not know.
- **After a restart.** The user asked how explAIn-it starts again after it
  is closed or the machine restarts. With `npx` it runs while its terminal
  is open; only the Docker line restarts by itself.

## Decision

- **The launcher writes the install folder's `package.json` first.** Its
  `allowScripts` names the three packages whose scripts the app needs, by
  name, so a new version of one still runs. npm then installs into that
  folder as before. Older npm ignores the field, and npm 12 runs the
  scripts.
- **npm shows only its errors** (`--loglevel=error`). The deprecated
  `boolean` comes with the voice engine's installer (`onnxruntime-node`
  needs `global-agent`, which needs `roarr`, which needs `boolean`), so it
  cannot be dropped, and the warning means nothing to the user. An install
  that fails still shows npm's error, and the launcher's own line says
  where the app goes.
- **`explain-it service install` starts the app at login, and now.**
  - On macOS it is a launchd agent, `~/Library/LaunchAgents/com.bybash.explain-it.plist`,
    whose output goes to `~/Library/Logs/explain-it.log`.
  - On Linux it is a systemd user unit, `~/.config/systemd/user/explain-it.service`.

  Each runs `npx -y @bybash/explain-it` by the full paths of the node and
  npx that installed it, with PATH set to that node's folder, since a login
  has no shell's PATH. Each login takes the newest version.
  `service uninstall` stops it and removes the file. It is a command of
  the app, like `voice add`, so the launcher passes it on.
- **Windows keeps the Docker line**, which already restarts.

## Alternatives

- **`--allow-scripts` on the install command.** Older npm warns about an
  unknown option, which is the noise this slice removes.
- **Install with `--ignore-scripts`.** The voice engine's script is a
  no-op here (`ONNXRUNTIME_NODE_INSTALL_CUDA=skip`), but `sharp` checks
  its prebuilt binary, and a later version may need more.
- **Run the installed app's own file at login.** It is in a folder named
  by version, so an update would need a new service file.
- **A login item made by the app itself, from Settings.** It is the same
  files behind a button, for an app the user may not have open.
