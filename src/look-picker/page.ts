// The look picker (4.8, decision 084): an MCP App the chat draws when the
// agent calls `show_look_picker`. It speaks the MCP Apps protocol with the
// host, JSON-RPC by postMessage, as the interactive page does (decision 062):
// it reads the questions from the tool's result, plays samples with
// `look_sample`, saves with `set_style`, and tells the agent in the chat.

import { NO_MUSIC, NO_VOICE } from "../guidance/look.ts";
import { lookAnswers } from "../guidance/look-form.ts";
import { LOGO_MAX_BYTES, LOGO_MAX_MB } from "../schema/config.ts";
import { formatErrors } from "../schema/errors.ts";
import {
  LOOK_PICKER_APP,
  type LookPickerData,
  LookPickerDataSchema,
  SWATCH_KEYS,
} from "../schema/look-picker.ts";
import { TOOL_NAMES } from "../schema/mcp.ts";
import { MCP_APPS } from "../schema/mcp-apps.ts";

type Message = {
  readonly jsonrpc?: unknown;
  readonly id?: unknown;
  readonly method?: unknown;
  readonly params?: unknown;
  readonly result?: unknown;
  readonly error?: unknown;
};

/** How long a request waits for the host: a voice sample may load the voice model first. */
const ANSWER_WITHIN_MS = 120_000;

const field = (value: unknown, key: string): unknown =>
  typeof value === "object" && value !== null && key in value
    ? (value as Record<string, unknown>)[key]
    : undefined;

const post = (message: Record<string, unknown>): void =>
  window.parent.postMessage({ jsonrpc: "2.0", ...message }, "*");

const waiting = new Map<number, (message: Message) => void>();
let lastId = 0;

/** A request to the host, and its answer, or an error once the time runs out. */
const ask = (method: string, params: unknown): Promise<Message> => {
  lastId += 1;
  const id = lastId;
  return new Promise((resolve) => {
    const late = setTimeout(() => {
      waiting.delete(id);
      resolve({ error: { message: `no answer in ${ANSWER_WITHIN_MS / 1000} s` } });
    }, ANSWER_WITHIN_MS);
    waiting.set(id, (message) => {
      clearTimeout(late);
      resolve(message);
    });
    post({ id, method, params });
  });
};

/** A tool's first text content, or its error, from the host's answer. */
const answerOf = (message: Message): { ok: true; result: unknown } | { ok: false; why: string } => {
  const said = field(message.error, "message");
  if (message.error !== undefined)
    return { ok: false, why: typeof said === "string" ? said : JSON.stringify(message.error) };
  const content = field(message.result, "content");
  const first = Array.isArray(content) ? content[0] : undefined;
  if (field(message.result, "isError") === true)
    return { ok: false, why: String(field(first, "text") ?? "the tool refused") };
  return { ok: true, result: message.result };
};

/** The picker's data from the tool's result: its `_meta`, else its text, which every host passes. */
const dataIn = (result: unknown): LookPickerData | undefined => {
  const content = field(result, "content");
  const text = field(Array.isArray(content) ? content[0] : undefined, "text");
  const candidates = [field(field(result, "_meta"), LOOK_PICKER_APP.metaKey)];
  if (typeof text === "string")
    try {
      candidates.push(JSON.parse(text));
    } catch {
      // Not the picker's data.
    }
  for (const candidate of candidates) {
    const parsed = LookPickerDataSchema.safeParse(candidate);
    if (parsed.success) return parsed.data;
  }
  return undefined;
};

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> & Record<string, unknown> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children);
  return node;
};

/** Plays a sample from `look_sample`, saying why when there is none. */
const playSample = async (args: Record<string, unknown>, button: HTMLButtonElement) => {
  button.disabled = true;
  button.textContent = "…";
  const answer = answerOf(
    await ask("tools/call", { name: LOOK_PICKER_APP.sampleTool, arguments: args }),
  );
  button.disabled = false;
  button.textContent = "▶";
  button.title = answer.ok ? "Listen" : `No sample: ${answer.why}`;
  if (!answer.ok) return;
  const content = field(answer.result, "content");
  const audio = Array.isArray(content) ? content[0] : undefined;
  const data = field(audio, "data");
  if (typeof data === "string") void new Audio(`data:audio/wav;base64,${data}`).play();
};

/** One question as radio choices, the suggestion picked; with a play button where there is a sample. */
const choices = (
  name: string,
  legend: string,
  options: readonly string[],
  picked: string,
  sample?: (value: string) => Record<string, unknown> | undefined,
) =>
  el(
    "fieldset",
    {},
    el("legend", {}, legend),
    el(
      "div",
      { className: "choices" },
      ...options.map((value) => {
        const args = sample?.(value);
        const play = args
          ? el("button", { type: "button", className: "play", textContent: "▶", title: "Listen" })
          : undefined;
        play?.addEventListener("click", () => void playSample(args ?? {}, play));
        return el(
          "label",
          { className: "chip" },
          el("input", { type: "radio", name, value, checked: value === picked }),
          value,
          ...(play ? [play] : []),
        );
      }),
    ),
  );

/** The palettes as swatches: background, surface, accent and text, in the mode picked. */
const palettes = (data: LookPickerData, picked: string, legend: string) =>
  el(
    "fieldset",
    {},
    el("legend", {}, legend),
    el(
      "div",
      { className: "choices" },
      ...Object.keys(data.palettes).map((name) =>
        el(
          "label",
          { className: "swatch" },
          el("input", { type: "radio", name: "palette", value: name, checked: name === picked }),
          stripesFor(name),
          el("span", {}, name),
        ),
      ),
    ),
  );

/** An empty strip of a palette's colours, which `paint` fills in the mode picked. */
const stripesFor = (name: string) => {
  const stripes = el("div", { className: "stripes" });
  stripes.dataset.palette = name;
  return stripes;
};

/** Draws each swatch in the mode picked: dark shows the dark colours, light and both the light ones. */
const paint = (form: HTMLFormElement, data: LookPickerData) => {
  const mode = new FormData(form).get("mode") === "dark" ? "dark" : "light";
  for (const stripes of form.querySelectorAll<HTMLElement>(".stripes")) {
    const colours = data.palettes[stripes.dataset.palette ?? ""]?.[mode];
    if (!colours) continue;
    stripes.replaceChildren(
      ...SWATCH_KEYS.map((key) => colours[key]).map((colour) => {
        const stripe = el("span");
        // A property, not a style attribute's text: a colour cannot add a rule.
        stripe.style.backgroundColor = colour;
        return stripe;
      }),
    );
  }
};

/** Reads a dropped or picked image as a data URL, for `set_style`'s logo. */
const asDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

/** Draws the picker for `data`, and saves what the user picks. */
const draw = (data: LookPickerData): void => {
  const main = document.getElementById("picker") as HTMLElement;
  const form = el("form", { className: "fields" });
  form.style.display = "grid";
  form.style.gap = "12px";
  let logo: string | undefined;
  for (const q of data.questions) {
    if (q.key === "palette") form.append(palettes(data, q.suggestion, q.question));
    else if (q.key === "voice")
      form.append(
        choices("voice", q.question, q.choices, q.suggestion, (voice) =>
          voice === NO_VOICE ? undefined : { slug: data.slug, kind: "voice", voice },
        ),
      );
    else if (q.key === "music")
      form.append(
        choices("music", q.question, q.choices, q.suggestion, (mood) =>
          mood === NO_MUSIC ? undefined : { slug: data.slug, kind: "music", mood },
        ),
      );
    else if (q.key === "logo") {
      const preview = el("span", { className: "logo" });
      const input = el("input", {
        type: "file",
        accept: "image/svg+xml,image/png,image/jpeg,image/webp",
      });
      const take = async (file: File | undefined) => {
        logo = undefined;
        if (file && file.size > LOGO_MAX_BYTES)
          return void preview.replaceChildren(
            el("span", { role: "alert" }, `larger than ${LOGO_MAX_MB} MB: pick a smaller image`),
          );
        logo = file ? await asDataUrl(file).catch(() => undefined) : undefined;
        preview.replaceChildren(
          ...(logo
            ? [el("img", { src: logo, alt: "The logo" })]
            : file
              ? [el("span", { role: "alert" }, "could not read that file")]
              : []),
        );
      };
      input.addEventListener("change", () => void take(input.files?.[0]));
      const zone = el(
        "fieldset",
        { className: "drop" },
        el(
          "legend",
          {},
          "A logo in a corner of the video? Drop an image here, or pick one; none leaves it out.",
        ),
        el("div", { className: "row" }, input, preview),
      );
      zone.addEventListener("dragover", (event) => {
        event.preventDefault();
        zone.classList.add("over");
      });
      zone.addEventListener("dragleave", () => zone.classList.remove("over"));
      zone.addEventListener("drop", (event) => {
        event.preventDefault();
        zone.classList.remove("over");
        void take(event.dataTransfer?.files[0]);
      });
      form.append(zone);
    } else if (q.key === "titleCard")
      form.append(
        el(
          "fieldset",
          {},
          el("legend", {}, q.question),
          el(
            "div",
            { className: "row" },
            el(
              "label",
              { className: "chip" },
              el("input", { type: "checkbox", name: "titleCard", checked: true }),
              "yes",
            ),
            el("input", {
              type: "text",
              name: "titleCardText",
              value: data.title,
              ariaLabel: "The title",
            }),
          ),
        ),
      );
    else if (q.key === "endCard")
      form.append(
        el(
          "fieldset",
          {},
          el("legend", {}, q.question),
          el(
            "div",
            { className: "row" },
            el(
              "label",
              { className: "chip" },
              el("input", { type: "checkbox", name: "endCard" }),
              "yes",
            ),
            el("input", {
              type: "text",
              name: "endCardHeadline",
              placeholder: "Headline",
              ariaLabel: "The headline",
            }),
            el("input", {
              type: "url",
              name: "endCardLink",
              placeholder: "https://…",
              ariaLabel: "The link",
            }),
          ),
        ),
      );
    else form.append(choices(q.key, q.question, q.choices, q.suggestion));
  }
  const keep = el("input", { type: "checkbox", name: "saveAsDefault" });
  const save = el("button", { type: "button", textContent: "Save the look" });
  const status = el("p", { role: "status" } as Record<string, unknown>);
  form.append(
    el("label", { className: "row" }, keep, "Keep this look for my new projects"),
    el("div", { className: "row" }, save, status),
  );
  // A click, not the form's submit: hosts sandbox the page, and a sandbox without forms blocks submitting.
  save.addEventListener("click", async () => {
    const fields = new FormData(form);
    const value = (name: string) => String(fields.get(name) ?? "");
    const content: Record<string, string> = {};
    for (const q of data.questions)
      if (q.key === "titleCard" || q.key === "endCard")
        content[q.key] = fields.get(q.key) ? "yes" : "no";
      else if (q.key !== "logo") content[q.key] = value(q.key);
    for (const name of ["titleCardText", "endCardHeadline", "endCardLink"])
      content[name] = value(name);
    const style = lookAnswers(data.questions, content);
    status.setAttribute("role", "status");
    if (!style.ok) {
      status.setAttribute("role", "alert");
      status.textContent = formatErrors(style.errors).join("; ");
      return;
    }
    save.disabled = true;
    status.textContent = "Saving…";
    const answer = answerOf(
      await ask("tools/call", {
        name: TOOL_NAMES.setStyle,
        arguments: {
          slug: data.slug,
          config: style.value.config,
          ...(logo ? { logo: { light: { dataUrl: logo } } } : {}),
          lookChosen: true,
          ...(keep.checked ? { saveAsDefault: true } : {}),
        },
      }),
    );
    save.disabled = false;
    if (!answer.ok) {
      status.setAttribute("role", "alert");
      status.textContent = answer.why;
      return;
    }
    status.textContent = "Saved. If the agent does not go on, tell it to.";
    const said = await ask(MCP_APPS.message, {
      role: "user",
      content: [
        {
          type: "text",
          text: `I chose the look of "${data.title}" in the picker${keep.checked ? ", and kept it for my new projects" : ""}. Go on.`,
        },
      ],
    });
    if (said.error !== undefined) status.textContent = "Saved. Tell the agent to go on.";
    else status.textContent = "Saved, and the agent was told.";
  });
  main.replaceChildren(el("h1", {}, `How should "${data.title}" look?`), form);
  paint(form, data);
  form.addEventListener("change", (event) => {
    if ((event.target as HTMLInputElement).name === "mode") paint(form, data);
  });
};

/** Tells the host the page's size whenever it changes, so the chat makes room. */
const reportHeight = (): void => {
  let last = "";
  const report = () => {
    const { width, height } = document.documentElement.getBoundingClientRect();
    const key = `${Math.ceil(width)}x${Math.ceil(height)}`;
    if (key === last) return;
    last = key;
    post({
      method: MCP_APPS.sizeChanged,
      params: { width: Math.ceil(width), height: Math.ceil(height) },
    });
  };
  new ResizeObserver(report).observe(document.documentElement);
  report();
};

window.addEventListener("message", (event: MessageEvent<Message>) => {
  if (event.source !== window.parent) return;
  const message = event.data;
  if (typeof message !== "object" || message === null || message.jsonrpc !== "2.0") return;
  const answered = typeof message.id === "number" ? waiting.get(message.id) : undefined;
  if (answered && message.method === undefined) {
    waiting.delete(message.id as number);
    answered(message);
    return;
  }
  if (message.method === MCP_APPS.toolResult) {
    const data = dataIn(message.params);
    if (data) draw(data);
    else
      (document.getElementById("picker") as HTMLElement).replaceChildren(
        el(
          "p",
          { role: "alert" } as Record<string, unknown>,
          "The chat passed no project to pick a look for.",
        ),
      );
    return;
  }
  // The host's own requests (ping, ui/resource-teardown) need only an answer.
  if (message.id !== undefined && typeof message.method === "string")
    post({ id: message.id, result: {} });
});

void ask(MCP_APPS.initialize, {
  appInfo: { name: "explain-it-look-picker", version: "1" },
  appCapabilities: { availableDisplayModes: ["inline"] },
  protocolVersion: MCP_APPS.protocolVersion,
}).then(() => {
  post({ method: MCP_APPS.initialized, params: {} });
  reportHeight();
});
