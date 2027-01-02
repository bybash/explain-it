// The VS Code extension (14.6, decision 143): a `.explain` file with its
// mistakes underlined and, beside it, playing; and `explain-it` blocks
// playing in the editor's own Markdown preview. It sends nothing anywhere.
import { randomBytes } from "node:crypto";
import { basename } from "node:path";
import {
  commands,
  Diagnostic,
  DiagnosticSeverity,
  type ExtensionContext,
  env,
  languages,
  Range,
  type TextDocument,
  Uri,
  ViewColumn,
  type WebviewPanel,
  window,
  workspace,
} from "vscode";
import { PLAYER_SCRIPT } from "../player/files.ts";
import { HOSTED_APP_URL } from "../schema/address.ts";
import { type MarkdownIt, playsInPreview } from "./markdown-preview.ts";
import { type Mistake, mistakesIn } from "./mistakes.ts";
import { type FromPage, previewPage, type ToPage } from "./preview-page.ts";

/** The language's id and the command's, as `vscode/package.json` names them. */
const LANGUAGE = "explain-it";
const PREVIEW = "explain-it.preview";
/** How long after the last key a file is read again. */
const SETTLE_MS = 200;

const titleOf = (uri: Uri): string => `Preview ${basename(uri.path)}`;

const underline = ({ line, from, to, message }: Mistake): Diagnostic => {
  const found = new Diagnostic(new Range(line, from, line, to), message, DiagnosticSeverity.Error);
  found.source = "Explain It";
  return found;
};

export const activate = (context: ExtensionContext) => {
  const mistakes = languages.createDiagnosticCollection(LANGUAGE);
  const previews = new Map<string, WebviewPanel>();
  const waiting = new Map<string, NodeJS.Timeout>();
  context.subscriptions.push(mistakes);

  /** Reads a file as it is in the editor, saved or not: underlines what is wrong, and plays it where it is previewed. */
  const read = async (document: TextDocument): Promise<void> => {
    const { uri, version } = document;
    const text = document.getText();
    const found = await mistakesIn(text);
    // Changed or closed meanwhile: that one is read on its own.
    if (document.isClosed || document.version !== version) return;
    mistakes.set(uri, found.map(underline));
    const [first] = found;
    const message: ToPage = first
      ? { mistake: `Line ${first.line + 1}: ${first.message}` }
      : { story: text };
    previews.get(uri.toString())?.webview.postMessage(message);
  };
  const readSoon = (document: TextDocument): void => {
    const key = document.uri.toString();
    clearTimeout(waiting.get(key));
    waiting.set(
      key,
      setTimeout(() => {
        waiting.delete(key);
        void read(document);
      }, SETTLE_MS),
    );
  };

  const readOpen = (key: string): void => {
    const document = workspace.textDocuments.find(({ uri }) => uri.toString() === key);
    if (document) void read(document);
  };
  /** A file given another name keeps its preview. */
  const follow = (from: Uri, to: Uri): void => {
    const panel = previews.get(from.toString());
    if (!panel) return;
    previews.delete(from.toString());
    previews.set(to.toString(), panel);
    panel.title = titleOf(to);
    readOpen(to.toString());
  };

  const preview = (document: TextDocument): void => {
    const key = document.uri.toString();
    const open = previews.get(key);
    if (open) {
      open.reveal(undefined, true);
      return;
    }
    const files = Uri.joinPath(context.extensionUri, "dist");
    const name = basename(document.uri.path);
    const panel = window.createWebviewPanel(
      PREVIEW,
      titleOf(document.uri),
      { viewColumn: ViewColumn.Beside, preserveFocus: true },
      // Kept while another tab hides it: it would start over on its first step.
      { enableScripts: true, localResourceRoots: [files], retainContextWhenHidden: true },
    );
    previews.set(key, panel);
    /** The address it is kept by now, which a new name for its file changes. */
    const keptBy = () => [...previews].find(([, kept]) => kept === panel)?.[0];
    panel.onDidDispose(() => previews.delete(keptBy() ?? key));
    panel.webview.onDidReceiveMessage((message: FromPage) => {
      if ("ready" in message) readOpen(keptBy() ?? key);
      else if (message.open.startsWith("https://"))
        void env.openExternal(Uri.parse(message.open, true));
    });
    panel.webview.html = previewPage({
      title: name,
      player: panel.webview.asWebviewUri(Uri.joinPath(files, PLAYER_SCRIPT)).toString(),
      source: panel.webview.cspSource,
      nonce: randomBytes(16).toString("hex"),
      app: HOSTED_APP_URL,
    });
  };

  const ours = (document: TextDocument | undefined): document is TextDocument =>
    document?.languageId === LANGUAGE;
  context.subscriptions.push(
    commands.registerCommand(PREVIEW, () => {
      const document = window.activeTextEditor?.document;
      if (ours(document)) preview(document);
      else void window.showInformationMessage("Open a .explain file to see it play.");
    }),
    workspace.onDidOpenTextDocument((document) => {
      if (ours(document)) void read(document);
    }),
    workspace.onDidChangeTextDocument(({ document }) => {
      if (ours(document)) readSoon(document);
    }),
    workspace.onDidRenameFiles(({ files }) => {
      for (const { oldUri, newUri } of files) follow(oldUri, newUri);
    }),
    workspace.onDidCloseTextDocument((document) => mistakes.delete(document.uri)),
    {
      dispose: () => {
        for (const timer of waiting.values()) clearTimeout(timer);
        for (const panel of previews.values()) panel.dispose();
      },
    },
  );
  for (const document of workspace.textDocuments) if (ours(document)) void read(document);

  return { extendMarkdownIt: <T extends MarkdownIt>(md: T): T => playsInPreview(md) };
};
