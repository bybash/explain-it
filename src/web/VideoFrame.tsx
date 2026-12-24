import type { Config } from "../schema/config.ts";
import { stageOf } from "../schema/stage.ts";
import type { usePreviewFrame } from "./usePreviewFrame.ts";

/** A gate's video, as large as the page leaves it, in its own shape; and what kept it from drawing. */
export const VideoFrame = ({
  preview,
  format,
  title,
}: {
  preview: ReturnType<typeof usePreviewFrame>;
  format: Config["output"]["format"];
  title: string;
}) => {
  const { width, height } = stageOf(format);
  return (
    <>
      {/* As tall as the frame at the full width, or as the window leaves it: the frame then narrows. */}
      <div
        className="grid min-h-44 w-full place-items-center [container-type:size] max-[861px]:max-h-[70dvh] max-[861px]:shrink-0"
        style={{ aspectRatio: `${width} / ${height}` }}
      >
        <div
          className="max-w-full overflow-hidden rounded-box border border-line bg-surface"
          style={{
            aspectRatio: `${width} / ${height}`,
            width: `min(100cqw, calc(100cqh * ${width / height}))`,
          }}
        >
          {/* Unseen until it has drawn, as an empty page is white in the dark look too. */}
          <iframe
            {...preview.frameProps}
            title={title}
            className="block size-full data-[drawn=false]:opacity-0"
            data-drawn={preview.duration > 0}
          />
        </div>
      </div>
      {preview.problem && <p className="mt-2 text-error text-sm">{preview.problem}</p>}
    </>
  );
};

/** For a video in both themes: which of the two is shown. */
export const ShowDark = ({ dark, show }: { dark: boolean; show: (dark: boolean) => void }) => (
  <label className="flex shrink-0 items-center gap-2 text-muted text-sm">
    <input type="checkbox" checked={dark} onChange={(e) => show(e.target.checked)} />
    Show the dark video
  </label>
);
