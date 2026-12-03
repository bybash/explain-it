import { useState } from "react";
import { MCP_PATH } from "../schema/mcp.ts";
import { type AgentConnection, agentConnections } from "./connect.ts";
import { PageTitle, Pill, SectionTitle } from "./ui.tsx";

/** Text to paste, with a button that copies it. */
const Pasted = ({ text, label }: { text: string; label: string }) => {
  const [copied, setCopied] = useState(false);
  const copy = () =>
    void navigator.clipboard.writeText(text).then(
      () => setCopied(true),
      () => setCopied(false),
    );
  return (
    <div className="flex items-start gap-2">
      <pre className="min-w-0 flex-1 overflow-x-auto rounded-box border border-line bg-surface p-3 text-sm">
        {text}
      </pre>
      <Pill onClick={copy} aria-label={`Copy ${label}`}>
        {copied ? "Copied" : "Copy"}
      </Pill>
    </div>
  );
};

const Agent = ({ connection }: { connection: AgentConnection }) => (
  <section>
    <SectionTitle level={2}>{connection.agent}</SectionTitle>
    {connection.link ? (
      <a className="btn inline-block" href={connection.link}>
        Add to {connection.agent}
      </a>
    ) : null}
    {connection.command ? (
      <Pasted text={connection.command} label={`the command for ${connection.agent}`} />
    ) : null}
    {connection.config ? (
      <Pasted text={connection.config} label={`the config for ${connection.agent}`} />
    ) : null}
    <p className="mt-2 text-muted text-sm">{connection.note}</p>
  </section>
);

/**
 * How to connect a coding agent to this app's MCP server (decision 063): a
 * click for the agents with install links, a line to paste for the others.
 * The address is the one this page is opened at.
 */
export const Connect = () => {
  const mcpUrl = `${location.origin}${MCP_PATH}`;
  return (
    <section>
      <PageTitle>Connect your coding agent</PageTitle>
      <p className="text-muted">
        explAIn-it serves its tools at <code>{mcpUrl}</code>. Add it to your agent once, then ask
        it, for example: “Use explain-it to make a short video explaining how login works in this
        repository.” It shows you the graph and the script, and waits for your yes before it
        renders.
      </p>
      {agentConnections(mcpUrl).map((connection) => (
        <Agent key={connection.agent} connection={connection} />
      ))}
    </section>
  );
};
