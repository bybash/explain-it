import { type FormEvent, useCallback, useEffect, useState } from "react";
import type { ProjectList as List } from "../schema/api.ts";
import type { ValidationError } from "../schema/errors.ts";
import { GATES } from "../schema/project.ts";
import { createProject, listProjects, onServerEvents } from "./api.ts";
import { Errors } from "./Errors.tsx";
import { ArrowIcon, SearchIcon } from "./icons.tsx";
import { counted, GATE_LABELS, updatedLabel } from "./labels.ts";
import { findProjects, gateProgress, sinceLabel } from "./project-list.ts";
import { projectHref } from "./route.ts";
import { Muted } from "./ui.tsx";

/** Home: a box to start a project, then the projects, newest first. */
export const ProjectList = () => {
  const [list, setList] = useState<List | undefined>();
  const [loadErrors, setLoadErrors] = useState<readonly ValidationError[]>([]);
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    const result = await listProjects();
    if (result.ok) {
      setList(result.value);
      setLoadErrors([]);
    } else setLoadErrors(result.errors);
  }, []);

  // A project created elsewhere, in another tab or later over MCP, shows up here too. Each
  // (re)connection reloads the list, so nothing made while the stream was down is missed.
  useEffect(() => {
    void load();
    return onServerEvents({ connected: () => void load(), event: () => void load() });
  }, [load]);

  const found = findProjects(list?.projects ?? [], query);
  return (
    <>
      <NewProject />
      <section className="mt-14 max-sm:mt-10" aria-labelledby="projects-heading">
        <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
          <h2 id="projects-heading" className="font-display font-semibold text-xl tracking-tight">
            Your projects
          </h2>
          {list && list.projects.length > 0 && (
            <>
              <span className="text-muted tabular-nums">{list.projects.length}</span>
              <label className="relative ml-auto text-muted max-sm:w-full">
                <span className="sr-only">Search your projects</span>
                <span className="pointer-events-none absolute inset-y-0 left-3.5 grid place-items-center">
                  <SearchIcon />
                </span>
                <input
                  type="search"
                  name="project-search"
                  autoComplete="off"
                  className="field w-60 pl-10 max-sm:w-full"
                  placeholder="Search…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
            </>
          )}
        </div>

        <Errors errors={loadErrors} />
        {list === undefined ? (
          loadErrors.length === 0 && <Muted>Loading…</Muted>
        ) : list.projects.length === 0 ? (
          <p className="rounded-card border-[1.5px] border-line border-dashed p-8 text-center text-muted">
            Nothing here yet. Name your first one above, or{" "}
            <a className="text-ink underline" href="#/connect">
              connect your coding agent
            </a>{" "}
            and ask it for one.
          </p>
        ) : (
          <>
            <p className="sr-only" role="status">
              {query.trim() !== "" && counted(found.length, "project found", "projects found")}
            </p>
            {found.length === 0 && (
              <Muted>
                No project matches “{query.trim()}”.{" "}
                <button type="button" className="text-ink underline" onClick={() => setQuery("")}>
                  Show them all
                </button>
              </Muted>
            )}
            <ul
              aria-label="Projects"
              className="grid grid-cols-[repeat(auto-fill,minmax(min(280px,100%),1fr))] gap-3"
            >
              {found.map((project) => (
                <ProjectCard key={project.slug} project={project} />
              ))}
            </ul>
          </>
        )}

        {list && list.broken.length > 0 && (
          <details className="mt-6 text-muted">
            <summary className="w-fit">
              {counted(list.broken.length, "folder")} in projects/ could not be read
            </summary>
            <ul className="my-4 grid gap-3 border-line border-l-2 pl-4">
              {list.broken.map((broken) => (
                <li key={broken.slug}>
                  <code>{broken.slug}</code>
                  <Errors errors={broken.errors} />
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>
    </>
  );
};

const NewProject = () => {
  const [name, setName] = useState("");
  const [errors, setErrors] = useState<readonly ValidationError[]>([]);
  const [starting, setStarting] = useState(false);

  const create = async (event: FormEvent) => {
    event.preventDefault();
    setStarting(true);
    const result = await createProject(name.trim());
    setStarting(false);
    if (!result.ok) {
      setErrors(result.errors);
      document.getElementById("new-project-name")?.focus();
      return;
    }
    setErrors([]);
    setName("");
    location.hash = projectHref(result.value.slug);
  };

  return (
    <section>
      <h1 className="font-display font-semibold text-3xl leading-none tracking-tight max-sm:text-2xl">
        What shall we explain?
      </h1>
      <p className="mt-3 text-lg text-muted">
        Name it here, then describe it in the chat or draw it yourself.
      </p>
      <form className="mt-7" onSubmit={create}>
        <label className="sr-only" htmlFor="new-project-name">
          New project
        </label>
        <div className="flex items-center gap-2 rounded-card border-[1.5px] border-line bg-surface p-2 pl-5 shadow-sm transition-colors focus-within:border-ink max-sm:flex-col max-sm:items-stretch max-sm:p-2">
          <input
            className="min-w-0 flex-1 bg-transparent py-2 text-lg outline-none max-sm:px-3"
            id="new-project-name"
            name="project-name"
            autoComplete="off"
            value={name}
            placeholder="How signing in with Google works…"
            onChange={(e) => setName(e.target.value)}
            aria-invalid={errors.length > 0}
            aria-describedby="new-project-errors"
          />
          <button className="btn" type="submit" disabled={starting || name.trim() === ""}>
            Create
            <ArrowIcon />
          </button>
        </div>
        <Errors id="new-project-errors" errors={errors} />
      </form>
      <p className="mt-4 text-muted">
        Working in Cursor, VS Code or Claude?{" "}
        <a className="font-medium text-ink underline" href="#/connect">
          Connect it
        </a>{" "}
        and ask for an explainer there.
      </p>
    </section>
  );
};

/** A project: its name, how far through the gates it is, and when it last changed. */
const ProjectCard = ({ project }: { project: List["projects"][number] }) => {
  const { step, of } = gateProgress(project.gate);
  return (
    <li>
      <a
        className="flex h-full flex-col rounded-card border border-line bg-surface p-5 transition-colors hover:border-ink"
        href={projectHref(project.slug)}
      >
        <span className="line-clamp-2 font-semibold text-lg leading-snug [overflow-wrap:anywhere]">
          {project.name}
        </span>
        <span className="mt-1 text-muted text-sm" title={updatedLabel(project.updatedAt)}>
          Changed {sinceLabel(project.updatedAt, new Date())}
          {project.origin === "mcp" && " · from your agent"}
        </span>
        <span className="mt-auto flex items-center gap-1 pt-6" aria-hidden="true">
          {GATES.map((gate, i) => (
            <span
              key={gate}
              className={`h-1.5 flex-1 rounded-full ${i < step ? "bg-ink" : "bg-line"}`}
            />
          ))}
        </span>
        <span className="mt-2 text-sm" data-gate={project.gate}>
          <span className="font-semibold">{GATE_LABELS[project.gate]}</span>
          <span className="text-muted">
            , step {step} of {of}
          </span>
        </span>
      </a>
    </li>
  );
};
