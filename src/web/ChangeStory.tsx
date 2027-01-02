import { useEffect, useId, useState } from "react";
import { HOSTED_APP_URL } from "../schema/address.ts";
import type { OpenedProject } from "../schema/api.ts";
import type { ValidationError } from "../schema/errors.ts";
import { editLink, linkPayload } from "../share/link.ts";
import { getExplain, putExplain } from "./api.ts";
import { Errors } from "./Errors.tsx";
import { HINT, Saved } from "./ui.tsx";

/**
 * How the graph and the script are changed (20.11): in the chat, in the
 * project's own text file, or in the online editor, whose copy comes back
 * here. The link to the editor carries the story after its `#`, which a
 * browser does not send.
 */
export const ChangeStory = ({ opened }: { opened: OpenedProject }) => {
  const { slug } = opened;
  const made = opened.graph !== null;
  const [editor, setEditor] = useState<string>();
  const [errors, setErrors] = useState<readonly ValidationError[]>([]);
  const [sending, setSending] = useState(false);
  const [taken, setTaken] = useState<readonly string[]>();
  const heading = useId();

  // Made before it is pressed, as a browser opens a tab only for a press that needs no waiting.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a project opened again may say something else.
  useEffect(() => {
    let current = true;
    void (async () => {
      const file = await getExplain(slug);
      if (!file.ok || file.value.text === null) return;
      const link = editLink(HOSTED_APP_URL, await linkPayload(file.value.text), `${slug}.explain`);
      if (current) setEditor(link);
    })();
    return () => {
      current = false;
    };
  }, [slug, opened]);

  const bring = async (file: File) => {
    setSending(true);
    setTaken(undefined);
    const result = await putExplain(slug, await file.text());
    setSending(false);
    setErrors(result.ok ? [] : result.errors);
    if (result.ok) setTaken(result.value.notes);
  };

  return (
    <section aria-labelledby={heading}>
      <h3 id={heading} className="font-semibold text-lg">
        {made ? "Change the graph or the script" : "Start without the chat"}
      </h3>
      <p className={`mt-1 ${HINT}`}>
        {made
          ? "Ask in the chat, or ask your coding agent. Or change it yourself:"
          : "Describe the flow in the chat, or bring a story you have."}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {made && editor && (
          <a className="btn" href={editor} target="_blank" rel="noopener noreferrer">
            Open a copy in the online editor
          </a>
        )}
        <label
          className={`btn btn-secondary cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 ${sending ? "opacity-50" : ""}`}
        >
          Bring back a .explain file
          <input
            type="file"
            accept=".explain"
            className="sr-only"
            disabled={sending}
            onChange={(event) => {
              const [file] = event.target.files ?? [];
              // The same file can be brought again after another change.
              event.target.value = "";
              if (file) void bring(file);
            }}
          />
        </label>
        {taken && <Saved>{taken.map((note) => ` ${note}`)}</Saved>}
      </div>
      <Errors className="mt-3" errors={errors} />
      {made && (
        <ul className={`mt-3 list-disc pl-5 ${HINT}`}>
          <li>
            The online editor opens in a new tab. Your story is in the link and is not uploaded.
            When you are done: Publish, Save as .explain, then bring that file back here. It
            replaces this project's graph, script and look.
          </li>
          <li>
            Or edit <code>{slug}/project.explain</code>, in your projects folder, in any text
            editor, then reload this page.
          </li>
        </ul>
      )}
    </section>
  );
};
