import { useEffect, useState } from "react";
import { type Explained, parseExplain } from "../explain/parse.ts";
import type { ValidationError } from "../schema/errors.ts";
import { textFromPayload } from "../share/link.ts";
import { importExplainProject } from "./api.ts";
import { Errors } from "./Errors.tsx";
import { projectHref } from "./route.ts";
import { Muted, PageTitle } from "./ui.tsx";

type Read =
  | { readonly state: "reading" }
  | { readonly state: "read"; readonly text: string; readonly explained: Explained }
  | { readonly state: "broken"; readonly errors: readonly ValidationError[] };

/**
 * A project a "make your own" link carries (12.4): what it is, and a button
 * that makes it here. Nothing is made until the user asks, since anyone can
 * send a link.
 */
export const MakeFromLink = ({ payload }: { payload: string }) => {
  const [read, setRead] = useState<Read>({ state: "reading" });
  const [making, setMaking] = useState(false);
  const [errors, setErrors] = useState<readonly ValidationError[]>([]);

  useEffect(() => {
    let current = true;
    void (async () => {
      const text = await textFromPayload(payload);
      if (!current) return;
      if (!text.ok) return setRead({ state: "broken", errors: text.errors });
      const explained = parseExplain(text.value);
      setRead(
        explained.ok
          ? { state: "read", text: text.value, explained: explained.value }
          : { state: "broken", errors: explained.errors },
      );
    })();
    return () => {
      current = false;
    };
  }, [payload]);

  const make = async (text: string) => {
    setMaking(true);
    const made = await importExplainProject(text);
    setMaking(false);
    if (!made.ok) return setErrors(made.errors);
    location.hash = projectHref(made.value.slug);
  };

  if (read.state === "reading") return <Muted>Reading the link…</Muted>;
  if (read.state === "broken")
    return (
      <section>
        <PageTitle>This link carries no project</PageTitle>
        <Errors errors={read.errors} />
      </section>
    );
  const { graph, storyboard, look } = read.explained;
  const scenes = storyboard?.scenes ?? [];
  const beats = scenes.reduce((sum, scene) => sum + scene.beats.length, 0);
  return (
    <section>
      <PageTitle>Make your own from this</PageTitle>
      <p className="mt-4">
        <strong>{graph.title}</strong>: {graph.nodes.length} parts, {scenes.length}{" "}
        {scenes.length === 1 ? "scene" : "scenes"}, {beats} steps.
      </p>
      <Muted>
        It opens at its Graph gate, so you approve the graph and the script before anything is made
        into a video.{" "}
        {look
          ? "Its look is the one the text gives, over your default."
          : "Its look starts from your default."}
      </Muted>
      <button className="btn mt-4" type="button" disabled={making} onClick={() => make(read.text)}>
        Make the project
      </button>
      <Errors errors={errors} />
      <details className="mt-8">
        <summary className="w-fit font-semibold">The explain block</summary>
        <pre className="mt-2 overflow-x-auto rounded-box border border-line bg-surface p-4 font-mono text-sm">
          {read.text}
        </pre>
      </details>
    </section>
  );
};
