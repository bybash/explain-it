import { join } from "node:path";

/** The folders the app's settings name, as environment variables. */
export type UserDirs = {
  readonly PROJECTS_DIR: string;
  readonly CACHE_DIR: string;
  readonly ENV_FILE: string;
};

/**
 * Where the app keeps things when it is started as a command (`explain-it`,
 * as `npx` runs it), wherever that is run from (decision 065): the projects
 * in `~/explain-it`, as the Docker line keeps them; the cache (the voice
 * model, Chrome's headless shell) and the settings (`.env`) where the system
 * keeps an app's.
 */
export const userDirs = ({
  platform,
  home,
  env,
}: {
  readonly platform: string;
  readonly home: string;
  readonly env: Readonly<Record<string, string | undefined>>;
}): UserDirs => {
  const mac = platform === "darwin";
  const cache = mac
    ? join(home, "Library", "Caches")
    : (env.XDG_CACHE_HOME ?? join(home, ".cache"));
  const config = mac
    ? join(home, "Library", "Application Support")
    : (env.XDG_CONFIG_HOME ?? join(home, ".config"));
  return {
    PROJECTS_DIR: join(home, "explain-it"),
    CACHE_DIR: join(cache, "explain-it"),
    ENV_FILE: join(config, "explain-it", ".env"),
  };
};
