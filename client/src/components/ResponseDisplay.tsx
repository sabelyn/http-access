import { useMemo } from "react";
import { describeBody } from "../body.ts";
import { notesFor, outcomeOf, summarize } from "../format.ts";
import { useRequest } from "../RequestContext.tsx";
import styles from "./ResponseDisplay.module.css";

export default function ResponseDisplay() {
  const { reply, phase } = useRequest();
  const response = reply?.kind === "response" ? reply : null;
  const body = useMemo(() => response && describeBody(response), [response]);
  const result = reply?.kind === "failure" && reply.field ? null : reply;
  const notes = result ? notesFor(result) : [];
  const status = result ? summarize(result) : phase === "slow" ? "Sending" : "";
  const headers = response?.headers.map(([name, value]) => `${name}: ${value}`);

  return (
    <div className={styles.response}>
      <h2>Response</h2>
      <div className={styles.field}>
        <h3>
          <label htmlFor="status">Status</label>
        </h3>
        <input
          id="status"
          type="text"
          className={styles.status}
          data-outcome={result ? outcomeOf(result) : undefined}
          value={status}
          readOnly
          aria-describedby={notes.length > 0 ? "status-notes" : undefined}
        />
        {notes.length > 0 && (
          <div id="status-notes">
            {notes.map(note => (
              <p key={note}>{note}</p>
            ))}
          </div>
        )}
      </div>
      <div className={styles.field}>
        <h3>
          <label htmlFor="response-body">Response Body</label>
        </h3>
        <textarea
          id="response-body"
          className={styles.body}
          value={body ?? ""}
          spellCheck="false"
          readOnly
        />
      </div>
      <div className={styles.field}>
        <h3>
          <label htmlFor="response-headers">Response Headers</label>
        </h3>
        <textarea
          id="response-headers"
          value={headers?.join("\n") ?? ""}
          spellCheck="false"
          readOnly
        />
      </div>
    </div>
  );
}
