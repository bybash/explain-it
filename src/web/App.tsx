import { type ReactNode, useEffect, useRef, useState } from "react";
import { LOGO_NAME } from "../engine/brand/logo.ts";
import { Connect } from "./Connect.tsx";
import { ConnectIcon, HomeIcon, MoonIcon, SettingsIcon, SunIcon, SystemIcon } from "./icons.tsx";
import { Logo, LogoFace } from "./Logo.tsx";
import { MakeFromLink } from "./MakeFromLink.tsx";
import { ProjectList } from "./ProjectList.tsx";
import { ProjectView } from "./ProjectView.tsx";
import { type Route, route } from "./route.ts";
import { Settings } from "./Settings.tsx";
import { THEMES, type Theme, useTheme } from "./theme.ts";

/** The app shell: the rail with its places, and the page for the current address. */
export const App = () => {
  const [hash, setHash] = useState(location.hash);
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    const changed = () => setHash(location.hash);
    addEventListener("hashchange", changed);
    return () => removeEventListener("hashchange", changed);
  }, []);
  const current = route(hash);
  const title = current.page === "project" ? current.slug : PAGE_TITLES[current.page];
  useEffect(() => {
    document.title = `${title} · ${LOGO_NAME}`;
  }, [title]);
  // A project needs the room, so beside it the places are a rail of icons.
  const wide = current.page !== "project";
  return (
    <div
      className={`grid min-h-dvh max-[861px]:grid-cols-1 max-[861px]:content-start ${wide ? "grid-cols-[232px_minmax(0,1fr)]" : "grid-cols-[100px_minmax(0,1fr)]"}`}
    >
      {/* A button, as an address with a # is a page here. */}
      <button
        type="button"
        className="btn fixed top-3 left-3 z-50 not-focus:sr-only"
        onClick={() => main.current?.focus()}
      >
        Skip to the content
      </button>
      <Rail page={current.page} wide={wide} />
      <main
        ref={main}
        tabIndex={-1}
        className={`mx-auto w-full min-w-0 px-6 outline-none max-sm:px-4 ${current.page === "project" ? "max-w-[1680px] pt-4 pb-8" : "max-w-[1080px] pt-12 pb-16 max-[861px]:pt-6"}`}
      >
        <Page current={current} />
      </main>
    </div>
  );
};

const PAGE_TITLES: Readonly<Record<Exclude<Route["page"], "project">, string>> = {
  list: "Projects",
  settings: "Settings",
  connect: "Connect",
  make: "Make your own",
};

const Page = ({ current }: { current: Route }) => {
  switch (current.page) {
    case "project":
      return <ProjectView slug={current.slug} gate={current.gate} beat={current.beat} />;
    case "settings":
      return <Settings section={current.section} />;
    case "connect":
      return <Connect />;
    case "make":
      return <MakeFromLink payload={current.payload} />;
    case "list":
      return <ProjectList />;
  }
};

/** Where one can go: a menu beside the page, a rail of icons (`wide` off), or a bar over it on a narrow screen. */
const Rail = ({ page, wide }: { page: Route["page"]; wide: boolean }) => (
  <header
    data-wide={wide}
    className="group/rail sticky top-4 z-20 m-4 mr-0 flex h-[calc(100dvh-32px)] flex-col gap-6 rounded-shell border border-line bg-surface px-2 py-5 min-[861px]:data-[wide=true]:px-4 max-[861px]:static max-[861px]:m-0 max-[861px]:h-auto max-[861px]:flex-row max-[861px]:items-center max-[861px]:gap-3 max-[861px]:rounded-none max-[861px]:border-x-0 max-[861px]:border-t-0 max-[861px]:px-4 max-[861px]:py-2 max-[390px]:gap-1.5 max-[360px]:gap-1 max-[390px]:px-2"
  >
    <a
      href="#/"
      aria-label={`${LOGO_NAME}, all projects`}
      className={`shrink-0 rounded-box ${wide ? "pl-2" : "self-center"} max-[861px]:self-center max-[861px]:pl-0`}
    >
      {wide && (
        <span className="max-[861px]:hidden">
          <Logo />
        </span>
      )}
      <span className={wide ? "hidden max-[861px]:block" : ""}>
        <LogoFace />
      </span>
    </a>
    <nav aria-label="Main" className="flex flex-col gap-1 max-[861px]:flex-row max-[360px]:gap-0">
      <Place href="#/" label="Projects" icon={<HomeIcon />} here={page === "list"} />
      <Place href="#/connect" label="Connect" icon={<ConnectIcon />} here={page === "connect"} />
      <Place
        href="#/settings"
        label="Settings"
        icon={<SettingsIcon />}
        here={page === "settings"}
      />
    </nav>
    <ThemeSwitch />
  </header>
);

const Place = ({
  href,
  label,
  icon,
  here,
}: {
  href: string;
  label: string;
  icon: ReactNode;
  here: boolean;
}) => (
  <a
    className="flex flex-col items-center gap-1 rounded-box px-1 py-2 font-medium text-muted text-xs transition-colors hover:bg-sunk hover:text-ink aria-[current=page]:bg-lime aria-[current=page]:font-semibold aria-[current=page]:text-on-lime min-[861px]:group-data-[wide=true]/rail:flex-row min-[861px]:group-data-[wide=true]/rail:gap-3 min-[861px]:group-data-[wide=true]/rail:px-3 min-[861px]:group-data-[wide=true]/rail:py-2.5 min-[861px]:group-data-[wide=true]/rail:text-base max-[861px]:px-2.5 max-[861px]:py-1.5 max-[640px]:px-1.5 max-[390px]:px-1"
    href={href}
    aria-current={here ? "page" : undefined}
  >
    {icon}
    {label}
  </a>
);

const THEME_CHOICES: Readonly<Record<Theme, { readonly label: string; readonly icon: ReactNode }>> =
  {
    system: { label: "Same as the system", icon: <SystemIcon /> },
    light: { label: "Light", icon: <SunIcon /> },
    dark: { label: "Dark", icon: <MoonIcon /> },
  };

/** The app's own look, light or dark; the videos keep theirs. */
const ThemeSwitch = () => {
  const [theme, choose] = useTheme();
  return (
    <fieldset className="mt-auto flex w-fit flex-col gap-0.5 self-center rounded-full bg-sunk p-1 group-data-[wide=true]/rail:flex-row group-data-[wide=true]/rail:self-start max-[861px]:mt-0 max-[861px]:ml-auto max-[861px]:flex-row max-[861px]:self-center max-[360px]:p-0">
      <legend className="sr-only">The app's look</legend>
      {THEMES.map((t) => (
        <button
          key={t}
          type="button"
          aria-label={THEME_CHOICES[t].label}
          aria-pressed={t === theme}
          data-tip={THEME_CHOICES[t].label}
          data-tip-side="right"
          className="grid size-8 max-[360px]:size-7 cursor-pointer place-items-center rounded-full text-muted transition-colors hover:text-ink aria-pressed:bg-surface aria-pressed:text-ink"
          onClick={() => choose(t)}
        >
          {THEME_CHOICES[t].icon}
        </button>
      ))}
    </fieldset>
  );
};
