# Releasing

What a maintainer does to publish a release. Each step is done by hand
once; the image is built and published by CI from the tag.

1. **Check the licences** of what the image carries (`NOTICE.md`): eSpeak
   NG (GPL-3.0-or-later) and libvips (LGPL-3.0-or-later) in the voice's
   packages, and Debian's ffmpeg and Chromium. Decide whether naming their
   upstream and Debian sources is enough, or whether the release offers the
   sources in writing or ships them, and say so in `NOTICE.md`.
2. **The demo**: the README shows the checkout example's GIF
   (`docs/screenshots/demo-checkout.gif`, the `scene.gif` of a render), which
   plays inline, and links the full video, attached to the release once it
   is made: `gh release upload v<version> docs/clips/6.4-demo-checkout.mp4`.
   A new release with a new demo changes the link's version.
3. **Merge** the release PR into `main`, with the version in
   `package.json`, `package-lock.json` and `src/version.ts`, and its
   section in `CHANGELOG.md`.
4. **Tag** `main` and push the tag: `git tag v0.1.0 && git push origin v0.1.0`.
   The Docker workflow builds the image for amd64 and arm64 and publishes
   `ghcr.io/openexplain/explain-it:0.1.0`, `:0.1` and `:latest`.
5. **Make the package public**, once, after its first publish: GitHub,
   the `openexplain` organization, Packages, `explain-it`, Package settings, Change
   visibility.
6. **Write the GitHub release** from the tag, with the changelog's section
   as its notes.
7. **Check it**: `docker run -p 127.0.0.1:3975:3975 ghcr.io/openexplain/explain-it:0.1.0`
   on a machine without the repository, and open <http://127.0.0.1:3975>.

## npm

The tag also starts `npm.yml`, which publishes seven packages: the
launcher as `openexplain`, and under `@openexplain` the app, the player and
ffmpeg for four machines. If a run stops halfway, run it again, or start it by hand with
`gh workflow run npm.yml --ref v<version>`: it publishes only what is missing.

### The move from @bybash, once

Before the first release as `openexplain` (decision 137):

1. **Reserve `openexplain`.** npm refuses a name too like another only when it is
   published, which once stopped a release halfway (decision 074). Publish a
   placeholder by hand first.
2. **Give the workflow a token** that may publish `openexplain` and the
   `@openexplain` scope: `gh secret set NPM_TOKEN --repo openexplain/explain-it`.
3. **Release**, and say in its notes that an older version started at login is
   uninstalled first, with the old command. Then point the old packages at the new ones, signed in to npm:

   ```sh
   npm deprecate @bybash/explain-it "Moved: npx -y openexplain"
   npm deprecate @bybash/explain-it-player "Moved to @openexplain/player"
   npm deprecate @bybash/explain-it-app "Moved to @openexplain/app"
   for target in darwin-arm64 darwin-x64 linux-arm64 linux-x64; do
     npm deprecate "@bybash/explain-it-ffmpeg-$target" "Moved to @openexplain/ffmpeg-$target"
   done
   ```

### A new package

npm trusts a workflow only for a package that exists, and the workflow's token may not make one. So before the
first release that has a new package, publish it once by hand, signed in, from a checkout of the release's commit:
`npm run build && npm run build:engine && npm run package`, then
`npm publish ./package-build/<name> --access public`. Then set its trust as below. Waiting
for this: `@openexplain/markdown` (14.1b).

### The VS Code extension

By hand, after a release, from its tag (14.6). Once: make the publisher `openexplain` at
[marketplace.visualstudio.com/manage](https://marketplace.visualstudio.com/manage), and at [open-vsx.org](https://open-vsx.org),
which Cursor and others read, an account and its namespace (`npx -y ovsx@1.5.1 create-namespace openexplain`). Then, each time:

```sh
npm run build:engine && npm run vscode
cd package-build/vscode
npx -y @vscode/vsce@4.1.1 package --no-dependencies     # makes explain-it-X.Y.Z.vsix; try it: code --install-extension <it>
```

The release's `npm` run on GitHub has the same file, as `vscode-extension`. Upload the `.vsix` on the marketplace's page, and run `npx -y ovsx@1.5.1 publish <it>` for Open VSX.

### Trusted publishing, once

npm plans to stop tokens that skip two-factor sign-in from publishing on
[28 February 2027](https://github.blog/changelog/2026-12-14-npm-ending-bypass-2fa-direct-publishing-feb-28-2027-whats-next-ga/).
With trusted publishing, npm knows the workflow itself, so there is no token
to keep or renew. It is set for each package, and the package must exist.

1. **Within two days before a release**, as npm drops a setting that has not
   published by then: with npm 11.15 or later, signed in (`npm login`) and
   with two-factor sign-in on, run this and follow its prompts:

   ```sh
   for name in openexplain @openexplain/app @openexplain/player @openexplain/markdown \
     @openexplain/ffmpeg-darwin-arm64 @openexplain/ffmpeg-darwin-x64 \
     @openexplain/ffmpeg-linux-arm64 @openexplain/ffmpeg-linux-x64; do
     npm trust github "$name" --repo openexplain/explain-it --file npm.yml --allow-publish
   done
   ```

2. **Release.** npm uses the trust first, and `NPM_TOKEN` only if that fails.
3. **Check that it did**, on each package's page at npmjs.com: the version
   says it was published by GitHub Actions, not by a person.
4. **Then remove the token**: `gh secret delete NPM_TOKEN --repo openexplain/explain-it`,
   and revoke it at npmjs.com.
