import { type FormEvent, useEffect, useState } from "react";
import type { ValidationError } from "../schema/errors.ts";
import { MAX_HOUSE_RULES } from "../schema/story.ts";
import { getHouseRules, saveHouseRules } from "./api.ts";
import { Errors } from "./Errors.tsx";
import { SETTINGS_LABELS } from "./labels.ts";
import { Card, HINT, LABEL } from "./ui.tsx";

/**
 * The house rules (SPEC, Brief): the user's rules for every project's story,
 * kept in `house-rules.md` in the projects folder, which agents read first.
 */
export const HouseRules = () => {
  const [saved, setSaved] = useState<string | undefined>();
  const [text, setText] = useState("");
  const [errors, setErrors] = useState<readonly ValidationError[]>([]);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    let open = true;
    void getHouseRules().then((result) => {
      if (!open) return;
      // A file that cannot be read (too long, edited by hand) is named, and new rules can replace it.
      if (!result.ok) setErrors(result.errors);
      const text = result.ok ? result.value.text : "";
      setSaved(text);
      setText(text);
    });
    return () => {
      open = false;
    };
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    const result = await saveHouseRules(text);
    setSaving(false);
    if (!result.ok) return setErrors(result.errors);
    setErrors([]);
    setSaved(result.value.text);
    setJustSaved(true);
  };

  return (
    <Card
      title={SETTINGS_LABELS.story}
      about="Rules every video's story follows, over the guide's own advice. Your agents read them too."
    >
      <form className="mt-5 grid gap-1.5" onSubmit={submit}>
        <label className={LABEL} htmlFor="house-rules">
          House rules
        </label>
        <textarea
          id="house-rules"
          className="field min-h-36"
          aria-describedby="house-rules-hint"
          value={text}
          maxLength={MAX_HOUSE_RULES}
          disabled={saved === undefined}
          placeholder={"- No jargon.\n- End with a link to the docs."}
          onChange={(e) => {
            setText(e.target.value);
            setJustSaved(false);
          }}
        />
        <p id="house-rules-hint" className={HINT}>
          Kept in <code>house-rules.md</code> in the projects folder, where you can edit or share it
          by hand.
        </p>
        <div className="mt-3 flex items-center gap-3">
          <button className="btn" type="submit" disabled={saving || text === saved}>
            Save the house rules
          </button>
          {justSaved && text === saved && (
            <span className="text-muted" role="status">
              Saved.
            </span>
          )}
        </div>
        <Errors errors={errors} />
      </form>
    </Card>
  );
};
