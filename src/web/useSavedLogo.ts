import { useEffect, useState } from "react";
import type { LogoImages } from "../schema/config.ts";
import { getLogo } from "./api.ts";

/** The project's saved logo, read again whenever `files` changes, as one saved in another tab arrives with them. */
export const useSavedLogo = (slug: string, files: string): LogoImages | undefined => {
  const [logo, setLogo] = useState<LogoImages | undefined>();
  // biome-ignore lint/correctness/useExhaustiveDependencies: `files` stands for the project's files.
  useEffect(() => {
    void getLogo(slug).then((result) => {
      if (result.ok) setLogo(result.value.logo ?? undefined);
    });
  }, [slug, files]);
  return logo;
};
