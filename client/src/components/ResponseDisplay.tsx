import { useMemo } from "react";
import type { Reply } from "../../../shared/contract.ts";
import { formatBody } from "../body.ts";
import { useRequest } from "../RequestContext.tsx";
import "./ResponseDisplay.css";

const empty = { status: "", notes: "", body: "", headers: "" };

function display(reply: Reply | null): typeof empty {
  if (reply?.kind !== "response") {
    return empty;
  }
  const notes = reply.redirected
    ? [...reply.notes, `Redirected to ${reply.url}`]
    : reply.notes;
  return {
    status: `${reply.status} ${reply.statusText}`.trim(),
    notes: notes.join(" "),
    body: formatBody(reply),
    headers: reply.headers.map(([name, value]) => `${name}: ${value}`).join("\n"),
  };
}

export default function ResponseDisplay() {
  const { reply } = useRequest();
  const { status, notes, body, headers } = useMemo(() => display(reply), [reply]);

  return (
    <div id="response">
      <h2>Response</h2>
      <label id="status">
        <h3>Status</h3>
        <input
          type="text"
          value={status}
          readOnly
          aria-readonly="true"
          aria-live="polite"
          aria-atomic="true"
        />
      </label>
      <div role="status">{notes}</div>
      <label className="block">
        <h3>Response Body</h3>
        <textarea
          value={body}
          spellCheck="false"
          readOnly
          aria-readonly="true"
        />
      </label>
      <label className="block">
        <h3>Response Headers</h3>
        <textarea
          value={headers}
          spellCheck="false"
          readOnly
          aria-readonly="true"
        />
      </label>
    </div>
  );
}
