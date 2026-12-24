import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from "react";
import type { ValidationError } from "../schema/errors.ts";
import {
  ENV_NAMES,
  modelAfterSwitch,
  modelChoices,
  openingModel,
  PROVIDERS,
  presetModel,
  providerOf,
  type SettingsView,
} from "../schema/settings.ts";
import { AgentDefaults } from "./AgentDefaults.tsx";
import { getSettings, saveSettings } from "./api.ts";
import { DefaultLook } from "./DefaultLook.tsx";
import { Errors } from "./Errors.tsx";
import { FromEnvironment } from "./FromEnvironment.tsx";
import { HouseRules } from "./HouseRules.tsx";
import { SETTINGS_LABELS } from "./labels.ts";
import { ModelPicker } from "./ModelPicker.tsx";
import { SETTINGS_SECTIONS, type SettingsSection, settingsHref } from "./route.ts";
import { formOf, type SettingsForm, settingsChanges } from "./settings-form.ts";
import { Card, HINT, LABEL, Muted, PageTitle } from "./ui.tsx";

/**
 * The settings, a part at a time, with a menu beside it. Every part stays in
 * the page, so nothing typed in one is lost by looking at another. The sound
 * and voice of the default look show in two parts: each reads them again when
 * the other changes them.
 */
export const Settings = ({
  section = "model",
}: {
  readonly section?: SettingsSection | undefined;
}) => {
  const [looks, setLooks] = useState(0);
  const [forgotten, setForgotten] = useState(0);
  const parts: Readonly<Record<SettingsSection, ReactNode>> = {
    model: <ModelSettings />,
    story: <HouseRules />,
    agent: <AgentDefaults key={forgotten} onLook={() => setLooks((n) => n + 1)} />,
    look: <DefaultLook key={looks} onForget={() => setForgotten((n) => n + 1)} />,
  };
  return (
    <>
      <PageTitle>Settings</PageTitle>
      <div className="mt-8 grid grid-cols-[210px_minmax(0,680px)] items-start gap-10 max-[960px]:grid-cols-1 max-[960px]:gap-5">
        <nav
          aria-label="Settings"
          className="sticky top-6 grid gap-0.5 max-[960px]:static max-[960px]:flex max-[960px]:flex-wrap"
        >
          {SETTINGS_SECTIONS.map((id) => (
            <a
              key={id}
              href={settingsHref(id)}
              aria-current={id === section ? "page" : undefined}
              className="rounded-box px-3 py-2 font-medium text-muted transition-colors hover:text-ink aria-[current=page]:bg-surface aria-[current=page]:font-semibold aria-[current=page]:text-ink"
            >
              {SETTINGS_LABELS[id]}
            </a>
          ))}
        </nav>
        <div>
          {SETTINGS_SECTIONS.map((id) => (
            <div key={id} hidden={id !== section}>
              {parts[id]}
            </div>
          ))}
        </div>
      </div>
    </>
  );
};

const ABOUT_MODEL = (
  <>
    Drafts the graph and the script in the chat. OpenRouter by default, or any OpenAI-compatible
    endpoint. Kept in <code>.env</code> on this machine.
  </>
);

/**
 * The LLM settings: the endpoint, chosen by provider or typed, the model and
 * the key. Saved to `.env`; the key is shown only by its last characters.
 */
const ModelSettings = () => {
  const [view, setView] = useState<SettingsView | undefined>();
  const [form, setForm] = useState<SettingsForm | undefined>();
  const [errors, setErrors] = useState<readonly ValidationError[]>([]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const show = useCallback((next: SettingsView) => {
    setView(next);
    setForm(formOf(next));
  }, []);

  useEffect(() => {
    void getSettings().then((result) =>
      result.ok ? show(result.value) : setErrors(result.errors),
    );
  }, [show]);

  if (!view || !form)
    return (
      <Card title={SETTINGS_LABELS.model} about={ABOUT_MODEL}>
        {errors.length === 0 ? <Muted>Loading…</Muted> : <Errors errors={errors} />}
      </Card>
    );

  const locked = (field: SettingsView["fromEnvironment"][number]) =>
    view.fromEnvironment.includes(field);
  const change = (patch: Partial<SettingsForm>) => {
    setForm({ ...form, ...patch });
    setSaved(false);
  };
  const provider = providerOf(form.baseUrl);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    const result = await saveSettings(settingsChanges(view, { ...form, saveModel: true }));
    setSaving(false);
    if (!result.ok) return setErrors(result.errors);
    setErrors([]);
    show(result.value);
    setSaved(true);
  };

  return (
    <Card title={SETTINGS_LABELS.model} about={ABOUT_MODEL}>
      <form className="mt-5 grid gap-5" onSubmit={submit}>
        <div className="grid gap-1.5">
          <label className={LABEL} htmlFor="settings-provider">
            Provider
          </label>
          <select
            className="field"
            id="settings-provider"
            value={provider}
            disabled={locked("baseUrl")}
            onChange={(e) => {
              const preset = PROVIDERS.find((p) => p.id === e.target.value);
              const baseUrl = preset ? preset.baseUrl : "";
              // A model still as suggested follows the endpoint: its preset's own, or none to type. One the user chose is kept.
              const suggested =
                (view.modelIsSuggested && form.model === view.model) ||
                (form.baseUrl !== view.baseUrl && form.model === openingModel(form.baseUrl));
              // Custom clears the URL for the user to type their endpoint's.
              // One picked from the old provider's list goes, as the new one names its models its own way.
              change({
                baseUrl,
                model: suggested ? openingModel(baseUrl) : modelAfterSwitch(form.model, baseUrl),
              });
              if (!preset) document.getElementById("settings-base-url")?.focus();
            }}
          >
            {PROVIDERS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
            <option value="custom">Custom endpoint</option>
          </select>
        </div>

        <div className="grid gap-1.5">
          <label className={LABEL} htmlFor="settings-base-url">
            Base URL
          </label>
          <input
            className="field"
            id="settings-base-url"
            value={form.baseUrl}
            disabled={locked("baseUrl")}
            spellCheck={false}
            autoComplete="off"
            onChange={(e) => change({ baseUrl: e.target.value })}
          />
          {locked("baseUrl") && <FromEnvironment variable={ENV_NAMES.baseUrl} />}
        </div>

        <div className="grid gap-1.5">
          <label className={LABEL} htmlFor="settings-model">
            Model
          </label>
          <ModelPicker
            key={provider}
            className="field"
            id="settings-model"
            choices={modelChoices(provider)}
            model={form.model}
            disabled={locked("model")}
            placeholder={presetModel(form.baseUrl)}
            pick={(model) => change({ model })}
          />
          {locked("model") ? (
            <FromEnvironment variable={ENV_NAMES.model} />
          ) : (
            view.modelIsSuggested && (
              <p className={HINT}>Suggested; saving keeps it, or pick another.</p>
            )
          )}
        </div>

        <div className="grid gap-1.5">
          <label className={LABEL} htmlFor="settings-key">
            API key
          </label>
          <input
            className="field"
            id="settings-key"
            type="password"
            autoComplete="off"
            value={form.apiKey}
            disabled={locked("apiKey") || form.removeKey}
            placeholder={
              view.key.state === "set" ? `Saved: ${view.key.hint}` : "None yet; paste a key"
            }
            onChange={(e) => change({ apiKey: e.target.value })}
          />
          {locked("apiKey") && view.key.state === "set" ? (
            <FromEnvironment variable={view.key.variable} />
          ) : view.key.state === "set" ? (
            <label className="flex items-center gap-2 text-muted text-sm">
              <input
                type="checkbox"
                checked={form.removeKey}
                onChange={(e) => change({ removeKey: e.target.checked, apiKey: "" })}
              />
              Remove the saved key
            </label>
          ) : (
            (provider === "ollama" || provider === "lmstudio") && (
              <p className={HINT}>A local model needs no key.</p>
            )
          )}
        </div>

        <div className="flex items-center gap-3">
          <button className="btn" type="submit" disabled={saving}>
            Save
          </button>
          {saved && (
            <span className="text-muted" role="status">
              Saved to .env
            </span>
          )}
        </div>
        <Errors errors={errors} />
      </form>
    </Card>
  );
};
