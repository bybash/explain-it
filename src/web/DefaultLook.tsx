import { useEffect, useState } from "react";
import type { ValidationError } from "../schema/errors.ts";
import { clearDefaultLook, getDefaultLook } from "./api.ts";
import { lookSummary } from "./default-look.ts";
import { Errors } from "./Errors.tsx";
import { SETTINGS_LABELS } from "./labels.ts";
import { Card } from "./ui.tsx";

/**
 * The default look (4.7, decision 079) in Settings: what every new project
 * starts from, kept from a project's Style gate, and a way to forget it,
 * which `onForget` tells the section above: its sound and voice go too.
 */
export const DefaultLook = ({ onForget }: { readonly onForget: () => void }) => {
  const [look, setLook] = useState<Readonly<Record<string, unknown>> | null | undefined>();
  const [errors, setErrors] = useState<readonly ValidationError[]>([]);

  useEffect(() => {
    let open = true;
    void getDefaultLook().then((result) => {
      if (!open) return;
      if (result.ok) setLook(result.value.look?.config ?? null);
      else setErrors(result.errors);
    });
    return () => {
      open = false;
    };
  }, []);

  const clear = async () => {
    const result = await clearDefaultLook();
    if (!result.ok) return setErrors(result.errors);
    setErrors([]);
    setLook(result.value.look?.config ?? null);
    onForget();
  };

  const lines = look ? lookSummary(look) : [];
  return (
    <Card title={SETTINGS_LABELS.look}>
      {look === undefined ? null : look === null ? (
        <p className="mt-1 max-w-[62ch] text-muted">
          None: new projects start from our own look. To keep a project's look for the next ones,
          use <strong>Use this look for new projects</strong> at its Style gate.
        </p>
      ) : (
        <>
          <p className="mt-1 max-w-[62ch] text-muted">
            New projects start from this look, its sound and voice among it, so your agent does not
            ask about them.
          </p>
          <ul className="mt-4 grid list-disc gap-1 pl-5" aria-label="The default look">
            {(lines.length > 0 ? lines : ["The defaults, with your sound settings"]).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <button className="btn btn-secondary mt-5" type="button" onClick={() => void clear()}>
            Forget the default look
          </button>
        </>
      )}
      <Errors errors={errors} />
    </Card>
  );
};
