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
   `ghcr.io/bybash/explain-it:0.1.0`, `:0.1` and `:latest`.
5. **Make the package public**, once, after its first publish: GitHub,
   your profile, Packages, `explain-it`, Package settings, Change
   visibility.
6. **Write the GitHub release** from the tag, with the changelog's section
   as its notes.
7. **Check it**: `docker run -p 127.0.0.1:3975:3975 ghcr.io/bybash/explain-it:0.1.0`
   on a machine without the repository, and open <http://127.0.0.1:3975>.

## npm

The tag also starts `npm.yml`, which publishes seven packages under
`@bybash`: the app, its launcher, the player and ffmpeg for four machines. If
a run stops halfway, run it again, or start it by hand with
`gh workflow run npm.yml --ref v<version>`: it publishes only what is missing.

### Trusted publishing, once

npm plans to stop tokens that skip two-factor sign-in from publishing on
[28 February 2027](https://github.blog/changelog/2026-12-14-npm-ending-bypass-2fa-direct-publishing-feb-28-2027-whats-next-ga/).
With trusted publishing, npm knows the workflow itself, so there is no token
to keep or renew. It is set for each package, and the package must exist.

1. **Within two days before a release**, as npm drops a setting that has not
   published by then: with npm 11.15 or later, signed in (`npm login`) and
   with two-factor sign-in on, run this and follow its prompts:

   ```sh
   for name in explain-it explain-it-app explain-it-player \
     explain-it-ffmpeg-darwin-arm64 explain-it-ffmpeg-darwin-x64 \
     explain-it-ffmpeg-linux-arm64 explain-it-ffmpeg-linux-x64; do
     npm trust github "@bybash/$name" --repo bybash/explain-it --file npm.yml --allow-publish
   done
   ```

2. **Release.** npm uses the trust first, and `NPM_TOKEN` only if that fails.
3. **Check that it did**, on each package's page at npmjs.com: the version
   says it was published by GitHub Actions, not by a person.
4. **Then remove the token**: `gh secret delete NPM_TOKEN --repo bybash/explain-it`,
   and revoke it at npmjs.com.
