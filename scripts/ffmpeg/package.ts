// Makes the npm package of one machine's ffmpeg (decision 064) from what
// scripts/ffmpeg/build.sh wrote: the program, SOURCE and the licences.
// Usage: node scripts/ffmpeg/package.ts <target> <build-dir> <out-dir>
// <target> is one of FFMPEG_TARGETS, such as darwin-arm64. The version is the app's.
import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import {
  FFMPEG_IN_PACKAGE,
  FFMPEG_TARGETS,
  type FfmpegTarget,
  ffmpegPackage,
} from "../../src/render/ffmpeg-path.ts";

const [target, build, out] = process.argv.slice(2);
if (!target || !build || !out || !(FFMPEG_TARGETS as readonly string[]).includes(target)) {
  console.error(
    `usage: node scripts/ffmpeg/package.ts <${FFMPEG_TARGETS.join("|")}> <build-dir> <out-dir>`,
  );
  process.exit(2);
}
const [os, cpu] = target.split("-") as [string, string];
const app: { version: string } = JSON.parse(
  readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
);
const name = ffmpegPackage(target as FfmpegTarget);
// SOURCE and the licences: every file build.sh wrote beside bin/.
const notes = readdirSync(build, { withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => entry.name)
  .sort();
if (!notes.includes("SOURCE")) {
  console.error(`${build} has no SOURCE: run scripts/ffmpeg/build.sh first`);
  process.exit(2);
}

mkdirSync(join(out, "bin"), { recursive: true });
copyFileSync(join(build, FFMPEG_IN_PACKAGE), join(out, FFMPEG_IN_PACKAGE));
// An artifact loses the program's mode on the way; the package must keep it runnable.
chmodSync(join(out, FFMPEG_IN_PACKAGE), 0o755);
for (const file of notes) copyFileSync(join(build, file), join(out, file));

writeFileSync(
  join(out, "package.json"),
  `${JSON.stringify(
    {
      name,
      version: app.version,
      description: `The ffmpeg explAIn-it runs on ${os} ${cpu}: only what it uses, with x264.`,
      license: "GPL-2.0-or-later",
      // In full: npm's provenance checks it against the repository that built it.
      repository: { type: "git", url: "git+https://github.com/openexplain/explain-it.git" },
      os: [os],
      cpu: [cpu],
      // Linked against glibc: on musl (Alpine) the app takes ffmpeg from the PATH.
      ...(os === "linux" ? { libc: ["glibc"] } : {}),
      // Only the program: ffprobe, which build.sh makes for the tests, stays out.
      files: [FFMPEG_IN_PACKAGE, ...notes, "README.md"],
      // Yarn's Plug'n'Play would keep the program in a zip, where it cannot run.
      preferUnplugged: true,
    },
    null,
    2,
  )}\n`,
);
writeFileSync(
  join(out, "README.md"),
  [
    `# ${name}`,
    "",
    `The ffmpeg that [explAIn-it](https://github.com/openexplain/explain-it) runs on ${os} ${cpu}:`,
    "FFmpeg with x264 and zlib, built with only what explAIn-it uses.",
    "explAIn-it installs it for you; there is no need to install it yourself.",
    "",
    "It is GPL-2.0-or-later (FFmpeg with x264). `SOURCE` says which source it",
    "was built from and how; explAIn-it's `NOTICE.md` offers that source.",
    "",
  ].join("\n"),
);
console.log(`${name}@${app.version}: ${out}`);
