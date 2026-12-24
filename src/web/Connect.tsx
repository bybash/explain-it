import { useState } from "react";
import { MCP_PATH } from "../schema/mcp.ts";
import { type AgentConnection, agentConnections } from "./connect.ts";
import { Lede, PageTitle, Pill } from "./ui.tsx";

/** Text to paste, with a button that copies it. */
const Pasted = ({ text, label }: { text: string; label: string }) => {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  // No clipboard away from 127.0.0.1 over plain HTTP: then the text is there to select.
  const copy = () => {
    const done = navigator.clipboard?.writeText(text) ?? Promise.reject();
    void done.then(
      () => setCopied(true),
      () => setFailed(true),
    );
  };
  return (
    <div className="flex items-start gap-2 rounded-box border border-line bg-sunk p-1.5 pl-3.5">
      <pre className="min-w-0 flex-1 whitespace-pre-wrap py-1.5 font-mono text-sm [overflow-wrap:anywhere]">
        {text}
      </pre>
      <Pill onClick={copy} aria-label={`Copy ${label}`}>
        <span aria-live="polite">{copied ? "Copied" : failed ? "Select it to copy" : "Copy"}</span>
      </Pill>
    </div>
  );
};

/** One agent: what to do, once, in its own words. */
const Agent = ({ connection }: { connection: AgentConnection }) => (
  <li className="grid grid-cols-[150px_minmax(0,1fr)] gap-x-6 gap-y-3 border-line border-t p-6 first:border-t-0 max-sm:grid-cols-1 max-sm:p-4">
    <h3 className="font-semibold text-lg leading-snug">{connection.agent}</h3>
    <div className="grid justify-items-start gap-2.5 [&>div]:w-full">
      {connection.how.kind === "link" ? (
        <a className="btn btn-secondary" href={connection.how.href}>
          Add to {connection.agent}
        </a>
      ) : (
        <Pasted
          text={connection.how.text}
          label={`the ${connection.how.kind} for ${connection.agent}`}
        />
      )}
      <p className="text-muted text-sm">{connection.note}</p>
    </div>
  </li>
);

const EXAMPLE =
  "Use explain-it to make a short video explaining how login works in this repository.";

/**
 * How to connect a coding agent to this app's MCP server (decision 063): a
 * click for the agents with install links, a line to paste for the others.
 * The address is the one this page is opened at.
 */
export const Connect = () => {
  const mcpUrl = `${location.origin}${MCP_PATH}`;
  return (
    <>
      <PageTitle>Connect your coding agent</PageTitle>
      <Lede>
        Add explain-it to your agent once, then ask it for an explainer where you work. It asks
        three short questions at most, makes it, and gives you the link.
      </Lede>
      <h2 className="mt-10 mb-3 font-semibold text-lg">1. Add it to your agent</h2>
      <ul className="rounded-card border border-line bg-surface" aria-label="Agents">
        {agentConnections(mcpUrl).map((connection) => (
          <Agent key={connection.agent} connection={connection} />
        ))}
      </ul>
      <p className="mt-3 mb-2 text-muted text-sm">
        Another agent? Give it this address, as an MCP server over HTTP:
      </p>
      <Pasted text={mcpUrl} label="the address" />
      <h2 className="mt-10 mb-3 font-semibold text-lg">2. Ask for an explainer</h2>
      <Pasted text={EXAMPLE} label="the example" />
    </>
  );
};
